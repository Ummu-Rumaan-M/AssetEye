CREATE DATABASE asseteye;
USE asseteye;
SHOW DATABASES;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('citizen', 'worker', 'admin') NOT NULL
);

-- Access Codes table
CREATE TABLE access_codes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    role ENUM('worker', 'admin') NOT NULL,
    is_used BOOLEAN DEFAULT FALSE
);

INSERT INTO access_codes (code, role) VALUES
('admin$2026', 'admin'),
('worker@2026', 'worker');

-- Assets
CREATE TABLE assets (
    asset_id CHAR(36) PRIMARY KEY,
    asset_name VARCHAR(150) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT NULL,
    address VARCHAR(255) NULL,
    street_name VARCHAR(150) NULL,
    city VARCHAR(100) NULL,
    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,
    installation_date DATE NULL,
    lifecycle_status ENUM('Active','UnderMaintenance','Damaged','Retired') NOT NULL DEFAULT 'Active',
    lifecycle_stage VARCHAR(100) NULL,
    created_by INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_assets_created_by FOREIGN KEY (created_by) REFERENCES users(id)
);

-- Complaints
CREATE TABLE complaints (
    complaint_id CHAR(36) PRIMARY KEY,
    asset_id CHAR(36) NOT NULL,
    raised_by INT NOT NULL,
    description TEXT NOT NULL,
    image_url VARCHAR(500) NULL,
    complaint_latitude DECIMAL(10,7) NULL,
    complaint_longitude DECIMAL(10,7) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    status ENUM('Pending','Assigned','InProgress','Resolved') NOT NULL DEFAULT 'Pending',
    CONSTRAINT fk_complaints_asset FOREIGN KEY (asset_id) REFERENCES assets(asset_id),
    CONSTRAINT fk_complaints_raised_by FOREIGN KEY (raised_by) REFERENCES users(id)
);

-- Complaint Assignments (one active worker per complaint)
CREATE TABLE complaint_assignments (
    assignment_id CHAR(36) PRIMARY KEY,
    complaint_id CHAR(36) NOT NULL UNIQUE,
    worker_id INT NOT NULL,
    assigned_by INT NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_assign_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id),
    CONSTRAINT fk_assign_worker FOREIGN KEY (worker_id) REFERENCES users(id),
    CONSTRAINT fk_assign_admin FOREIGN KEY (assigned_by) REFERENCES users(id)
);

-- Complaint Status History (audit + citizen tracking)
CREATE TABLE complaint_status_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    complaint_id CHAR(36) NOT NULL,
    from_status ENUM('Pending','Assigned','InProgress','Resolved') NULL,
    to_status ENUM('Pending','Assigned','InProgress','Resolved') NOT NULL,
    changed_by INT NOT NULL,
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    note VARCHAR(500) NULL,
    CONSTRAINT fk_hist_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id),
    CONSTRAINT fk_hist_user FOREIGN KEY (changed_by) REFERENCES users(id)
);
