// frontend/js/tech_dash.js
/* ==========================================
   TECHNICIAN WORKSPACE SCRIPT
   ==========================================
   - Loads issues assigned to the technician
   - Summary stats cards
   - Filter by status
   - Update issue status & remarks modal
   - Persistent theme toggle
========================================== */

const API_BASE = window.location.origin;

// State
let allIssues = [];
let filteredIssues = [];
let currentModalId = null;

// Auth check
const user = JSON.parse(sessionStorage.getItem("user"));
if (!user || user.role !== "Technician") {
    window.location.href = "./technician_login.html";
} else {
    const sn = document.getElementById("sidebar-name");
    const sa = document.getElementById("sidebar-avatar");
    if (sn) sn.innerText = user.name || "Technician";
    if (sa && user.name) sa.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=135bec&color=fff`;
}

// ─── LOAD ASSIGNED ISSUES ─────────────────────────────────────
async function loadIssues() {
    try {
        // Query by name since Admin assign sets technician_name
        const queryVal = encodeURIComponent(user.name);
        const res = await fetch(`${API_BASE}/api/issue-requests/technician/${queryVal}`);
        if (!res.ok) throw new Error("Fetch failed");
        allIssues = await res.json();
        applyFilters();
        updateStats();
    } catch (err) {
        console.error(err);
        document.getElementById("issue-table-body").innerHTML =
            `<tr><td colspan="6" class="px-6 py-10 text-center text-red-500">Error loading requests. Ensure server is running.</td></tr>`;
    }
}

// ─── APPLY FILTERS ───────────────────────────────────────────
function applyFilters() {
    const status = (document.getElementById("filter-status")?.value || "");

    filteredIssues = allIssues.filter(r => {
        return !status || (r.status || "Pending") === status;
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

    if (filteredIssues.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="px-6 py-10 text-center text-gray-500 dark:text-gray-400">No assigned issues found.</td></tr>`;
        return;
    }

    tbody.innerHTML = filteredIssues.map(r => {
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
            <td class="px-5 py-4">${statusHtml}</td>
            <td class="px-5 py-4">
                <button onclick="openModal('${r._id}')"
                    class="animated-btn px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all flex items-center gap-1">
                    <span class="material-symbols-outlined text-[14px]">edit</span>Update Status
                </button>
            </td>
        </tr>`;
    }).join("");
}

// ─── MODAL CONTROLS ──────────────────────────────────────────
function openModal(id) {
    const r = allIssues.find(x => String(x._id) === String(id));
    if (!r) return;
    currentModalId = id;

    // Populate text
    const setText = (elId, val) => { const el = document.getElementById(elId); if (el) el.textContent = val || "—"; };
    setText("modal-req-id",   r.request_id);
    setText("modal-emp-name", r.employee_name);
    setText("modal-location", r.location + (r.floor ? ` · ${r.floor}` : ""));
    const issueLabel = r.issue_type === "Other" ? (r.other_issue || "Other") : (r.issue_type || r.category || "—");
    setText("modal-issue",    issueLabel);
    setText("modal-desc",     r.description || "No description provided.");

    // Form settings
    document.getElementById("update-status").value = r.status || "Pending";
    document.getElementById("update-remarks").value = r.remarks || "";

    handleStatusChange();

    const modal = document.getElementById("update-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
}

function closeModal() {
    const modal = document.getElementById("update-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    currentModalId = null;
}

// Triggered when user selects status inside Modal
function handleStatusChange() {
    const statusVal = document.getElementById("update-status").value;
    const remarksReq = document.getElementById("remarks-required");
    const remarksHelp = document.getElementById("remarks-help");

    if (statusVal === "Pending") {
        if (remarksReq) remarksReq.classList.remove("hidden");
        if (remarksHelp) {
            remarksHelp.textContent = "Kindly specify in detail why the request is on hold (e.g. 'on hold because of order delivery wait').";
            remarksHelp.className = "text-xs text-yellow-600 dark:text-yellow-400 font-semibold mt-1";
        }
    } else {
        if (remarksReq) remarksReq.classList.add("hidden");
        if (remarksHelp) {
            remarksHelp.textContent = "Please describe the work done or actions taken.";
            remarksHelp.className = "text-xs text-text-muted-light dark:text-text-muted-dark mt-1";
        }
    }
}

// ─── SAVE STATUS UPDATE ──────────────────────────────────────
async function saveStatusUpdate() {
    if (!currentModalId) return;

    const status = document.getElementById("update-status").value;
    const remarks = document.getElementById("update-remarks").value.trim();

    if (status === "Pending" && !remarks) {
        alert("Please enter remarks describing why this issue is pending / on hold (e.g. order delivery wait).");
        return;
    }

    const btn = document.getElementById("save-status-btn");
    if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }

    try {
        const res = await fetch(`${API_BASE}/api/issue-requests/${currentModalId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                status,
                remarks
            })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to update");

        closeModal();
        await loadIssues();
        showSuccessToast("Issue request updated successfully.");
    } catch (err) {
        alert(err.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<span class="material-symbols-outlined text-[18px]">save</span>Save Changes'; }
    }
}

// ─── SUCCESS TOAST ───────────────────────────────────────────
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
        window.location.href = "./technician_login.html";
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
document.getElementById("update-modal")?.addEventListener("click", function(e) {
    if (e.target === this) closeModal();
});

// ─── PERSISTENT THEME TOGGLE ──────────────────────────────────
function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.toggle("dark");
    localStorage.setItem("theme", isDark ? "dark" : "light");
    const themeText = document.getElementById("themeText");
    if (themeText) {
        themeText.innerText = isDark ? "Light Mode" : "Dark Mode";
    }
}

const toggleBtn = document.getElementById("ToggleBtn");
if (toggleBtn) {
    toggleBtn.addEventListener("click", toggleTheme);
    // Init theme UI text
    const html = document.documentElement;
    const isDark = html.classList.contains("dark");
    const themeText = document.getElementById("themeText");
    if (themeText) {
        themeText.innerText = isDark ? "Light Mode" : "Dark Mode";
    }
}

// Initial load
loadIssues();
