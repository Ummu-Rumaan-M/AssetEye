function badge(status) {
    if (status === "Assigned") return "text-bg-warning";
    if (status === "InProgress") return "text-bg-primary";
    if (status === "Resolved") return "text-bg-success";
    return "text-bg-secondary";
}

function setProfileAlert(msg, type = "info") {
    const el = document.getElementById("profileAlert");
    if (!el) return;
    el.innerHTML = msg
        ? `<div class="alert alert-${type} mb-0" role="alert">${msg}</div>`
        : "";
}

async function loadWorkerProfileIntoForm() {
    try {
        const profile = await apiFetch("/api/worker/profile");
        if (!profile) {
            document.getElementById("profileForm").reset();
            setProfileAlert("Please fill your details and save.", "info");
            return;
        }

        document.getElementById("wp_full_name").value = profile.full_name || "";
        document.getElementById("wp_mobile").value = profile.mobile || "";
        document.getElementById("wp_skills").value = profile.skills || "";
        document.getElementById("wp_experience").value = profile.experience || "";
        document.getElementById("wp_email").value = profile.email || profile.profile_email || "";
        setProfileAlert("You can update your details and save.", "info");
    } catch (err) {
        setProfileAlert(err.message || "Failed to load profile.", "danger");
    }
}

async function submitWorkerProfile(e) {
    e.preventDefault();

    const full_name = document.getElementById("wp_full_name").value.trim();
    const mobile = document.getElementById("wp_mobile").value.trim();
    const skills = document.getElementById("wp_skills").value.trim();
    const experience = document.getElementById("wp_experience").value.trim();
    const email = document.getElementById("wp_email").value.trim();

    if (!full_name || !mobile || !skills) {
        setProfileAlert("Name, mobile number and skills are required.", "danger");
        return;
    }

    try {
        await apiFetch("/api/worker/profile", {
            method: "POST",
            body: JSON.stringify({ full_name, mobile, skills, experience, email })
        });
        setProfileAlert("Worker details saved successfully.", "success");
        setTimeout(() => { setProfileAlert(""); }, 2000);
    } catch (err) {
        setProfileAlert(err.message || "Failed to save details.", "danger");
    }
}

function formatLocation(row) {
    const parts = [row.asset_address, row.asset_street_name, row.asset_city]
        .map(p => (p || "").trim())
        .filter(Boolean);

    if (parts.length) return parts.join(", ");

    // Fallback for older records
    if (row.asset_latitude != null && row.asset_longitude != null) {
        return `${Number(row.asset_latitude).toFixed(5)}, ${Number(row.asset_longitude).toFixed(5)}`;
    }

    return "-";
}

async function loadAssigned() {
    const tbody = document.getElementById("assignedTbody");
    tbody.innerHTML = "<tr><td colspan='6'>Loading...</td></tr>";

    const complaints = await apiFetch("/api/complaints/assigned/to-me");

    if (!complaints.length) {
        tbody.innerHTML = "<tr><td colspan='6' class='text-muted'>No assigned complaints</td></tr>";
        return;
    }

    tbody.innerHTML = complaints.map(c => {
        const startBtn = `<button class="btn btn-sm btn-outline-primary" onclick='setStatus("${c.complaint_id}", "InProgress")'>In Progress</button>`;
        const doneBtn = `<button class="btn btn-sm btn-outline-success" onclick='setStatus("${c.complaint_id}", "Resolved")'>Completed</button>`;

        return `
        <tr>
            <td><code>${c.complaint_id}</code></td>
            <td>${c.asset_name}</td>
            <td>${c.description}</td>
            <td><span class="badge ${badge(c.status)}">${c.status}</span></td>
            <td>${formatLocation(c)}</td>
            <td class="text-end">${startBtn} ${doneBtn}</td>
        </tr>`;
    }).join("");
}

async function setStatus(complaintId, status) {
    try {
        await apiFetch(`/api/complaints/${complaintId}/status`, {
            method: "POST",
            body: JSON.stringify({ status })
        });
        await loadAssigned();
    } catch (err) {
        alert(err.message);
    }
}

window.addEventListener("DOMContentLoaded", async () => {
    requireRole("worker");
    document.getElementById("logoutBtn").addEventListener("click", logout);

    const openProfileBtn = document.getElementById("openProfileBtn");
    const profileModalEl = document.getElementById("profileModal");
    if (openProfileBtn && profileModalEl && window.bootstrap) {
        const profileModal = new bootstrap.Modal(profileModalEl);
        openProfileBtn.addEventListener("click", async () => {
            await loadWorkerProfileIntoForm();
            profileModal.show();
        });

        const profileForm = document.getElementById("profileForm");
        if (profileForm) {
            profileForm.addEventListener("submit", submitWorkerProfile);
        }
    }

    await loadAssigned();
});
