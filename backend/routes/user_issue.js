// ==========================================
//      USER SERVICE / ISSUE REQUESTS ROUTES
// ==========================================
// Provides service request management for users, admin, and technicians

const express = require("express");
const router = express.Router();
const IssueRequest = require("../model/IssueRequest");
const Hardware = require("../model/hardware");
const User = require("../model/users");

// ==========================================
//      GET NEXT SERVICE REQUEST ID
// ==========================================
// GET /api/issue-requests/next-id
router.get("/next-id", async (req, res) => {
    try {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        const hours = String(now.getHours()).padStart(2, "0");
        const minutes = String(now.getMinutes()).padStart(2, "0");
        const seconds = String(now.getSeconds()).padStart(2, "0");

        // Format: SR-YYYYMMDD-HHMMSS  e.g. SR-20260623-143022
        const next_id = `SR-${year}${month}${day}-${hours}${minutes}${seconds}`;
        res.json({ next_id });
    } catch (err) {
        console.error("❌ Next Request ID API Error:", err);
        res.status(500).json({ message: "Failed to generate request ID" });
    }
});

// ==========================================
//      GET REQUESTS ASSIGNED TO TECHNICIAN
// ==========================================
// GET /api/issue-requests/technician/:tech_id
router.get("/technician/:tech_id", async (req, res) => {
    try {
        const techId = req.params.tech_id;

        // Find user by emp_id or username to fetch their actual name
        const techUser = await User.findOne({
            $or: [
                { emp_id: techId },
                { username: techId }
            ]
        }).lean();

        const searchTerms = [techId];
        if (techUser && techUser.name) {
            searchTerms.push(techUser.name);
        }

        const requests = await IssueRequest.find({
            $or: [
                { technician_id: { $in: searchTerms } },
                { technician_name: { $in: searchTerms } }
            ]
        })
            .sort({ created_at: -1 }).lean();

        const enriched = requests.map(doc => ({
            _id: doc._id,
            request_id: doc.request_id || String(doc._id),
            emp_id: doc.emp_id,
            employee_name: doc.employee_name || "Unknown",
            department: doc.department || "",
            intercom_no: doc.intercom_no || "",
            location: doc.location || "",
            floor: doc.floor || "",
            issue_type: doc.issue_type || doc.category || "",
            other_issue: doc.other_issue || "",
            description: doc.description || "",
            status: doc.status || "Pending",
            technician_status: doc.technician_status || "Unassigned",
            technician_name: doc.technician_name || "",
            remarks: doc.remarks || "",
            created_at: doc.created_at || new Date()
        }));

        res.json(enriched);
    } catch (err) {
        console.error("❌ Technician Requests API Error:", err);
        res.status(500).json({ message: "Failed to load technician requests" });
    }
});

// ==========================================
//      GET USER'S ISSUE REQUESTS
// ==========================================
// GET /api/issue-requests/user/:emp_id
router.get("/user/:emp_id", async (req, res) => {
    try {
        const empId = req.params.emp_id;
        if (!empId) return res.status(400).json({ message: "emp_id is required" });

        const user = await User.findOne({ emp_id: empId }).lean();
        const requests = await IssueRequest.find({ emp_id: empId })
            .sort({ created_at: -1 }).lean();

        const enriched = requests.map(doc => ({
            _id: doc._id,
            request_id: doc.request_id || String(doc._id),
            emp_id: doc.emp_id,
            employee_name: doc.employee_name || (user ? user.name : "Unknown"),
            department: doc.department || (user ? user.dept : ""),
            intercom_no: doc.intercom_no || "",
            location: doc.location || "",
            floor: doc.floor || "",
            issue_type: doc.issue_type || doc.category || "",
            other_issue: doc.other_issue || "",
            description: doc.description || "",
            status: doc.status || "Pending",
            technician_status: doc.technician_status || "Unassigned",
            technician_name: doc.technician_name || "Unassigned",
            remarks: doc.remarks || "",
            created_at: doc.created_at || new Date(),
            // Legacy compat
            category: doc.category || doc.issue_type || "General",
            issue: doc.issue || doc.issue_type || "General",
            priority: doc.priority || "Pending",
            asset_id: doc.asset_id || "",
            asset_name: doc.request_id || "Service Request"
        }));

        res.json(enriched);
    } catch (err) {
        console.error("❌ User Issue Requests API Error:", err);
        res.status(500).json({ message: "Failed to load user issue requests" });
    }
});

// ==========================================
//      GET ALL ISSUE REQUESTS (Admin)
// ==========================================
// GET /api/issue-requests
router.get("/", async (req, res) => {
    try {
        const requests = await IssueRequest.find().sort({ created_at: -1 }).lean();

        const enriched = requests.map(doc => ({
            _id: doc._id,
            request_id: doc.request_id || String(doc._id),
            emp_id: doc.emp_id,
            emp_name: doc.employee_name || "Unknown",
            employee_name: doc.employee_name || "Unknown",
            department: doc.department || "",
            intercom_no: doc.intercom_no || "",
            location: doc.location || "",
            floor: doc.floor || "",
            issue_type: doc.issue_type || doc.category || "",
            other_issue: doc.other_issue || "",
            description: doc.description || "",
            status: doc.status || "Pending",
            technician_status: doc.technician_status || "Unassigned",
            technician_id: doc.technician_id || "",
            technician_name: doc.technician_name || "",
            remarks: doc.remarks || "",
            created_at: doc.created_at || new Date(),
            // Legacy compat
            category: doc.category || doc.issue_type || "General",
            issue: doc.issue || doc.issue_type || "General",
            priority: doc.priority || "Pending",
            asset_id: doc.asset_id || "",
            asset_name: doc.request_id || "Service Request",
            emp_dept: doc.department || ""
        }));

        res.json(enriched);
    } catch (err) {
        console.error("❌ Issue Requests API Error:", err);
        res.status(500).json({ message: "Failed to load issue requests" });
    }
});

// ==========================================
//      GET SINGLE ISSUE REQUEST
// ==========================================
// GET /api/issue-requests/:id
router.get("/:id", async (req, res) => {
    try {
        const request = await IssueRequest.findById(req.params.id).lean();
        if (!request) return res.status(404).json({ message: "Issue request not found" });

        res.json({
            _id: request._id,
            request_id: request.request_id || String(request._id),
            emp_id: request.emp_id,
            employee_name: request.employee_name || "Unknown",
            emp_name: request.employee_name || "Unknown",
            department: request.department || "",
            intercom_no: request.intercom_no || "",
            location: request.location || "",
            floor: request.floor || "",
            issue_type: request.issue_type || request.category || "",
            other_issue: request.other_issue || "",
            description: request.description || "",
            status: request.status || "Pending",
            technician_status: request.technician_status || "Unassigned",
            technician_id: request.technician_id || "",
            technician_name: request.technician_name || "",
            remarks: request.remarks || "",
            created_at: request.created_at || new Date(),
            category: request.category || request.issue_type || "General",
            issue: request.issue || request.issue_type || "General",
            priority: request.priority || "Pending"
        });
    } catch (err) {
        console.error("❌ Issue Request Detail API Error:", err);
        res.status(500).json({ message: "Failed to load issue request" });
    }
});

// ==========================================
//      CREATE ISSUE REQUEST
// ==========================================
// POST /api/issue-requests
router.post("/", async (req, res) => {
    try {
        const { emp_id, employee_name, department, intercom_no, location, floor, issue_type, other_issue, description } = req.body;

        if (!emp_id || !employee_name || !department || !intercom_no || !location || !issue_type) {
            return res.status(400).json({ message: "Missing required fields" });
        }
        if ((location === "Admin Block" || location === "ATS Complex") && !floor) {
            return res.status(400).json({ message: "Floor is required for Admin Block and ATS Complex" });
        }
        if (issue_type === "Other" && !other_issue) {
            return res.status(400).json({ message: "Please specify the description for 'Other' issue type" });
        }


        // Auto generate Request ID based on timestamp
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        const hours = String(now.getHours()).padStart(2, "0");
        const minutes = String(now.getMinutes()).padStart(2, "0");
        const seconds = String(now.getSeconds()).padStart(2, "0");
        const request_id = `SR-${year}${month}${day}-${hours}${minutes}${seconds}`;

        const newRequest = new IssueRequest({
            request_id, emp_id, employee_name, department, intercom_no,
            location, floor: floor || "", issue_type,
            other_issue: other_issue || "", description: description || "",
            status: "Pending",
            asset_id: "", category: issue_type,
            issue: issue_type === "Other" ? (other_issue || "Other") : issue_type,
            priority: "Pending", technician_status: "Unassigned",
            technician_name: "", technician_id: "", remarks: ""
        });

        await newRequest.save();
        res.status(201).json({ message: "Request created", request_id: newRequest.request_id });
    } catch (err) {
        console.error("❌ Create Issue Request Error:", err);
        res.status(500).json({ message: "Failed to create issue request" });
    }
});

// ==========================================
//      ASSIGN TECHNICIAN (Admin only)
// ==========================================
router.put("/:id/assign", async (req, res) => {
    try {
        const { technician_name, technician_id } = req.body;

        if (!technician_name) {
            return res.status(400).json({ message: "Technician name is required" });
        }

        // Get existing request
        const existing = await IssueRequest.findById(req.params.id);

        if (!existing) {
            return res.status(404).json({ message: "Request not found" });
        }

        // If reassigned, free previous technician
        if (
            existing.technician_id &&
            existing.technician_id !== technician_id
        ) {
            await User.findOneAndUpdate(
                { emp_id: existing.technician_id },
                {
                    availability: "Free"
                }
            );
        }

        // Update issue
        existing.technician_name = technician_name;
        existing.technician_id = technician_id;
        existing.technician_status = "Assigned";
        existing.status = "In Progress";

        await existing.save();

        // Set assigned technician Busy
        await User.findOneAndUpdate(
            { emp_id: technician_id },
            {
                availability: "Busy"
            }
        );

        res.json({
            message: "Technician assigned successfully",
            request: existing
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            message: "Failed to assign technician"
        });
    }
});



// ==========================================
//      COMPLETE REQUEST (Technician only)
// ==========================================
// PUT /api/issue-requests/:id/complete
router.put("/:id/complete", async (req, res) => {
    try {

        const { remarks } = req.body;

        const issue = await IssueRequest.findById(req.params.id);

        if (!issue) {
            return res.status(404).json({
                message: "Request not found"
            });
        }

        issue.status = "Completed";
        issue.remarks = remarks || "";

        await issue.save();

        // Free technician
        if (issue.technician_id) {

            await User.findOneAndUpdate(
                {
                    emp_id: issue.technician_id
                },
                {
                    availability: "Free"
                }
            );

        }

        res.json({
            message: "Request marked as completed",
            request: issue
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            message: "Failed to complete request"
        });

    }
});
// ==========================================
//      UPDATE ISSUE REQUEST (generic)
// ==========================================
// PUT /api/issue-requests/:id
router.put("/:id", async (req, res) => {
    try {
        const { priority, technician_status, technician_id, technician_name, status, description, remarks } = req.body;
        const updateData = {};

        if (priority) updateData.priority = priority;
        if (technician_status) updateData.technician_status = technician_status;
        if (technician_id !== undefined) updateData.technician_id = technician_id;
        if (technician_name !== undefined) updateData.technician_name = technician_name;
        if (status) updateData.status = status;
        if (description !== undefined) updateData.description = description;
        if (remarks !== undefined) updateData.remarks = remarks;

        const updatedRequest = await IssueRequest.findByIdAndUpdate(req.params.id, updateData, { new: true });
        if (!updatedRequest) return res.status(404).json({ message: "Issue request not found" });

        res.json({ message: "Issue request updated successfully", request: updatedRequest });
    } catch (err) {
        console.error("❌ Update Issue Request Error:", err);
        res.status(500).json({ message: "Failed to update issue request" });
    }
});

// ==========================================
//      DELETE ISSUE REQUEST
// ==========================================
// DELETE /api/issue-requests/:id
router.delete("/:id", async (req, res) => {
    try {
        const deletedRequest = await IssueRequest.findByIdAndDelete(req.params.id);
        if (!deletedRequest) return res.status(404).json({ message: "Issue request not found" });
        res.json({ message: "Issue request deleted successfully", request_id: deletedRequest._id });
    } catch (err) {
        console.error("❌ Delete Issue Request Error:", err);
        res.status(500).json({ message: "Failed to delete issue request" });
    }
});

module.exports = router;
