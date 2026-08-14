//frontend/js/user_issue.js

// ==========================================
// USER ISSUE TRACKING PAGE SCRIPT
// ==========================================

//API BASE URL
const API_BASE = window.location.origin;


let showToast; // will be dynamically imported on page load


// --- API & CONFIG ---
const API_URL = `${API_BASE}/api/issue-requests/user`; // GET /api/issue-requests/user/:emp_id
let allRequests = [];
let currentPage = 1;
const itemsPerPage = 5;
let currentFilter = 'All';

// --- 1. SETUP ---
const user = JSON.parse(sessionStorage.getItem("user"));

document.addEventListener('DOMContentLoaded', () => {
    if (!user) {
        window.location.href = "./UserLogin.html";
        return;
    }
    // Update Sidebar
    document.getElementById("sidebar-name").innerText = user.name || "User";
    document.getElementById("sidebar-id").innerText = user.emp_id || "ID";
    if (user.name) {
        const avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name)}&background=135bec&color=fff`;
        document.getElementById("sidebar-avatar").style.backgroundImage = `url('${avatar}')`;
    }

    // Fetch Data
    fetchRequests();
});

// --- 2. FETCH DATA ---
async function fetchRequests() {
    try {
        console.log("[TRACK REQUESTS] Fetching user requests for emp_id:", user.emp_id);
        const response = await fetch(`${API_URL}/${user.emp_id}`);
        if (!response.ok) throw new Error("Fetch failed");
        allRequests = await response.json();
        console.log("[TRACK REQUESTS] Requests fetched successfully:", allRequests);
        console.log("[TRACK REQUESTS] Department values:", allRequests.map(r => ({ request_id: r.request_id, department: r.department || r.dept })));
        renderTable();
    } catch (error) {
        console.error("[TRACK REQUESTS] Error fetching data:", error);
        document.getElementById("track-table-body").innerHTML = `<tr><td colspan="8" class="px-6 py-8 text-center text-red-500">Failed to load data.</td></tr>`;
    }
}

// --- 3. RENDER LOGIC ---
function renderTable() {
    const tbody = document.getElementById("track-table-body");

    // Filter only by status
    let filtered = allRequests.filter(req => {
        const derivedStatus = req.status || 'Pending';
        const statusMatch = currentFilter === 'All' || derivedStatus === currentFilter;
        req._derivedStatus = derivedStatus;
        return statusMatch;
    });

    // Pagination
    const total = filtered.length;
    const totalPages = Math.ceil(total / itemsPerPage) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const start = (currentPage - 1) * itemsPerPage;
    const end = start + itemsPerPage;
    const pageData = filtered.slice(start, end);

    // Update Counts
    document.getElementById("total-items").innerText = total;
    document.getElementById("page-start").innerText = total > 0 ? start + 1 : 0;
    document.getElementById("page-end").innerText = Math.min(end, total);
    document.getElementById("current-page-num").innerText = currentPage;
    document.getElementById("prev-btn").disabled = currentPage === 1;
    document.getElementById("next-btn").disabled = currentPage === totalPages;

    // HTML Generation
    if (pageData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="px-6 py-8 text-center text-text-muted-light">No records found.</td></tr>`;
        return;
    }

    tbody.innerHTML = pageData.map(req => {
        const derivedStatus = req.status || 'Pending';

        // Styles for derived status
        let statusClass = "bg-gray-100 text-gray-700";
        let statusDot = "bg-gray-500";
        if (derivedStatus === 'Completed') {
            statusClass = "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
            statusDot = "bg-green-600";
        } else if (derivedStatus === 'In Progress') {
            statusClass = "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300";
            statusDot = "bg-indigo-500";
        } else {
            statusClass = "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300";
            statusDot = "bg-yellow-600";
        }

        const assetLabel = req.request_id || "Service Request";
        const category = req.category || req.issue_type || "General";
        const issue = req.issue || req.issue_type || "General";
        const description = req.description || "No description provided.";
        const priority = req.priority ?? 'Pending';

        // Technician styling
        const techName = req.technician_name || 'Unassigned';
        let techClass = "text-[#4c669a] dark:text-gray-400 font-medium";
        if (techName === 'Unassigned') {
            techClass = "text-gray-400 italic text-xs";
        }

        return `
    <tr onclick="openModal('${req._id}')" class="hover:bg-[#f1f5f9] dark:hover:bg-[#2d3748] cursor-pointer transition-colors">
        <td class="px-6 py-4">
            <div class="flex flex-col">
                <span class="font-medium text-blue-600 dark:text-blue-400 font-mono">${assetLabel}</span>
                <span class="text-xs text-[#4c669a] dark:text-gray-400">Issue Request</span>
            </div>
        </td>
        <td class="px-6 py-4 text-[#0d121b] dark:text-white font-medium">${category}</td>
        <td class="px-6 py-4 text-[#4c669a] dark:text-gray-300">${issue}</td>
        <td class="px-6 py-4 text-[#0d121b] dark:text-white max-w-[200px] truncate" title="${description}">${description}</td>
        <td class="px-6 py-4">
            <span class="text-sm font-medium ${priority === 'High' ? 'text-red-500 font-bold' : priority === 'Medium' ? 'text-orange-500 font-bold' : 'text-green-600'}">${priority}</span>
        </td>
        <td class="px-6 py-4 ${techClass}">${techName}</td>
        <td class="px-6 py-4">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${statusClass} border border-transparent">
                <span class="size-1.5 rounded-full ${statusDot}"></span>
                ${derivedStatus}
            </span>
        </td>
    </tr>
    `;
    }).join('');
}

// Detail Modal Helpers
function openModal(id) {
    const r = allRequests.find(x => String(x._id) === String(id));
    if (!r) return;

    const setText = (elId, val) => { const el = document.getElementById(elId); if (el) el.textContent = val || "—"; };
    setText("modal-req-id",   r.request_id || r._id);
    setText("modal-location", r.location + (r.floor ? ` · ${r.floor}` : ""));
    setText("modal-issue",    r.issue_type === "Other" ? (r.other_issue || "Other") : (r.issue || r.category || "—"));
    setText("modal-priority", r.priority || "Pending");
    setText("modal-tech",     r.technician_name || "Unassigned");
    setText("modal-desc",     r.description || "No description provided.");
    setText("modal-remarks",  r.remarks || "—");

    const status = r.status || "Pending";
    const statusEl = document.getElementById("modal-status");
    if (statusEl) {
        if (status === "Pending") statusEl.className = "font-bold text-yellow-600";
        else if (status === "In Progress") statusEl.className = "font-bold text-indigo-600";
        else statusEl.className = "font-bold text-green-600";
        statusEl.textContent = status;
    }

    const modal = document.getElementById("detail-modal");
    if (modal) {
        modal.classList.remove("hidden");
        modal.classList.add("flex");
    }
}

function closeModal() {
    const modal = document.getElementById("detail-modal");
    if (modal) {
        modal.classList.add("hidden");
        modal.classList.remove("flex");
    }
}

// --- 4. ACTIONS ---
function filterRequests() {
    currentPage = 1;
    renderTable();
}

function handleStatusFilter() {
    const select = document.getElementById('status-filter');
    currentFilter = select.value;
    renderTable();
}

function changePage(dir) {
    currentPage += dir;
    renderTable();
}

// 5. Navigation
const links = document.querySelectorAll(".sidebar-link");
links.forEach(link => {
    link.addEventListener("click", () => {
        links.forEach(l => l.classList.remove("sidebar-active"));
        link.classList.add("sidebar-active");
    });
});

// Date Display
function formatDate(date) {
    return date.toLocaleDateString("en-US",
        {
            month: "short",
            day: "2-digit",
            year: "numeric"
        });
}
function setToday() {
    const dateText = document.getElementById("dateText");
    if (dateText) dateText.innerText = formatDate(new Date());
}

setToday();

function handleLogout() {
    if (confirm("Are you sure you want to log out?")) {
        sessionStorage.removeItem("user");
        window.location.href = "./UserLogin.html";
    }
}

// Theme Toggle
function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.toggle("dark");
    localStorage.setItem("theme", isDark ? "dark" : "light");
    const themeText = document.getElementById("themeText");
    if (themeText) {
        themeText.innerText = isDark ? "Light Mode" : "Dark Mode";
    }
}

// Initialize Theme Toggle
const toggleBtn = document.getElementById("ToggleBtn");
if (toggleBtn) {
    toggleBtn.addEventListener("click", toggleTheme);
    // Initialize theme text
    const html = document.documentElement;
    const isDark = html.classList.contains("dark");
    const themeText = document.getElementById("themeText"); 
    if (themeText) {
        themeText.innerText = isDark ? "Light Mode" : "Dark Mode";
    }       
}

// Close modal on backdrop click
document.getElementById("detail-modal")?.addEventListener("click", function(e) {
    if (e.target === this) closeModal();
});       