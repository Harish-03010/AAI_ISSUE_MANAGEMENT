//issueRequest.js
const mongoose = require("mongoose");

const requestSchema = new mongoose.Schema({
    request_id: String,
    emp_id: String,
    employee_name: String,
    department: String,
    intercom_no: String,
    location: String,
    floor: String,
    issue_type: String,
    other_issue: String,
    description: String,
    status: {
        type: String,
        enum: ["Pending", "In Progress", "Completed"],
        default: "Pending"
    },
    remarks: { type: String, default: "" },
    // Legacies for compatibility
    asset_id: { type: String, default: "" },
    category: { type: String, default: "General" },
    issue: { type: String, default: "General" },
    priority: {
        type: String,
        enum: ["Pending","Low","Medium","High"],
        default: "Pending"
    },
    created_at: { type: Date, default: Date.now },
    technician_status: {
        type: String,
        enum: ["Unassigned","Assigned"],
        default: "Unassigned"
    },
    technician_id: { type: String, default: "" },
    technician_name: { type: String, default: "" },
    // AI Analysis field for rule-based protocol
    aianalysis: {
        priority: { type: String, enum: ["Low", "Medium", "High"], default: "Low" },
        recommendation: { type: String, default: "" },
        reason: { type: String, default: "" }
    }
},{
    versionKey: false,
    collection: "issuerequests"
});

module.exports = mongoose.model("issuerequests", requestSchema);
