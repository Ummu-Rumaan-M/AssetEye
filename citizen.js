let selectedAssetId = null;

function setAlert(el, msg, type = "info") {
    el.innerHTML = `<div class="alert alert-${type} mb-0" role="alert">${msg}</div>`;
}

function formatLocation(row) {
    const parts = [row.address, row.street_name, row.city]
        .map(p => (p || "").trim())
        .filter(Boolean);

    if (parts.length) return parts.join(", ");

    // Fallback for older records
    if (row.latitude != null && row.longitude != null) {
        return `${Number(row.latitude).toFixed(5)}, ${Number(row.longitude).toFixed(5)}`;
    }

    return "-";
}

async function loadAssets() {
    const tbody = document.getElementById("assetsTbody");
    tbody.innerHTML = "<tr><td colspan='6'>Loading...</td></tr>";

    const assets = await apiFetch("/api/assets");

    if (!assets.length) {
        tbody.innerHTML = "<tr><td colspan='6' class='text-muted'>No assets yet</td></tr>";
        return;
    }

    tbody.innerHTML = assets.map(a => {
        return `
        <tr>
            <td>${a.asset_name}</td>
            <td>${a.category}</td>
            <td><span class="badge text-bg-secondary">${a.lifecycle_status}</span></td>
            <td>${formatLocation(a)}</td>
            <td>${a.installation_date || "-"}</td>
            <td class="text-end">
                <button class="btn btn-sm btn-outline-danger" onclick='openComplaintModal("${a.asset_id}")'>Raise Complaint</button>
            </td>
        </tr>`;
    }).join("");
}

async function openAddAssetModal() {
    document.getElementById("addAssetForm").reset();
    document.getElementById("addAssetAlert").innerHTML = "";

    const modal = new bootstrap.Modal(document.getElementById("addAssetModal"));
    modal.show();
}

async function submitNewAsset(e) {
    e.preventDefault();
    const alertEl = document.getElementById("addAssetAlert");

    const payload = {
        asset_name: document.getElementById("new_asset_name").value.trim(),
        category: document.getElementById("new_category").value.trim(),
        description: document.getElementById("new_description").value.trim(),
        address: document.getElementById("new_address").value.trim(),
        street_name: document.getElementById("new_street_name").value.trim(),
        city: document.getElementById("new_city").value.trim(),
        installation_date: document.getElementById("new_installation_date").value || null
    };

    if (!payload.asset_name || !payload.category || !payload.address || !payload.street_name || !payload.city) {
        setAlert(alertEl, "Please fill asset name, category, address, street name, and city.", "danger");
        return;
    }

    try {
        await apiFetch("/api/assets", { method: "POST", body: JSON.stringify(payload) });
        setAlert(alertEl, "Asset created. It will now appear in the assets list.", "success");
        await loadAssets();
        setTimeout(() => bootstrap.Modal.getInstance(document.getElementById("addAssetModal")).hide(), 600);
    } catch (err) {
        setAlert(alertEl, err.message, "danger");
    }
}

async function openComplaintModal(assetId) {
    selectedAssetId = assetId;
    const asset = await apiFetch(`/api/assets/${assetId}`);
    document.getElementById("complaintAssetName").textContent = asset.asset_name;
    document.getElementById("complaintForm").reset();
    document.getElementById("complaintAlert").innerHTML = "";

    const modal = new bootstrap.Modal(document.getElementById("complaintModal"));
    modal.show();
}

async function submitComplaint(e) {
    e.preventDefault();
    const alertEl = document.getElementById("complaintAlert");

    const description = document.getElementById("complaint_description").value.trim();
    const image = document.getElementById("complaint_image").files[0];

    if (!description) {
        setAlert(alertEl, "Please enter a description.", "danger");
        return;
    }

    const fd = new FormData();
    fd.append("asset_id", selectedAssetId);
    fd.append("description", description);
    if (image) fd.append("image", image);

    try {
        await apiFetch("/api/complaints", { method: "POST", body: fd });
        setAlert(alertEl, "Complaint submitted.", "success");
        await loadMyComplaints();
        setTimeout(() => bootstrap.Modal.getInstance(document.getElementById("complaintModal")).hide(), 600);
    } catch (err) {
        setAlert(alertEl, err.message, "danger");
    }
}

async function loadMyComplaints() {
    const tbody = document.getElementById("myComplaintsTbody");
    tbody.innerHTML = "<tr><td colspan='5'>Loading...</td></tr>";

    const complaints = await apiFetch("/api/complaints/mine");

    if (!complaints.length) {
        tbody.innerHTML = "<tr><td colspan='5' class='text-muted'>No complaints yet</td></tr>";
        return;
    }

    tbody.innerHTML = complaints.map(c => {
        const img = c.image_url ? `<a href="${c.image_url}" target="_blank">View</a>` : "-";
        return `
        <tr>
            <td><code>${c.complaint_id}</code></td>
            <td>${c.asset_name}</td>
            <td>${c.description}</td>
            <td><span class="badge text-bg-info">${c.status}</span></td>
            <td>${img}</td>
        </tr>`;
    }).join("");
}

window.addEventListener("DOMContentLoaded", async () => {
    requireRole("citizen");
    document.getElementById("logoutBtn").addEventListener("click", logout);
    document.getElementById("openAddAssetBtn").addEventListener("click", openAddAssetModal);
    document.getElementById("addAssetForm").addEventListener("submit", submitNewAsset);
    document.getElementById("complaintForm").addEventListener("submit", submitComplaint);

    await loadAssets();
    await loadMyComplaints();
});
