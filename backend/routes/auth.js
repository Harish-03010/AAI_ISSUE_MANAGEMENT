const express = require('express');
const router = express.Router();
const User = require('../model/users'); // Import your schema
const IssueRequest = require("../model/IssueRequest");
const multer = require('multer');
const XLSX = require('xlsx');

// Multer storage in memory
const upload = multer({ storage: multer.memoryStorage() });

// POST: /api/superadmin/login
router.post('/superadminlogin', async (req, res) => {
    try {
        const { username, password } = req.body;

        // 1. Find user
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(401).json({ message: "Invalid Credentials" });
        }

        // 2. Check Password
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid Credentials" });
        }

        // 3. SAFER Role Check (Prevents crash if role is missing)
        if (!user.role || user.role.toLowerCase() !== 'superadmin') {
            return res.status(403).json({ message: "Invalid Credentials" });
        }

        // 4. REMOVED the "req.session" line that was causing the 500 error.
        // We will send the user info to the browser instead.

        res.status(200).json({
            message: "Login Successful",
            redirectUrl: "/superadminDash.html",
            // Send user data so the frontend can save it
            user: {
                id: user._id,
                username: user.username,
                role: user.role
            }
        });

    } catch (err) {
        console.error("Login Error:", err); // Now you can see errors in terminal
        res.status(500).json({ message: "Server Error" });
    }
});


// POST /user-login - Regular user login (non-admin)
router.post('/user-login', async (req, res) => {
    const { username, password } = req.body;

    try {
        // 1. Check if the user exists
        const user = await User.findOne({ username: username });

        if (!user) {
            console.log("User Login failed: User not found");
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: "Invalid password" });
        }


        // 3. Validate Role (Reject admin users - they should use admin login)
        if (!user.role || user.role.toLowerCase() === 'admin' || user.role.toLowerCase() === 'superadmin') {
            return res.status(403).json({ success: false, message: "Invalid Credentials" });
        }

        console.log("User Login successful for user:", username);
        // 4. Success Response
        res.json({
            success: true,
            message: "Login Successful",
            user: {
                name: user.name,
                role: user.role,
                emp_id: user.emp_id,
                username: user.username,
                dept: user.dept
            }
        });

    } catch (error) {
        console.log("User Login Error:");
        console.error("User Login Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// POST /login - Admin login only
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        // 1. Check if the user exists
        const user = await User.findOne({ username: username });

        console.log("Complete User Object:");
        console.log(user);

        console.log("Attempting login for user:", username);
        console.log("User found:", user ? "Yes" : "No");

        if (!user) {
            console.log("Login failed: User not found");
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const bcrypt = require("bcrypt");

        console.log("Entered Password :", password);
        console.log("Stored Hash      :", user.password);

        const isMatch = await bcrypt.compare(password, user.password);

        console.log("Password Match :", isMatch);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: "Invalid password" });
        }

        console.log("Role from DB :", user.role);
        console.log("Role Lowercase :", user.role ? user.role.toLowerCase() : "undefined");

        if (!user.role || user.role.toLowerCase() !== 'admin') {
            return res.status(403).json({ success: false, message: "Invalid Credentials" });
        }

        console.log("Login successful for user:", username);
        // 4. Success Response
        res.json({
            success: true,
            message: "Login Successful",
            user: {
                emp_id: user.emp_id,
                name: user.name,
                role: user.role,
                username: user.username
            }
        });

    } catch (error) {
        console.error("Login Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// POST /technician-login - Technician login
router.post('/technician-login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const user = await User.findOne({ username });
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        const isMatch = await user.comparePassword(password);
        if (!isMatch) return res.status(401).json({ success: false, message: "Invalid password" });

        if ((user.role || '').toLowerCase() !== 'technician') {
            return res.status(403).json({ success: false, message: "Access denied: Technicians only" });
        }

        res.json({
            success: true,
            message: "Login Successful",
            user: {
                emp_id: user.emp_id,
                name: user.name,
                role: user.role,
                username: user.username,
                dept: user.dept
            }
        });
    } catch (error) {
        console.error("Technician Login Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

// GET /users/:emp_id - Fetch user details by employee ID
router.get('/users/:emp_id', async (req, res) => {
    try {
        const user = await User.findOne({ emp_id: req.params.emp_id });

        if (!user) {
            console.log("User not found for emp_id:", req.params.emp_id);
            return res.status(404).json({ message: "User not found" });
        }

        console.log("User details fetched for emp_id:", req.params.emp_id);
        // Return user details (without password)
        res.json({
            emp_id: user.emp_id,
            name: user.name,
            role: user.role,
            dept: user.dept,
            username: user.username
        });

    } catch (error) {
        console.error("Error fetching user:", error);
        res.status(500).json({ message: "Server error" });
    }
});


// ==========================================
// SUPER ADMIN DASHBOARD API ROUTES
// ==========================================

// 1. GET ALL USERS (Populates the Dashboard Table)
router.get('/superadmin/users', async (req, res) => {
    try {
        // Fetch all users except superadmin, hide their passwords
        const users = await User.find({ role: { $ne: 'SuperAdmin' } }).select('-password');
        res.status(200).json(users);
    } catch (err) {
        console.error("Error fetching users:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

// 2. UPDATE USER ROLE (Promote/Demote)
router.patch('/superadmin/update-role/:id', async (req, res) => {
    try {
        const { role } = req.body;
        const userId = req.params.id;

        // Find user by MongoDB _id and update their role
        await User.findByIdAndUpdate(userId, { role: role });

        res.status(200).json({ message: "Role updated successfully" });
    } catch (err) {
        console.error("Error updating role:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

// 3. DELETE USER
router.delete('/superadmin/delete/:id', async (req, res) => {
    try {
        const userId = req.params.id;

        // Delete user by MongoDB _id
        await User.findByIdAndDelete(userId);

        res.status(200).json({ message: "User deleted successfully" });
    } catch (err) {
        console.error("Error deleting user:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

// POST: /api/reset-password
// Reset password by providing Username OR Employee ID
router.post('/reset-password', async (req, res) => {
    try {
        const { identifier, newPassword } = req.body;

        // 1. Validation
        if (!identifier || !newPassword) {
            return res.status(400).json({ message: "Please provide ID/Username and a new password" });
        }

        // 2. Find User (Checks both 'username' AND 'emp_id')
        const user = await User.findOne({
            $or: [
                { username: identifier },
                { emp_id: identifier }
            ]
        });

        if (!user) {
            return res.status(404).json({ message: "User not found with that Username or Employee ID" });
        }
        if (newPassword.length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters long" });
        }

        // 3. Update Password
        // We set the property directly. The Schema's pre('save') hook will automatically hash it.
        user.password = newPassword;
        user.passwordChangedCount = 0; // Reset change counter on admin reset
        await user.save();

        res.status(200).json({
            message: `Password successfully updated for ${user.username} (${user.role})`
        });

    } catch (err) {
        console.error("Reset Password Error:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

// FRONTEND AUTH HELPERS
function requireSuperAdmin() {
    const sa = JSON.parse(sessionStorage.getItem('superadmin_user'));
    if (!sa || sa.role.toLowerCase() !== 'superadmin') {
        window.location.href = '/SuperAdminLogin.html';
    }
}

// Add this inside your API routes configuration
// IF YOU ARE USING EXPRESS ROUTER (likely in routes/superAdmin.js):
router.patch('/superadmin/update-details/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, emp_id, dept, username } = req.body;

        // "User" should be your MongoDB Model name
        const updatedUser = await User.findByIdAndUpdate(id, {
            name,
            emp_id,
            dept,
            username
        }, { new: true }); // {new: true} returns the updated document

        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        res.json({ message: "User details updated successfully", user: updatedUser });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error updating details" });
    }
});

/* NOTE: If you are putting this directly in server.js instead of a router file, 
   change "router.patch" to "app.patch" and ensure the path 
   matches the full URL: '/api/superadmin/update-details/:id' 
*/

// ==========================================
// GET ALL TECHNICIANS (Admin: Populate Dropdown)
// ==========================================
// GET /api/technicians
router.get('/technicians', async (req, res) => {
    try {

        const technicians = await User.find({
            role: "Technician"
        }).select("-password").lean();

        for (const tech of technicians) {

            const activeWorks = await IssueRequest.countDocuments({
                $or: [
                    { technician_id: tech.emp_id },
                    { technician_name: tech.name }
                ],
                status: { $ne: "Completed" }
            });

            tech.activeWorks = activeWorks;

        }

        res.status(200).json(technicians);

    } catch (err) {

        console.error("Error fetching technicians:", err);

        res.status(500).json({
            message: "Server Error"
        });

    }
});

// ==========================================
// ADD NEW USER (Superadmin: Add Employee/Admin)
// ==========================================
// POST /superadmin/add-user
router.post('/superadmin/add-user', async (req, res) => {
    try {
        const { name, emp_id, dept, username, password, role } = req.body;

        // Validate required fields
        if (!name || !emp_id || !dept || !username || !password || !role) {
            return res.status(400).json({ message: "All fields are required" });
        }

        // Only allow Employee, Admin, or Technician
        if (!['Employee', 'Admin', 'Technician'].includes(role)) {
            return res.status(400).json({ message: "Role must be 'Employee', 'Admin', or 'Technician'" });
        }

        // Check for duplicate emp_id or username
        const existing = await User.findOne({ $or: [{ emp_id }, { username }] });
        if (existing) {
            return res.status(409).json({ message: "User with this Employee ID or Username already exists" });
        }

        if (password.length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters long" });
        }

        // Create and save new user
        const newUser = new User({ name, emp_id, dept, username, password, role });
        await newUser.save();

        res.status(201).json({
            message: "User created successfully", user: {
                name: newUser.name,
                emp_id: newUser.emp_id,
                dept: newUser.dept,
                username: newUser.username,
                role: newUser.role
            }
        });
    } catch (error) {
        console.error("Add User Error:", error);
        res.status(500).json({ message: "Server error" });
    }
});





router.post('/superadmin/bulk-import', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded' });
        }

        // ── Parse file into rows ──────────────────────────────────────────
        let rows = [];
        const ext = req.file.originalname.split('.').pop().toLowerCase();

        if (ext === 'csv') {
            // Parse CSV from buffer
            const text = req.file.buffer.toString('utf8');
            const lines = text.split(/\r?\n/).filter(l => l.trim());
            const headers = lines[0].split(',').map(h => h.trim().toLowerCase());

            for (let i = 1; i < lines.length; i++) {
                const cols = lines[i].split(',').map(c => c.trim());
                const row = {};
                headers.forEach((h, idx) => row[h] = cols[idx] || '');
                rows.push(row);
            }
        } else {
            // Parse Excel (xlsx / xls) from buffer
            const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const raw = XLSX.utils.sheet_to_json(sheet, { defval: '' });
            // Normalize header keys to lowercase
            rows = raw.map(r => {
                const norm = {};
                Object.keys(r).forEach(k => norm[k.toLowerCase().trim()] = String(r[k]).trim());
                return norm;
            });
        }

        if (rows.length === 0) {
            return res.status(400).json({ message: 'File is empty or has no data rows' });
        }

        // ── Process each row ──────────────────────────────────────────────
        const results = [];
        const imported = [];
        const skipped = [];

        const ALLOWED_ROLES = ['Employee', 'Admin', 'Technician', 'Superadmin'];

        for (const row of rows) {
            // Support both "user_id" and "emp_id" column names
            const emp_id = (row['emp_id'] || row['user_id'] || '').trim();
            const name = (row['name'] || '').trim();
            const username = (row['username'] || '').trim();
            const dept = (row['dept'] || row['department'] || '').trim();
            const rawRole = (row['role'] || 'Employee').trim();

            // Normalize role capitalisation
            const role = rawRole.charAt(0).toUpperCase() + rawRole.slice(1).toLowerCase();

            // Validation
            if (!emp_id || !name || !username) {
                skipped.push({ emp_id, name, username, reason: 'Missing emp_id / name / username' });
                results.push({ emp_id, name, username, dept, role, status: 'SKIPPED - missing fields' });
                continue;
            }

            if (!ALLOWED_ROLES.includes(role)) {
                skipped.push({ emp_id, name, username, reason: `Invalid role: ${rawRole}` });
                results.push({ emp_id, name, username, dept, role, status: `SKIPPED - invalid role` });
                continue;
            }

            // Auto-generate password
            const plainPassword = `${username}@AAI123`;

            try {
                const user = new User({ emp_id, name, username, dept, role, password: plainPassword });
                await user.save(); // pre-save hook bcrypts the password

                imported.push({ emp_id, name, username, dept, role, plainPassword });
                results.push({ emp_id, name, username, dept, role, status: 'SUCCESS' });

            } catch (err) {
                if (err.code === 11000) {
                    const dupField = Object.keys(err.keyPattern || {})[0] || 'field';
                    skipped.push({ emp_id, name, username, reason: `Duplicate ${dupField}` });
                    results.push({ emp_id, name, username, dept, role, status: `SKIPPED - duplicate ${dupField}` });
                } else {
                    skipped.push({ emp_id, name, username, reason: err.message });
                    results.push({ emp_id, name, username, dept, role, status: `FAILED - ${err.message}` });
                }
            }
        }

        res.status(200).json({
            message: `Import complete: ${imported.length} imported, ${skipped.length} skipped`,
            summary: {
                total: rows.length,
                imported: imported.length,
                skipped: skipped.length,
            },
            imported, // includes plainPassword — shown in UI so admin can distribute
            skipped,
            results
        });

    } catch (err) {
        console.error('Bulk Import Error:', err);
        res.status(500).json({ message: err.message || 'Server error during bulk import' });
    }
});

module.exports = router;

