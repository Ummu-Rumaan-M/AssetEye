const mysql = require("mysql2");

const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "root1234",
    database: "asseteye"
});

function q(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, rows) => {
            if (err) return reject(err);
            return resolve(rows);
        });
    });
}

async function columnExists(tableName, columnName) {
    const rows = await q(
        "SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
        [tableName, columnName]
    );
    return Number(rows?.[0]?.cnt || 0) > 0;
}

async function ensureColumn(tableName, columnName, definitionSql) {
    const exists = await columnExists(tableName, columnName);
    if (exists) return;
    await q(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definitionSql}`);
}

async function migrateAssetsTable() {
    // Add address fields (new)
    await ensureColumn("assets", "address", "VARCHAR(255) NULL");
    await ensureColumn("assets", "street_name", "VARCHAR(150) NULL");
    await ensureColumn("assets", "city", "VARCHAR(100) NULL");

    // If an existing DB has latitude/longitude as NOT NULL, relax them to allow address-only assets.
    // (Safe to run even if already nullable.)
    if (await columnExists("assets", "latitude")) {
        await q("ALTER TABLE assets MODIFY COLUMN latitude DECIMAL(10,7) NULL");
    }
    if (await columnExists("assets", "longitude")) {
        await q("ALTER TABLE assets MODIFY COLUMN longitude DECIMAL(10,7) NULL");
    }
}

async function migrateUsersTable() {
    // Add email field (kept nullable so existing DBs/users don't break; enforced at app-level)
    await ensureColumn("users", "email", "VARCHAR(255) NULL");

    // Add unique index for email if possible
    try {
        await q("ALTER TABLE users ADD UNIQUE KEY ux_users_email (email)");
    } catch (e) {
        // Ignore if already exists; warn for other errors (e.g., duplicates)
        if (e && e.code !== "ER_DUP_KEYNAME") {
            console.warn("Warning adding unique index on users.email:", e.code || e.message);
        }
    }
}

async function initSchema() {
    try {
        // Create tables if they don't exist (prevents "Table doesn't exist" errors)
        await q(
            "CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(100) UNIQUE NOT NULL, email VARCHAR(255) NULL, password VARCHAR(255) NOT NULL, role ENUM('citizen','worker','admin') NOT NULL)"
        );

        await migrateUsersTable();

        await q(
            "CREATE TABLE IF NOT EXISTS access_codes (id INT AUTO_INCREMENT PRIMARY KEY, code VARCHAR(20) UNIQUE NOT NULL, role ENUM('worker','admin') NOT NULL, is_used BOOLEAN DEFAULT FALSE)"
        );

        await q(
            "CREATE TABLE IF NOT EXISTS assets (asset_id CHAR(36) PRIMARY KEY, asset_name VARCHAR(150) NOT NULL, category VARCHAR(100) NOT NULL, description TEXT NULL, address VARCHAR(255) NULL, street_name VARCHAR(150) NULL, city VARCHAR(100) NULL, latitude DECIMAL(10,7) NULL, longitude DECIMAL(10,7) NULL, installation_date DATE NULL, lifecycle_status ENUM('Active','UnderMaintenance','Damaged','Retired') NOT NULL DEFAULT 'Active', lifecycle_stage VARCHAR(100) NULL, created_by INT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, CONSTRAINT fk_assets_created_by FOREIGN KEY (created_by) REFERENCES users(id))"
        );

        await migrateAssetsTable();

        await q(
            "CREATE TABLE IF NOT EXISTS complaints (complaint_id CHAR(36) PRIMARY KEY, asset_id CHAR(36) NOT NULL, raised_by INT NOT NULL, description TEXT NOT NULL, image_url VARCHAR(500) NULL, complaint_latitude DECIMAL(10,7) NULL, complaint_longitude DECIMAL(10,7) NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, resolved_at TIMESTAMP NULL, status ENUM('Pending','Assigned','InProgress','Resolved') NOT NULL DEFAULT 'Pending', CONSTRAINT fk_complaints_asset FOREIGN KEY (asset_id) REFERENCES assets(asset_id), CONSTRAINT fk_complaints_raised_by FOREIGN KEY (raised_by) REFERENCES users(id))"
        );

        await q(
            "CREATE TABLE IF NOT EXISTS complaint_assignments (assignment_id CHAR(36) PRIMARY KEY, complaint_id CHAR(36) NOT NULL UNIQUE, worker_id INT NOT NULL, assigned_by INT NOT NULL, assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, active BOOLEAN NOT NULL DEFAULT TRUE, CONSTRAINT fk_assign_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id), CONSTRAINT fk_assign_worker FOREIGN KEY (worker_id) REFERENCES users(id), CONSTRAINT fk_assign_admin FOREIGN KEY (assigned_by) REFERENCES users(id))"
        );

        await q(
            "CREATE TABLE IF NOT EXISTS complaint_status_history (id BIGINT AUTO_INCREMENT PRIMARY KEY, complaint_id CHAR(36) NOT NULL, from_status ENUM('Pending','Assigned','InProgress','Resolved') NULL, to_status ENUM('Pending','Assigned','InProgress','Resolved') NOT NULL, changed_by INT NOT NULL, changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, note VARCHAR(500) NULL, CONSTRAINT fk_hist_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id), CONSTRAINT fk_hist_user FOREIGN KEY (changed_by) REFERENCES users(id))"
        );

        await q(
            "CREATE TABLE IF NOT EXISTS worker_profiles (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL UNIQUE, full_name VARCHAR(150) NOT NULL, mobile VARCHAR(20) NOT NULL, skills VARCHAR(500) NOT NULL, experience VARCHAR(255) NULL, email VARCHAR(255) NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, CONSTRAINT fk_wp_user FOREIGN KEY (user_id) REFERENCES users(id))"
        );
    } catch (err) {
        console.error("Failed initializing schema:", err.code || err.message);
    }
}

db.connect((err) => {
    if (err) throw err;
    console.log("MySQL Connected");

    initSchema().catch((e) => {
        console.error("Schema init error:", e.code || e.message);
    });
});

module.exports = db;
