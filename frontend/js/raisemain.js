// frontend/js/raisemain.js

// ==========================================
// USER SERVICE REQUEST PORTAL PAGE SCRIPT
// ==========================================

// API BASE URL
const API_BASE = window.location.origin;

// 1. Sidebar Active State
const links = document.querySelectorAll(".sidebar-link");
links.forEach(link => {
    link.addEventListener("click", () => {
        links.forEach(l => l.classList.remove("sidebar-active"));
        // Remove text color overrides when active so the white text shows through
        link.classList.remove("text-text-muted-light", "dark:text-text-muted-dark");
        link.classList.add("sidebar-active");
    });
});

// 2. Logout Logic
function handleLogout() {
    const confirmLogout = confirm("Are you sure you want to log out?");
    if (confirmLogout) {
        sessionStorage.clear();
        window.location.href = "../html/UserLogin.html";
    }
}

function getUserFromSession() {
    const sessionUser = sessionStorage.getItem("user");
    if (sessionUser) {
        try {
            return JSON.parse(sessionUser);
        } catch (e) {
            console.warn("Failed to parse session user", e);
            return null;
        }
    }
    return null;
}

// 3. Fetch Next Request ID
async function fetchNextRequestId() {
    try {
        const res = await fetch(`${API_BASE}/api/issue-requests/next-id`);
        if (!res.ok) throw new Error("Failed to fetch next request ID");
        const data = await res.json();
        document.getElementById("requestId").value = data.next_id || "";
    } catch (err) {
        console.error("Error loading next request ID:", err);
        document.getElementById("requestId").value = "SR20260001"; // Fallback
    }
}

// 4. Submit Service Request
async function submitIssueRequest() {
    const user = getUserFromSession();
    if (!user || !user.emp_id) {
        alert("Session expired. Please login again.");
        window.location.href = "../html/UserLogin.html";
        return;
    }

    const emp_id = user.emp_id;
    const employee_name = user.name || "";
    const department = user.dept || "";

    const intercom_no = document.getElementById("intercomNo").value.trim();
    const location = document.getElementById("location").value;
    const floor = document.getElementById("floor").value;
    const issue_type = document.getElementById("issueType").value;
    const other_issue = document.getElementById("otherIssue").value.trim();
    const description = document.getElementById("issueDescription").value.trim();

    // Field Validation
    if (!intercom_no) {
        alert("Please enter Intercommunication Number.");
        return;
    }
    if (!/^\d+$/.test(intercom_no)) {
        alert("Intercommunication Number must contain only integers.");
        return;
    }
    if (!location) {
        alert("Please select Location.");
        return;
    }
    if ((location === "Admin Block" || location === "ATS Complex") && !floor) {
        alert("Please select Floor.");
        return;
    }
    if (!issue_type) {
        alert("Please select Issue Type.");
        return;
    }
    if (issue_type === "Other" && !other_issue) {
        alert("Please specify the 'Other' issue.");
        return;
    }
    if (!description) {
        alert("Please enter Issue Description.");
        return;
    }

    const submitBtn = document.getElementById("submitRequestBtn");
    submitBtn.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/api/issue-requests`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                emp_id,
                employee_name,
                department,
                intercom_no,
                location,
                floor: (location === "Admin Block" || location === "ATS Complex") ? floor : "",
                issue_type,
                other_issue: issue_type === "Other" ? other_issue : "",
                description
            })
        });

        const data = await res.json();
        if (!res.ok) {
            alert(data.message || "Failed to submit request");
            return;
        }

        alert("Service request submitted successfully. Request ID: " + data.request_id);
        clearForm();
        window.location.href = "../html/user_dash.html";
    } catch (error) {
        console.error("Submit request error:", error);
        alert("Server error. Please try again later.");
    } finally {
        submitBtn.disabled = false;
    }
}

// 5. Clear Form fields
function clearForm() {
    document.getElementById("intercomNo").value = "";
    document.getElementById("location").value = "";
    document.getElementById("floor").value = "";
    document.getElementById("issueType").value = "";
    document.getElementById("otherIssue").value = "";
    document.getElementById("issueDescription").value = "";

    document.getElementById("floorDiv").style.display = "none";
    document.getElementById("otherIssueDiv").style.display = "none";

    fetchNextRequestId();
}

// 6. Page Initialization
window.addEventListener("DOMContentLoaded", () => {
    // Populate user info from session storage
    const user = getUserFromSession();
    if (user) {
        document.getElementById("employeeName").value = user.name || "N/A";
        document.getElementById("department").value = user.dept || "N/A";
    } else {
        alert("Please login first");
        window.location.href = "../html/UserLogin.html";
        return;
    }

    // Load dynamic Request ID
    fetchNextRequestId();

    // Toggle Floor select field based on location
    document.getElementById("location").addEventListener("change", function () {
        const floorDiv = document.getElementById("floorDiv");
        if (this.value === "Admin Block" || this.value === "ATS Complex") {
            floorDiv.style.display = "block";
        } else {
            floorDiv.style.display = "none";
            document.getElementById("floor").value = ""; // Reset
        }
    });

    // Toggle Other Issue text input based on issue type selection
    document.getElementById("issueType").addEventListener("change", function () {
        const otherIssueDiv = document.getElementById("otherIssueDiv");
        if (this.value === "Other") {
            otherIssueDiv.style.display = "block";
        } else {
            otherIssueDiv.style.display = "none";
            document.getElementById("otherIssue").value = ""; // Reset
        }
    });

    // Hook submit button click event
    const submitBtn = document.getElementById("submitRequestBtn");
    if (submitBtn) {
        submitBtn.addEventListener("click", submitIssueRequest);
    }
});