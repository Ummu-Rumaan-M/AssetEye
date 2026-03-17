const API = "http://localhost:5000/api/auth";

function login() {
    fetch(API + "/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            role: role.value,
            username: username.value,
            password: password.value
        })
    })
    .then(res => res.json())
    .then(data => {
        alert(data.message);
        if (data.role === "admin") location.href = "admin-dashboard.html";
        else if (data.role === "worker") location.href = "worker-dashboard.html";
        else location.href = "citizen-dashboard.html";
    });
}

function register() {
    fetch(API + "/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            role: role.value,
            username: username.value,
            password: password.value
        })
    })
    .then(res => res.json())
    .then(data => alert(data.message));
}
