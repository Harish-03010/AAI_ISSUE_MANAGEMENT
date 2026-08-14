// frontend/js/Adminissue.js
/* ==========================================
   ADMIN SERVICE REQUEST MANAGEMENT SCRIPT
   ==========================================
   - Loads all service requests
   - Summary stats cards
   - Search + status filter
   - View detail + assign technician modal
   - Admin CANNOT complete — only assign technician
========================================== */

const API_BASE = window.location.origin;

// State
let currentPage = 1;
const limit = 8;
let allIssues = [];
let filteredIssues = [];
let currentModalId = null;

// Auth check
const user = JSON.parse(sessionStorage.getItem("user"));
if (!user || user.role !== "Admin") {
    window.location.href = "./AdminLogin.html";
} else {
    const sn = document.getElementById("sidebar-name");
    const sr = document.getElementById("sidebar-role");
    const sa = document.getElementById("sidebar-avatar");
    if (sn) sn.innerText = user.name || "Admin";
    if (sr) sr.innerText = user.role || "Administrator";
    if (sa && user.name) sa.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=135bec&color=fff`;
}

// ─── LOAD ALL ISSUES ─────────────────────────────────────────
async function loadIssues(page = 1) {
    currentPage = page;
    try {
        const res = await fetch(`${API_BASE}/api/issue-requests`);
        if (!res.ok) throw new Error("Fetch failed");
        allIssues = await res.json();
        applyFilters();
        updateStats();
    } catch (err) {
        console.error(err);
        document.getElementById("issue-table-body").innerHTML =
            `<tr><td colspan="7" class="px-6 py-10 text-center text-red-500">Error loading requests. Ensure server is running.</td></tr>`;
    }
}

// ─── LOAD TECHNICIANS FROM DB ────────────────────────────────
async function loadTechnicians() {
    try {
        const res = await fetch(`${API_BASE}/api/technicians`);
        if (!res.ok) throw new Error("Failed to fetch technicians");
        const technicians = await res.json();
        const select = document.getElementById("technician-select");
        if (!select) return;

        select.innerHTML = '<option value="">-- Select Technician --</option>';

        if (technicians.length === 0) {
            select.innerHTML += '<option value="" disabled>No technicians found</option>';
        } else {
            // Sort technicians: activeWorks ascending, then name alphabetically
            technicians.sort((a, b) => {
                const countA = a.activeWorks || 0;
                const countB = b.activeWorks || 0;
                if (countA !== countB) {
                    return countA - countB;
                }
                return a.name.localeCompare(b.name);
            });

            // Separate Available (0 active tasks) and Busy (1+ active tasks)
            const availableTechs = technicians.filter(t => (t.activeWorks || 0) === 0);
            const busyTechs = technicians.filter(t => (t.activeWorks || 0) > 0);

            // Add Available technicians group
            if (availableTechs.length > 0) {
                const availableGroup = document.createElement("optgroup");
                availableGroup.label = "Available";
                availableTechs.forEach(t => {
                    const opt = document.createElement("option");
                    opt.value = t.name;
                    opt.dataset.techId = t.emp_id || t.username;
                    opt.dataset.availability = "Available";
                    opt.dataset.activeWorks = 0;
                    opt.textContent = `${t.name} (${t.emp_id || t.username}) (0)`;
                    availableGroup.appendChild(opt);
                });
                select.appendChild(availableGroup);
            }

            // Add Busy technicians group
            if (busyTechs.length > 0) {
                const busyGroup = document.createElement("optgroup");
                busyGroup.label = "Busy";
                busyTechs.forEach(t => {
                    const opt = document.createElement("option");
                    opt.value = t.name;
                    opt.dataset.techId = t.emp_id || t.username;
                    const suffix = t.activeWorks === 1 ? "active work" : "active works";
                    opt.dataset.availability = `Busy (${t.activeWorks} ${suffix})`;
                    opt.dataset.activeWorks = t.activeWorks;
                    opt.textContent = `${t.name} (${t.emp_id || t.username}) (${t.activeWorks})`;
                    busyGroup.appendChild(opt);
                });
                select.appendChild(busyGroup);
            }
        }

        // Update availability badge when admin selects a technician
        select.addEventListener("change", function () {
            const selectedOpt = this.options[this.selectedIndex];
            const badge = document.getElementById("tech-availability-badge");
            if (!badge) return;

            if (!this.value) {
                badge.classList.add("hidden");
                return;
            }

            const availability = selectedOpt.dataset.availability || "Available";
            const isBusy = availability.startsWith("Busy");
            badge.classList.remove("hidden");
            if (isBusy) {
                badge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
                badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-red-500"></span> ${availability}`;
            } else {
                badge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
                badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-green-500"></span> Available`;
            }
        });

    } catch (err) {
        console.warn("Could not load technicians from DB:", err.message);
    }
}


// ─── APPLY SEARCH + STATUS FILTER ────────────────────────────
function applyFilters() {
    const search = (document.getElementById("search-input")?.value || "").toLowerCase().trim();
    const status = (document.getElementById("filter-status")?.value || "");

    filteredIssues = allIssues.filter(r => {
        const matchSearch = !search ||
            (r.employee_name || "").toLowerCase().includes(search) ||
            (r.request_id || "").toLowerCase().includes(search) ||
            (r.issue_type || "").toLowerCase().includes(search) ||
            (r.location || "").toLowerCase().includes(search) ||
            (r.department || "").toLowerCase().includes(search);
        const matchStatus = !status || (r.status || "Pending") === status;
        return matchSearch && matchStatus;
    });

    renderTable();
}

// ─── UPDATE STATS CARDS ───────────────────────────────────────
function updateStats() {
    const total = allIssues.length;
    const pending = allIssues.filter(r => (r.status || "Pending") === "Pending").length;
    const inProg = allIssues.filter(r => (r.status || "") === "In Progress").length;
    const completed = allIssues.filter(r => (r.status || "") === "Completed").length;

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
    set("stat-total", total);
    set("stat-pending", pending);
    set("stat-inprogress", inProg);
    set("stat-completed", completed);
}

// ─── RENDER TABLE ─────────────────────────────────────────────
function renderTable() {
    const tbody = document.getElementById("issue-table-body");

    const total = filteredIssues.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    if (currentPage > totalPages) currentPage = totalPages;

    const start = (currentPage - 1) * limit;
    const pageData = filteredIssues.slice(start, start + limit);

    document.getElementById("total-results").innerText = total;
    document.getElementById("prev-btn").disabled = currentPage <= 1;
    document.getElementById("next-btn").disabled = currentPage >= totalPages;

    if (pageData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-10 text-center text-gray-500 dark:text-gray-400">No service requests found.</td></tr>`;
        return;
    }

    tbody.innerHTML = pageData.map(r => {
        const status = r.status || "Pending";

        let statusHtml = "";
        if (status === "Pending") {
            statusHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300">
                <span class="w-1.5 h-1.5 rounded-full bg-yellow-500"></span>Pending</span>`;
        } else if (status === "In Progress") {
            statusHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                <span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>In Progress</span>`;
        } else {
            statusHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
                <span class="w-1.5 h-1.5 rounded-full bg-green-500"></span>Completed</span>`;
        }

        const techDisplay = r.technician_name
            ? `<span class="font-medium text-[#0d121b] dark:text-white">${r.technician_name}</span>`
            : `<span class="text-gray-400 italic text-xs">Unassigned</span>`;

        const issueLabel = r.issue_type
            ? (r.issue_type === "Other" ? (r.other_issue || "Other") : r.issue_type)
            : (r.category || "General");

        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors">
            <td class="px-5 py-4 text-xs font-mono font-bold text-blue-600 dark:text-blue-400">${r.request_id || "—"}</td>
            <td class="px-5 py-4">
                <p class="text-sm font-semibold text-[#0d121b] dark:text-white">${r.employee_name || "—"}</p>
                <p class="text-xs text-text-muted-light dark:text-text-muted-dark">${r.department || ""}</p>
            </td>
            <td class="px-5 py-4 text-sm text-[#4c669a] dark:text-gray-300">${r.location || "—"}${r.floor ? ` · ${r.floor}` : ""}</td>
            <td class="px-5 py-4 text-sm text-[#0d121b] dark:text-white max-w-[180px] truncate" title="${issueLabel}">${issueLabel}</td>
            <td class="px-5 py-4">${techDisplay}</td>
            <td class="px-5 py-4">${statusHtml}</td>
            <td class="px-5 py-4">
                <button onclick="openModal('${r._id}')"
                    class="animated-btn px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all flex items-center gap-1">
                    <span class="material-symbols-outlined text-[14px]">open_in_new</span>View
                </button>
            </td>
        </tr>`;
    }).join("");
}

// ─── PAGINATION ───────────────────────────────────────────────
function changePage(dir) {
    currentPage += dir;
    renderTable();
}

// ─── MODAL ────────────────────────────────────────────────────
async function openModal(id) {
    const r = allIssues.find(x => String(x._id) === String(id));
    if (!r) return;
    currentModalId = id;

    // Load technicians dynamically to always reflect the latest workload count and sorting
    await loadTechnicians();

    const status = r.status || "Pending";

    // Populate fields
    const setText = (elId, val) => { const el = document.getElementById(elId); if (el) el.textContent = val || "—"; };
    setText("modal-req-id", r.request_id);
    setText("modal-emp-name", r.employee_name);
    setText("modal-dept", r.department);
    setText("modal-location", r.location + (r.floor ? ` · ${r.floor}` : ""));
    setText("modal-intercom", r.intercom_no);
    const issueLabel = r.issue_type === "Other" ? (r.other_issue || "Other") : (r.issue_type || r.category || "—");
    setText("modal-issue", issueLabel);
    setText("modal-desc", r.description || "No description provided.");
    setText("modal-remarks", r.remarks || "—");

    const statusEl = document.getElementById("modal-status");
    if (statusEl) {
        if (status === "Pending") statusEl.className = "font-bold text-yellow-600";
        else if (status === "In Progress") statusEl.className = "font-bold text-indigo-600";
        else statusEl.className = "font-bold text-green-600";
        statusEl.textContent = status;
    }

    // Show/hide assign section based on status
    const assignSection = document.getElementById("assign-section");
    const assignBtn = document.getElementById("assign-btn");
    if (status === "Completed") {
        if (assignSection) assignSection.style.display = "none";
        if (assignBtn) assignBtn.style.display = "none";
    } else {
        if (assignSection) assignSection.style.display = "block";
        if (assignBtn) assignBtn.style.display = "flex";
        // Pre-select current technician
        const select = document.getElementById("technician-select");
        if (select && r.technician_name) {
            const opt = [...select.options].find(o => o.value === r.technician_name);
            select.value = opt ? r.technician_name : "";
        } else if (select) {
            select.value = "";
        }
    }

    const modal = document.getElementById("assign-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
}

function closeModal() {
    const modal = document.getElementById("assign-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    currentModalId = null;
}

// ─── ASSIGN TECHNICIAN ────────────────────────────────────────
async function assignTechnician() {
    if (!currentModalId) return;
    const select = document.getElementById("technician-select");
    const techName = select?.value;
    if (!techName) {
        alert("Please select a technician before assigning.");
        return;
    }

    // Get technician emp_id from selected option's data attribute
    const selectedOpt = select.options[select.selectedIndex];
    const techId = selectedOpt?.dataset?.techId || "";

    console.log("techName:", techName);
    console.log("techId:", techId);

    const btn = document.getElementById("assign-btn");
    if (btn) { btn.disabled = true; btn.textContent = "Assigning..."; }

    try {
        const res = await fetch(`${API_BASE}/api/issue-requests/${currentModalId}/assign`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ technician_name: techName, technician_id: techId })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to assign");

        closeModal();
        await loadIssues(currentPage);
        await loadTechnicians();
        showSuccessToast(`Technician "${techName}" assigned successfully.`);
    } catch (err) {
        alert(err.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<span class="material-symbols-outlined text-[18px]">person_add</span>Assign Technician'; }
    }
}
// ─── SIMPLE TOAST ─────────────────────────────────────────────
function showSuccessToast(msg) {
    const toast = document.createElement("div");
    toast.className = "fixed bottom-6 right-6 z-[9999] bg-green-600 text-white px-5 py-3 rounded-xl shadow-lg text-sm font-bold flex items-center gap-2 animate-in slide-in-from-bottom-4 duration-300";
    toast.innerHTML = `<span class="material-symbols-outlined text-[18px]">check_circle</span>${msg}`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

// ─── LOGOUT ───────────────────────────────────────────────────
function handleLogout() {
    if (confirm("Are you sure you want to logout?")) {
        sessionStorage.clear();
        window.location.href = "./AdminLogin.html";
    }
}

// ─── DATE ─────────────────────────────────────────────────────
function setToday() {
    const el = document.getElementById("dateText");
    if (el) el.innerText = new Date().toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}
setToday();
setInterval(setToday, 60000);

// Close modal on backdrop click
document.getElementById("assign-modal")?.addEventListener("click", function (e) {
    if (e.target === this) closeModal();
});

// Initial load
loadIssues(1);
loadTechnicians();

