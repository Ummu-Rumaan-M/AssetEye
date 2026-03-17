let editAssetId = null;
let maintenanceReportCache = null;

let reportFilterState = {
    range: "all", // all | last7 | last30 | custom
    from: "",
    to: ""
};

/* ---- Sidebar navigation ---- */
function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll(".ae-section").forEach(s => s.classList.add("d-none"));
    // Show target
    const target = document.getElementById(sectionId);
    if (target) target.classList.remove("d-none");

    // Update active link
    document.querySelectorAll(".ae-nav-link").forEach(link => {
        link.classList.toggle("active", link.dataset.section === sectionId);
    });

    // Close mobile sidebar
    document.getElementById("sidebar").classList.remove("open");
    const overlay = document.getElementById("sidebarOverlay");
    if (overlay) overlay.classList.remove("show");
}

function initSidebar() {
    // Sidebar nav links
    document.querySelectorAll(".ae-nav-link").forEach(link => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            showSection(link.dataset.section);
        });
    });

    // Mobile toggle
    const toggleBtn = document.getElementById("sidebarToggle");
    const sidebar = document.getElementById("sidebar");

    // Create overlay element for mobile
    let overlay = document.getElementById("sidebarOverlay");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "sidebarOverlay";
        overlay.className = "ae-sidebar-overlay";
        document.body.appendChild(overlay);
    }

    toggleBtn.addEventListener("click", () => {
        sidebar.classList.toggle("open");
        overlay.classList.toggle("show");
    });

    overlay.addEventListener("click", () => {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");
    });
}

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

function fmtDateTime(v) {
    if (!v) return "-";
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString();
}

function badgeClass(status) {
    if (status === "Resolved") return "text-bg-success";
    if (status === "InProgress") return "text-bg-primary";
    if (status === "Assigned") return "text-bg-warning";
    if (status === "Pending") return "text-bg-secondary";
    return "text-bg-info";
}

function toFixedOrDash(n, digits = 2) {
    if (n === null || n === undefined) return "-";
    const num = Number(n);
    return Number.isFinite(num) ? num.toFixed(digits) : "-";
}

function showCustomRangeInputs(show) {
    document.getElementById("reportFromCol").classList.toggle("d-none", !show);
    document.getElementById("reportToCol").classList.toggle("d-none", !show);
}

function updateReportRangeLabel(filter) {
    const el = document.getElementById("reportRangeLabel");
    if (!el) return;

    if (!filter || filter.range === "all") {
        el.textContent = "Showing: All time";
        return;
    }

    if (filter.range === "last7") {
        el.textContent = "Showing: Last 7 days";
        return;
    }

    if (filter.range === "last30") {
        el.textContent = "Showing: Last 30 days";
        return;
    }

    if (filter.range === "custom") {
        const from = filter.from || "-";
        const to = filter.to || "-";
        el.textContent = `Showing: Custom (${from} → ${to})`;
        return;
    }

    el.textContent = "Showing: Filtered";
}

function readReportFilterFromUi() {
    const range = document.getElementById("reportRange").value;
    const from = (document.getElementById("reportFrom").value || "").trim();
    const to = (document.getElementById("reportTo").value || "").trim();

    if (range !== "custom") {
        return { range, from: "", to: "" };
    }

    return { range, from, to };
}

function buildReportQueryString(filter) {
    if (!filter || !filter.range || filter.range === "all") return "";

    const params = new URLSearchParams();
    params.set("range", filter.range);

    if (filter.range === "custom") {
        if (filter.from) params.set("from", filter.from);
        if (filter.to) params.set("to", filter.to);
    }

    const qs = params.toString();
    return qs ? `?${qs}` : "";
}

function onReportRangeChange() {
    const range = document.getElementById("reportRange").value;
    showCustomRangeInputs(range === "custom");
}

async function applyReportFilter() {
    const alertEl = document.getElementById("reportAlert");
    const next = readReportFilterFromUi();

    if (next.range === "custom") {
        if (!next.from || !next.to) {
            setAlert(alertEl, "Please select both From and To dates for a custom range.", "danger");
            return;
        }
        if (next.from > next.to) {
            setAlert(alertEl, "From date must be before To date.", "danger");
            return;
        }
    }

    reportFilterState = next;
    updateReportRangeLabel(reportFilterState);
    await loadMaintenanceReport();
}

async function loadAssets() {
    const tbody = document.getElementById("assetsTbody");
    tbody.innerHTML = "<tr><td colspan='7'>Loading...</td></tr>";

    const assets = await apiFetch("/api/assets");

    if (!assets.length) {
        tbody.innerHTML = "<tr><td colspan='7' class='text-muted'>No assets yet</td></tr>";
        return;
    }

    tbody.innerHTML = assets.map(a => {
        return `
        <tr>
            <td><code>${a.asset_id}</code></td>
            <td>${a.asset_name}</td>
            <td>${a.category}</td>
            <td><span class="badge text-bg-secondary">${a.lifecycle_status}</span></td>
            <td>${formatLocation(a)}</td>
            <td>${a.installation_date || "-"}</td>
            <td class="text-end">
                <button class="btn btn-sm btn-outline-primary" onclick='startEditAssetById("${a.asset_id}")'>Edit</button>
                <button class="btn btn-sm btn-outline-danger" onclick='deleteAsset("${a.asset_id}")'>Delete</button>
            </td>
        </tr>`;
    }).join("");
}

async function startEditAssetById(assetId) {
    const asset = await apiFetch(`/api/assets/${assetId}`);
    startEditAsset(asset);
}

function startEditAsset(asset) {
    editAssetId = asset.asset_id;
    document.getElementById("assetFormTitle").textContent = "Update Asset";
    document.getElementById("assetSubmitBtn").textContent = "Update";
    document.getElementById("assetCancelEditBtn").classList.remove("d-none");

    document.getElementById("asset_name").value = asset.asset_name || "";
    document.getElementById("category").value = asset.category || "";
    document.getElementById("description").value = asset.description || "";
    document.getElementById("address").value = asset.address || "";
    document.getElementById("street_name").value = asset.street_name || "";
    document.getElementById("city").value = asset.city || "";
    document.getElementById("installation_date").value = asset.installation_date || "";
    document.getElementById("lifecycle_status").value = asset.lifecycle_status || "Active";
    document.getElementById("lifecycle_stage").value = asset.lifecycle_stage || "";

    // Switch to Register Assets section so form is visible
    showSection("section-register");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function cancelEditAsset() {
    editAssetId = null;
    document.getElementById("assetFormTitle").textContent = "Register Asset";
    document.getElementById("assetSubmitBtn").textContent = "Create";
    document.getElementById("assetCancelEditBtn").classList.add("d-none");
    document.getElementById("assetForm").reset();
}

async function submitAsset(e) {
    e.preventDefault();
    const alertEl = document.getElementById("assetAlert");

    const payload = {
        asset_name: document.getElementById("asset_name").value.trim(),
        category: document.getElementById("category").value.trim(),
        description: document.getElementById("description").value.trim(),
        address: document.getElementById("address").value.trim(),
        street_name: document.getElementById("street_name").value.trim(),
        city: document.getElementById("city").value.trim(),
        installation_date: document.getElementById("installation_date").value || null,
        lifecycle_status: document.getElementById("lifecycle_status").value,
        lifecycle_stage: document.getElementById("lifecycle_stage").value.trim() || null
    };

    if (!payload.asset_name || !payload.category || !payload.address || !payload.street_name || !payload.city) {
        setAlert(alertEl, "Please fill asset name, category, address, street name, and city.", "danger");
        return;
    }

    try {
        if (!editAssetId) {
            await apiFetch("/api/assets", { method: "POST", body: JSON.stringify(payload) });
            setAlert(alertEl, "Asset created.", "success");
        } else {
            await apiFetch(`/api/assets/${editAssetId}`, { method: "PUT", body: JSON.stringify(payload) });
            setAlert(alertEl, "Asset updated.", "success");
            cancelEditAsset();
        }
        await loadAssets();
    } catch (err) {
        setAlert(alertEl, err.message, "danger");
    }
}

async function deleteAsset(assetId) {
    if (!confirm("Delete this asset?")) return;

    try {
        await apiFetch(`/api/assets/${assetId}`, { method: "DELETE" });
        await loadAssets();
    } catch (err) {
        alert(err.message);
    }
}

async function loadWorkers() {
    const filterSelect = document.getElementById("workerFilterSelect");
    const skillFilter = filterSelect ? (filterSelect.value || "").trim() : "";

    const qs = skillFilter ? `?skill=${encodeURIComponent(skillFilter)}` : "";
    const workers = await apiFetch("/api/users/workers" + qs);
    const sel = document.getElementById("assignWorkerSelect");

    const options = workers.map(w => {
        const label = w.full_name || w.username;
        const skillsText = (w.skills || "").trim();
        const specialization = skillsText || "No specialization set";
        const title = `Specialization: ${specialization}`;
        return `<option value="${w.id}" title="${title}">${label}</option>`;
    });
    sel.innerHTML = options.join("");

    const workersTbody = document.getElementById("workersTbody");
    if (workersTbody) {
        if (!workers.length) {
            workersTbody.innerHTML = "<tr><td colspan='7' class='text-muted'>No workers registered yet</td></tr>";
        } else {
            workersTbody.innerHTML = workers.map(w => {
                const fullName = w.full_name || "-";
                const mobile = w.mobile || "-";
                const skills = w.skills || "-";
                const experience = w.experience || "-";
                const email = w.profile_email || w.email || "-";
                return `
                <tr>
                    <td>${fullName}</td>
                    <td>${w.username}</td>
                    <td>${mobile}</td>
                    <td>${skills}</td>
                    <td>${experience}</td>
                    <td>${email}</td>
                    <td class="text-end">
                        <button class="btn btn-sm btn-outline-danger" onclick="deleteWorker(${w.id})">Delete</button>
                    </td>
                </tr>`;
            }).join("");
        }
    }
}

async function deleteWorker(workerId) {
    if (!confirm("Delete this worker? This cannot be undone.")) return;

    try {
        await apiFetch(`/api/users/workers/${workerId}`, { method: "DELETE" });
        await loadWorkers();
        await loadComplaints();
    } catch (err) {
        alert(err.message);
    }
}

function downloadWorkersCsv() {
    const table = document.getElementById("workersTbody");
    if (!table) return;

    const rows = Array.from(table.querySelectorAll("tr"));
    if (!rows.length || rows[0].querySelector(".text-muted")) {
        alert("No worker data to download.");
        return;
    }

    const headers = ["Full Name", "Username", "Mobile", "Skills", "Experience", "Email"];
    const lines = [headers.join(",")];

    rows.forEach(tr => {
        const cells = tr.querySelectorAll("td");
        if (cells.length < 6) return;
        const values = [];
        for (let i = 0; i < 6; i++) {
            const text = (cells[i].textContent || "").trim().replace(/"/g, '""');
            values.push(`"${text}"`);
        }
        lines.push(values.join(","));
    });

    const csvContent = lines.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    a.download = `asseteye-workers-${ts}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

async function loadComplaints() {
    const tbody = document.getElementById("complaintsTbody");
    tbody.innerHTML = "<tr><td colspan='7'>Loading...</td></tr>";

    const complaints = await apiFetch("/api/complaints");

    if (!complaints.length) {
        tbody.innerHTML = "<tr><td colspan='7' class='text-muted'>No complaints</td></tr>";
        return;
    }

    tbody.innerHTML = complaints.map(c => {
        const assignBtn = `<button class="btn btn-sm btn-outline-warning" onclick='openAssignModal("${c.complaint_id}")'>Assign</button>`;
        return `
        <tr>
            <td><code>${c.complaint_id}</code></td>
            <td>${c.asset_name}</td>
            <td>${c.description}</td>
            <td><span class="badge ${badgeClass(c.status)}">${c.status}</span></td>
            <td>${c.worker_username || "-"}</td>
            <td>${fmtDateTime(c.created_at)}</td>
            <td class="text-end">${assignBtn}</td>
        </tr>`;
    }).join("");
}

function renderMaintenance(report) {
    const cardsEl = document.getElementById("maintenanceSummaryCards");
    const tasksTbody = document.getElementById("maintenanceTasksTbody");
    const perfTbody = document.getElementById("workerPerformanceTbody");

    const tasks = report?.tasks || [];
    const stats = report?.worker_stats || [];

    const totalTasks = tasks.length;
    const totalAssigned = tasks.filter(t => t.worker_id !== null && t.worker_id !== undefined).length;
    const completed = tasks.filter(t => t.status === "Resolved").length;
    const pending = tasks.filter(t => t.status !== "Resolved").length;
    const inProgress = tasks.filter(t => t.status === "InProgress").length;

    const card = (title, value, cls) => `
        <div class="col-md-3">
            <div class="ae-stat-card">
                <div class="stat-label">${title}</div>
                <div class="stat-value ${cls || ""}">${value}</div>
            </div>
        </div>`;

    cardsEl.innerHTML = [
        card("Total Tasks", totalTasks, ""),
        card("Assigned Tasks", totalAssigned, "text-secondary"),
        card("Pending Tasks", pending, "text-warning"),
        card("Completed Tasks", completed, "text-success")
    ].join("");

    const activeTasks = tasks.filter(t => t.status !== "Resolved");
    if (!activeTasks.length) {
        tasksTbody.innerHTML = "<tr><td colspan='6' class='text-muted'>No active tasks</td></tr>";
    } else {
        tasksTbody.innerHTML = activeTasks.map(t => {
            const assetLoc = [t.asset_address, t.asset_street_name, t.asset_city]
                .map(p => (p || "").trim())
                .filter(Boolean)
                .join(", ");
            const assetLabel = assetLoc ? `${t.asset_name} (${assetLoc})` : t.asset_name;

            return `
            <tr>
                <td><code>${t.complaint_id}</code></td>
                <td>${t.worker_username || "-"}</td>
                <td>${assetLabel}</td>
                <td><span class="badge ${badgeClass(t.status)}">${t.status}</span></td>
                <td>${fmtDateTime(t.assigned_at)}</td>
                <td>${fmtDateTime(t.created_at)}</td>
            </tr>`;
        }).join("");
    }

    if (!stats.length) {
        perfTbody.innerHTML = "<tr><td colspan='6' class='text-muted'>No worker performance data</td></tr>";
    } else {
        perfTbody.innerHTML = stats.map(s => {
            return `
            <tr>
                <td>${s.worker_username}</td>
                <td class="text-end">${s.total_assigned}</td>
                <td class="text-end">${s.completed}</td>
                <td class="text-end">${s.pending}</td>
                <td class="text-end">${s.in_progress}</td>
                <td class="text-end">${toFixedOrDash(s.avg_resolution_hours, 2)}</td>
            </tr>`;
        }).join("");
    }
}

async function loadMaintenanceReport() {
    const alertEl = document.getElementById("reportAlert");

    try {
        setAlert(alertEl, "Loading maintenance data...", "info");

        const qs = buildReportQueryString(reportFilterState);
        const report = await apiFetch("/api/reports/maintenance" + qs);
        maintenanceReportCache = report;

        // Prefer server-returned filter if present
        if (report && report.filter && report.filter.range) {
            updateReportRangeLabel(report.filter);
        } else {
            updateReportRangeLabel(reportFilterState);
        }

        renderMaintenance(report);
        alertEl.innerHTML = "";
    } catch (err) {
        setAlert(alertEl, err.message, "danger");
    }
}

function ensurePdfLib() {
    const jsPDF = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDF) {
        throw new Error("PDF library not loaded. Please refresh the page.");
    }

    const hasAutoTable = typeof jsPDF.API?.autoTable === "function";
    if (!hasAutoTable) {
        throw new Error("PDF table library not loaded. Please refresh the page.");
    }

    return jsPDF;
}

function downloadMaintenancePdf() {
    const alertEl = document.getElementById("reportAlert");

    try {
        const jsPDF = ensurePdfLib();
        const report = maintenanceReportCache;
        if (!report) {
            throw new Error("Report data is not loaded yet. Click Refresh, then try again.");
        }

        setAlert(alertEl, "Generating PDF...", "info");

        const doc = new jsPDF({ unit: "pt", format: "a4" });
        const marginX = 40;

        doc.setFontSize(16);
        doc.text("AssetEye - Maintenance Report", marginX, 40);

        doc.setFontSize(10);
        doc.text(`Generated: ${new Date().toLocaleString()}`, marginX, 58);

        const f = report.filter || reportFilterState;
        const rangeLine = (f && f.range && f.range !== "all")
            ? (f.range === "custom"
                ? `Range: Custom (${f.from || "-"} → ${f.to || "-"})`
                : (f.range === "last7" ? "Range: Last 7 days" : (f.range === "last30" ? "Range: Last 30 days" : `Range: ${f.range}`)))
            : "Range: All time";
        doc.text(rangeLine, marginX, 72);

        const overall = {
            total_tasks: report.tasks.length,
            total_assigned: report.tasks.filter(t => t.worker_id !== null && t.worker_id !== undefined).length,
            completed: report.tasks.filter(t => t.status === "Resolved").length,
            pending: report.tasks.filter(t => t.status !== "Resolved").length,
            in_progress: report.tasks.filter(t => t.status === "InProgress").length
        };

        doc.setFontSize(11);
        doc.text(
            `Summary: Total Tasks ${overall.total_tasks} | Assigned ${overall.total_assigned} | Completed ${overall.completed} | Pending ${overall.pending} | In Progress ${overall.in_progress}`,
            marginX,
            90
        );

        doc.setFontSize(12);
        doc.text("Worker Performance", marginX, 118);

        doc.autoTable({
            startY: 126,
            head: [["Worker", "Total", "Completed", "Pending", "In Progress", "Avg Res (hrs)"]],
            body: (report.worker_stats || []).map(s => [
                s.worker_username,
                String(s.total_assigned),
                String(s.completed),
                String(s.pending),
                String(s.in_progress),
                toFixedOrDash(s.avg_resolution_hours, 2)
            ]),
            styles: { fontSize: 9 },
            headStyles: { fillColor: [33, 37, 41] }
        });

        const yAfterPerf = doc.lastAutoTable.finalY + 18;
        doc.setFontSize(12);
        doc.text("Task Details", marginX, yAfterPerf);

        doc.autoTable({
            startY: yAfterPerf + 8,
            head: [["Complaint", "Worker", "Asset", "Status", "Assigned At", "Created At", "Resolved At"]],
            body: (report.tasks || []).map(t => {
                const loc = [t.asset_address, t.asset_street_name, t.asset_city]
                    .map(p => (p || "").trim())
                    .filter(Boolean)
                    .join(", ");
                const assetLabel = loc ? `${t.asset_name} (${loc})` : t.asset_name;

                return [
                    t.complaint_id,
                    t.worker_username || "-",
                    assetLabel,
                    t.status,
                    fmtDateTime(t.assigned_at),
                    fmtDateTime(t.created_at),
                    fmtDateTime(t.resolved_at)
                ];
            }),
            styles: { fontSize: 7, cellPadding: 3 },
            headStyles: { fillColor: [33, 37, 41] },
            columnStyles: {
                0: { cellWidth: 110 },
                1: { cellWidth: 70 },
                2: { cellWidth: 150 },
                3: { cellWidth: 55 },
                4: { cellWidth: 70 },
                5: { cellWidth: 70 },
                6: { cellWidth: 70 }
            }
        });

        const ts = new Date().toISOString().replace(/[:.]/g, "-");
        doc.save(`asseteye-maintenance-report-${ts}.pdf`);

        setAlert(alertEl, "Report downloaded.", "success");
        setTimeout(() => { alertEl.innerHTML = ""; }, 1500);
    } catch (err) {
        setAlert(alertEl, err.message, "danger");
    }
}

let assignComplaintId = null;
function openAssignModal(complaintId) {
    assignComplaintId = complaintId;
    const modal = new bootstrap.Modal(document.getElementById("assignModal"));
    modal.show();
}

async function assignComplaint() {
    const workerId = document.getElementById("assignWorkerSelect").value;

    try {
        await apiFetch(`/api/complaints/${assignComplaintId}/assign`, {
            method: "POST",
            body: JSON.stringify({ workerId: Number(workerId) })
        });
        await loadComplaints();
        bootstrap.Modal.getInstance(document.getElementById("assignModal")).hide();
    } catch (err) {
        alert(err.message);
    }
}

window.addEventListener("DOMContentLoaded", async () => {
    requireRole("admin");

    // Init sidebar navigation
    initSidebar();

    document.getElementById("logoutBtn").addEventListener("click", logout);
    document.getElementById("assetForm").addEventListener("submit", submitAsset);
    document.getElementById("assetCancelEditBtn").addEventListener("click", cancelEditAsset);

    // Reporting filters
    document.getElementById("reportRange").addEventListener("change", onReportRangeChange);
    document.getElementById("applyReportRangeBtn").addEventListener("click", (e) => {
        e.preventDefault();
        applyReportFilter();
    });
    onReportRangeChange();
    updateReportRangeLabel(reportFilterState);

    document.getElementById("refreshMaintenanceBtn").addEventListener("click", loadMaintenanceReport);
    document.getElementById("downloadMaintenancePdfBtn").addEventListener("click", downloadMaintenancePdf);

    const workerFilterSelect = document.getElementById("workerFilterSelect");
    const downloadWorkersBtn = document.getElementById("downloadWorkersBtn");
    if (workerFilterSelect) {
        workerFilterSelect.addEventListener("change", () => {
            loadWorkers();
        });
    }
    if (downloadWorkersBtn) {
        downloadWorkersBtn.addEventListener("click", downloadWorkersCsv);
    }

    await loadWorkers();
    await loadAssets();
    await loadComplaints();
    await loadMaintenanceReport();
});
