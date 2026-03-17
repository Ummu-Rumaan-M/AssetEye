// Shared API helper for dashboards
const API_ORIGIN = (location.origin && location.origin !== "null") ? location.origin : "http://localhost:5000";

function getToken() {
    return localStorage.getItem("asseteye_token");
}

function getUser() {
    const raw = localStorage.getItem("asseteye_user");
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
}

function logout() {
    localStorage.removeItem("asseteye_token");
    localStorage.removeItem("asseteye_user");
    location.href = "login.html";
}

function requireRole(role) {
    const user = getUser();
    const token = getToken();
    if (!user || !token) {
        location.href = "login.html";
        return null;
    }

    if (role && user.role !== role) {
        // wrong dashboard
        if (user.role === "admin") location.href = "admin-dashboard.html";
        else if (user.role === "worker") location.href = "worker-dashboard.html";
        else location.href = "citizen-dashboard.html";
        return null;
    }

    return user;
}

async function apiFetch(path, options = {}) {
    const token = getToken();
    const headers = options.headers ? { ...options.headers } : {};

    // If body is FormData, don't set Content-Type
    const isForm = options.body && (options.body instanceof FormData);
    if (!isForm) {
        headers["Content-Type"] = headers["Content-Type"] || "application/json";
    }

    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(API_ORIGIN + path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = data.message || `Request failed (${res.status})`;
        throw new Error(msg);
    }
    return data;
}
