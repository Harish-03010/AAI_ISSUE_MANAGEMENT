require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcrypt');
const multer = require('multer');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, '../frontend')));

// =========================================================================
//                               SCHEMAS & MODELS
// =========================================================================

// 1. Vendors Model
const vendorsSchema = new mongoose.Schema(
  {
    gst_number: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    phone: {
      type: Number,
      required: true
    },
    seller_id: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    seller_name: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: false,
    collection: "vendors",
    versionKey: false
  }
);
const Vendor = mongoose.model("vendors", vendorsSchema);

// 2. Hardware Model
const HardwareSchema = new mongoose.Schema(
  {
    asset_id: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    model: {
      type: String,
      required: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: false,
    collection: "hardware",
    versionKey: false
  }
);
const Hardware = mongoose.model("hardware", HardwareSchema);

// 3. Purchases Model
const PurchaseSchema = new mongoose.Schema(
  {
    arrival_date: {
      type: Date,
      required: true
    },
    asset_name: {
      type: String,
      required: true,
      trim: true
    },
    model_name: {
      type: String,
      required: true,
      trim: true
    },
    purchase_id: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    seller_id: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: false,
    collection: "purchases",
    versionKey: false
  }
);
const Purchase = mongoose.model("purchases", PurchaseSchema);

// 4. Allocation Model
const AllocationSchema = new mongoose.Schema({
  asset_id: {
    type: String,
    required: true
  },
  emp_id: {
    type: String,
    required: true
  },
  request_id: {
    type: Number,
    required: true
  },
  allocated_date: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ["allocated", "rejected"],
    default: "allocated"
  }
},
  {
    versionKey: false,
    collection: "allocations"
  });
const Allocation = mongoose.model("allocations", AllocationSchema);

// 5. HardwareRequest Model
const hardwareRequestSchema = new mongoose.Schema({
  request_id: Number,
  asset_id: String,
  emp_id: String,
  quantity: Number,
  status: {
    type: String,
    enum: ["allocated", "rejected"],
    default: "allocated"
  },
  order_date: {
    type: Date,
    default: Date.now
  },
}, {
  versionKey: false,
  collection: "hardware_requests"
});
const HardwareRequest = mongoose.model("hardware_requests", hardwareRequestSchema);

// 6. HardwareIssue Model
const HardwareIssueSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true
    },
    issue: {
      type: String,
      required: true,
      trim: true
    },
    priority: {
      type: String,
      required: true,
      trim: true,
      enum: ["Pending","Low","Medium","High"],
      default: "Pending"
    }
  },
  {
    timestamps: false,
    collection: "hardware_issues",
    versionKey: false
  }
);
const HardwareIssue = mongoose.model("hardware_issues", HardwareIssueSchema);

// 7. IssueRequest Model
const issueRequestSchema = new mongoose.Schema({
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
    aianalysis: {
        priority: { type: String, enum: ["Low", "Medium", "High"], default: "Low" },
        recommendation: { type: String, default: "" },
        reason: { type: String, default: "" }
    }
},{
    versionKey: false,
    collection: "issuerequests"
});
const IssueRequest = mongoose.model("issuerequests", issueRequestSchema);

// 8. Users Model
const UserSchema = new mongoose.Schema(
  {
    dept: String,
    emp_id: {
      type: String,
      unique: true
    },
    name: String,
    username: {
      type: String,
      unique: true
    },
    password: {
      type: String,
      required: true
    },
    role: {
      type: String,
      enum: ['Employee', 'Admin', 'Superadmin', 'Technician'],
      default: 'Employee'
    },
    availability: {
      type: String,
      default: 'Free'
    },
    passwordChangedCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: false,
    collection: "users",
    versionKey: false
  }
);

UserSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

UserSchema.statics.generateTechId = async function () {
  const lastTech = await this.findOne({ role: 'Technician', emp_id: { $regex: '^TECH\\d+$' } })
    .sort({ emp_id: -1 })
    .select('emp_id')
    .lean();
  let nextNum = 1;
  if (lastTech && lastTech.emp_id) {
    const match = lastTech.emp_id.match(/^TECH(\d+)$/);
    if (match) {
      nextNum = parseInt(match[1], 10) + 1;
    }
  }
  return `TECH${String(nextNum).padStart(3, '0')}`;
};

UserSchema.methods.comparePassword = function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("users", UserSchema);


// =========================================================================
//                                   ROUTES
// =========================================================================

// --- 1. PROFILE ROUTER ---
const profileRouter = express.Router();
profileRouter.get("/", async (req, res) => {
	try {
		const { emp_id } = req.query;
		if (!emp_id) {
			return res.status(400).json({
				message: "emp_id query parameter is required"
			});
		}
		const user = await User.findOne({ emp_id });
		if (!user) {
			return res.status(404).json({
				message: "User not found"
			});
		}
		const allocations = await Allocation.find({ 
			emp_id: emp_id,
			status: "Allocated"
		});
		res.status(200).json({
			success: true,
			message: "Profile retrieved successfully",
			data: {
				emp_id: user.emp_id,
				name: user.name,
				username: user.username,
				role: user.role,
				dept: user.dept,
				allocationCount: allocations.length,
				allocatedAssets: allocations.map(a => a.asset_id),
				lastLogin: new Date().toLocaleString()
			}
		});
	} catch (err) {
		console.error("❌ Error fetching profile:", err);
		res.status(500).json({
			success: false,
			message: "Server error while fetching profile",
			error: err.message
		});
	}
});

profileRouter.get("/:identifier", async (req, res) => {
	try {
		const { identifier } = req.params;
		let user = await User.findOne({ emp_id: identifier });
		if (!user) {
			user = await User.findOne({ username: identifier });
		}
		if (!user) {
			return res.status(404).json({
				message: "User not found"
			});
		}
		const allocations = await Allocation.find({ 
			emp_id: user.emp_id,
			status: "Allocated"
		});
		res.status(200).json({
			success: true,
			message: "Profile retrieved successfully",
			data: {
				emp_id: user.emp_id,
				name: user.name,
				username: user.username,
				role: user.role,
				dept: user.dept,
				allocationCount: allocations.length,
				allocatedAssets: allocations.map(a => a.asset_id),
				lastLogin: new Date().toLocaleString()
			}
		});
	} catch (err) {
		console.error("❌ Error fetching profile:", err);
		res.status(500).json({
			success: false,
			message: "Server error while fetching profile",
			error: err.message
		});
	}
});
app.use('/api/profile', profileRouter);


// --- 2. USER PROFILE ROUTER ---
const userProfileRouter = express.Router();
userProfileRouter.get('/', async (req, res) => {
	const { emp_id } = req.query;
	if (!emp_id) return res.status(400).json({ message: 'emp_id required' });
	try {
		const user = await User.findOne({ emp_id, role: { $ne: 'admin' } }).lean();
		if (!user) return res.status(404).json({ message: 'User not found' });
		res.json(user);
	} catch (err) {
		res.status(500).json({ message: 'Server error' });
	}
});

userProfileRouter.put('/', async (req, res) => {
	const { emp_id, name, username, dept } = req.body;
	if (!emp_id) return res.status(400).json({ message: 'emp_id required' });
	try {
		const user = await User.findOneAndUpdate(
			{ emp_id, role: { $ne: 'admin' } },
			{ name, username, dept },
			{ new: true }
		).lean();
		if (!user) return res.status(404).json({ message: 'User not found' });
		res.json({ user });
	} catch (err) {
		res.status(500).json({ message: 'Server error' });
	}
});
app.use('/api/user/profile', userProfileRouter);


// --- 3. AUTH ROUTER ---
const authRouter = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

authRouter.post('/superadminlogin', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(401).json({ message: "Invalid Credentials" });
        }
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid Credentials" });
        }
        if (!user.role || user.role.toLowerCase() !== 'superadmin') {
            return res.status(403).json({ message: "Invalid Credentials" });
        }
        res.status(200).json({
            message: "Login Successful",
            redirectUrl: "/superadminDash.html",
            user: {
                id: user._id,
                username: user.username,
                role: user.role
            }
        });
    } catch (err) {
        console.error("Login Error:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

authRouter.post('/user-login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await User.findOne({ username: username });
        if (!user) {
            console.log("User Login failed: User not found");
            return res.status(404).json({ success: false, message: "User not found" });
        }
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: "Invalid password" });
        }
        if (!user.role || user.role.toLowerCase() !== 'employee') {
            return res.status(403).json({ success: false, message: "Invalid Credentials" });
        }
        console.log("User Login successful for user:", username);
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
        console.error("User Login Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

authRouter.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const user = await User.findOne({ username: username });
        if (!user) {
            console.log("Login failed: User not found");
            return res.status(404).json({ success: false, message: "User not found" });
        }
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: "Invalid password" });
        }
        if (!user.role || user.role.toLowerCase() !== 'admin') {
            return res.status(403).json({ success: false, message: "Invalid Credentials" });
        }
        console.log("Login successful for user:", username);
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

authRouter.post('/technician-login', async (req, res) => {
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

authRouter.get('/users/:emp_id', async (req, res) => {
    try {
        const user = await User.findOne({ emp_id: req.params.emp_id });
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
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

authRouter.get('/superadmin/users', async (req, res) => {
    try {
        const users = await User.find({ role: { $ne: 'SuperAdmin' } }).select('-password');
        res.status(200).json(users);
    } catch (err) {
        console.error("Error fetching users:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

authRouter.delete('/superadmin/delete/:id', async (req, res) => {
    try {
        const userId = req.params.id;
        await User.findByIdAndDelete(userId);
        res.status(200).json({ message: "User deleted successfully" });
    } catch (err) {
        console.error("Error deleting user:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

authRouter.post('/reset-password', async (req, res) => {
    try {
        const { identifier, newPassword } = req.body;
        if (!identifier || !newPassword) {
            return res.status(400).json({ message: "Please provide ID/Username and a new password" });
        }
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
        user.password = newPassword;
        user.passwordChangedCount = 0;
        await user.save();
        res.status(200).json({
            message: `Password successfully updated for ${user.username} (${user.role})`
        });
    } catch (err) {
        console.error("Reset Password Error:", err);
        res.status(500).json({ message: "Server Error" });
    }
});

authRouter.patch('/superadmin/update-details/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, emp_id, dept, username } = req.body;
        const updatedUser = await User.findByIdAndUpdate(id, {
            name,
            emp_id,
            dept,
            username
        }, { new: true });
        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }
        res.json({ message: "User details updated successfully", user: updatedUser });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error updating details" });
    }
});

authRouter.get('/technicians', async (req, res) => {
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
                status: { $regex: /^(pending|in progress|assigned)$/i }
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

authRouter.post('/superadmin/add-user', async (req, res) => {
    try {
        const { name, emp_id, dept, username, password, role } = req.body;
        if (!name || !emp_id || !dept || !username || !password || !role) {
            return res.status(400).json({ message: "All fields are required" });
        }
        if (!['Employee', 'Admin', 'Technician'].includes(role)) {
            return res.status(400).json({ message: "Role must be 'Employee', 'Admin', or 'Technician'" });
        }
        const existing = await User.findOne({ $or: [{ emp_id }, { username }] });
        if (existing) {
            return res.status(409).json({ message: "User with this Employee ID or Username already exists" });
        }
        if (password.length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters long" });
        }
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

authRouter.post('/superadmin/bulk-import', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded' });
        }
        let rows = [];
        const ext = req.file.originalname.split('.').pop().toLowerCase();
        if (ext === 'csv') {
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
            const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const raw = XLSX.utils.sheet_to_json(sheet, { defval: '' });
            rows = raw.map(r => {
                const norm = {};
                Object.keys(r).forEach(k => norm[k.toLowerCase().trim()] = String(r[k]).trim());
                return norm;
            });
        }
        if (rows.length === 0) {
            return res.status(400).json({ message: 'File is empty or has no data rows' });
        }
        const results = [];
        const imported = [];
        const skipped = [];
        const ALLOWED_ROLES = ['Employee', 'Admin', 'Technician', 'Superadmin'];
        for (const row of rows) {
            const emp_id = (row['emp_id'] || row['user_id'] || '').trim();
            const name = (row['name'] || '').trim();
            const username = (row['username'] || '').trim();
            const dept = (row['dept'] || row['department'] || '').trim();
            const rawRole = (row['role'] || 'Employee').trim();
            const role = rawRole.charAt(0).toUpperCase() + rawRole.slice(1).toLowerCase();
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
            const plainPassword = `${username}@AAI123`;
            try {
                const user = new User({ emp_id, name, username, dept, role, password: plainPassword });
                await user.save();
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
            imported,
            skipped,
            results
        });
    } catch (err) {
        console.error('Bulk Import Error:', err);
        res.status(500).json({ message: err.message || 'Server error during bulk import' });
    }
});
app.use('/api', authRouter);


// --- 4. DASHBOARD ROUTER ---
const dashboardRouter = express.Router();
dashboardRouter.get("/stats", async (req, res) => {
    try {
        const totalRequests = await HardwareRequest.countDocuments();
        const pendingRequests = await HardwareRequest.countDocuments({ status: { $regex: /^pending$/i } });
        const rejectedRequests = await HardwareRequest.countDocuments({ status: { $regex: /^rejected$/i } });
        const allocatedRequests = await HardwareRequest.countDocuments({ status: { $regex: /^allocated$/i } });
        const recentRequests = await HardwareRequest.find().sort({ order_date: -1 }).limit(5);

        const topAssetsRaw = await HardwareRequest.aggregate([
            { $group: { _id: "$asset_id", count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 }
        ]);

        const statusDistribution = await HardwareRequest.aggregate([
            {
                $group: {
                    _id: { $toLower: "$status" },
                    count: { $sum: 1 }
                }
            }
        ]);

        const empIds = recentRequests.map(r => r.emp_id);
        const assetIds = [...recentRequests.map(r => r.asset_id), ...topAssetsRaw.map(t => t._id)];

        const [users, hardwares] = await Promise.all([
            User.find({ emp_id: { $in: empIds } }),
            Hardware.find({ asset_id: { $in: assetIds } })
        ]);

        const userMap = {};
        users.forEach(u => userMap[u.emp_id] = u.name);

        const hardwareMap = {};
        hardwares.forEach(h => {
            hardwareMap[h.asset_id] = `${h.name} - ${h.model}`;
        });

        const enrichedRequests = recentRequests.map(req => ({
            ...req.toObject(),
            asset_name: hardwareMap[req.asset_id] || req.asset_id,
            employee_name: userMap[req.emp_id] || req.emp_id
        }));

        const enrichedTopAssets = topAssetsRaw.map(item => ({
            asset_name: hardwareMap[item._id] || item._id,
            count: item.count
        }));

        res.json({
            total: totalRequests,
            pending: pendingRequests,
            rejected: rejectedRequests,
            allocated: allocatedRequests,
            recent_activity: enrichedRequests,
            chart_top_assets: enrichedTopAssets,
            chart_status_dist: statusDistribution
        });
    } catch (err) {
        console.error("❌ Dashboard API Error:", err);
        res.status(500).json({ message: err.message });
    }
});
app.use('/api/dashboard', dashboardRouter);


// --- 5. USER DASHBOARD ROUTER ---
const uDashRouter = express.Router();
function normalizeStatusDash(status = "") {
	const value = status.toLowerCase();
	if (value === "rejected") return "Rejected";
	if (value === "completed" || value === "allocated") return "Completed";
	if (value === "approved") return "Approved";
	if (value === "in progress") return "In Progress";
	return "Pending";
}

uDashRouter.get("/stats", async (req, res) => {
	try {
		const empId = req.query.emp_id;
		if (!empId) {
			return res.status(400).json({ message: "emp_id query parameter is required" });
		}
		const requests = await HardwareRequest.find({ emp_id: empId }).lean();
		const total = requests.length;
		const completed = requests.filter((r) => /^(completed|allocated)$/i.test(r.status || "")).length;
		const rejected = requests.filter((r) => /^(rejected)$/i.test(r.status || "")).length;
		const pending = requests.filter((r) => /^(pending)$/i.test(r.status || "")).length;

		res.json({
			total,
			rejected,
			pending,
			completed
		});
	} catch (err) {
		console.error("❌ User dashboard stats error:", err);
		res.status(500).json({ message: "Failed to load user stats" });
	}
});

uDashRouter.get("/activity", async (req, res) => {
	try {
		const empId = req.query.emp_id;
		if (!empId) {
			return res.status(400).json({ message: "emp_id query parameter is required" });
		}
		const requests = await HardwareRequest.find({ emp_id: empId })
			.sort({ order_date: -1 })
			.limit(5)
			.lean();

		const activity = await Promise.all(
			requests.map(async (reqDoc) => {
				const hardware = await Hardware.findOne({ asset_id: reqDoc.asset_id }).lean();
				return {
					request_id: reqDoc.request_id || reqDoc._id,
					asset_id: reqDoc.asset_id,
					asset_name: hardware ? hardware.name : "Unknown",
					quantity: reqDoc.quantity || 1,
					status: normalizeStatusDash(reqDoc.status),
					order_date: reqDoc.order_date || new Date()
				};
			})
		);
		res.json(activity);
	} catch (err) {
		console.error("❌ User dashboard activity error:", err);
		res.status(500).json({ message: "Failed to load recent activity" });
	}
});
app.use('/api/user/dashboard', uDashRouter);


// --- 6. TICKETS ROUTER ---
const ticketsRouter = express.Router();
function normalizeStatusTicket(status = "") {
    const value = String(status).toLowerCase();
    if (value === "rejected") return "Rejected";
    if (value === "completed" || value === "allocated") return "Allocated";
    return "Pending";
}

ticketsRouter.get("/", async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 5;
        const search = req.query.search || "";
        const dept = req.query.dept || "";
        const asset = req.query.asset || "";
        const skip = (page - 1) * limit;

        let filter = {};
        if (search) {
            const matchingUsers = await User.find({
                $or: [
                    { name: { $regex: search, $options: "i" } },
                    { dept: { $regex: search, $options: "i" } }
                ]
            });
            const matchingEmpIds = matchingUsers.map(u => u.emp_id);
            const matchingHardware = await Hardware.find({
                $or: [
                    { name: { $regex: search, $options: "i" } },
                    { asset_id: { $regex: search, $options: "i" } }
                ]
            });
            const matchingAssetIds = matchingHardware.map(h => h.asset_id);

            filter.$or = [
                { request_id: isNaN(search) ? undefined : parseInt(search) },
                { emp_id: { $in: matchingEmpIds } },
                { asset_id: { $in: matchingAssetIds } },
                { emp_id: { $regex: search, $options: "i" } },
                { asset_id: { $regex: search, $options: "i" } }
            ].filter(f => {
                const value = Object.values(f)[0];
                return value !== undefined && !(Array.isArray(value) && value.length === 0);
            });
        }

        if (dept) {
            const deptUsers = await User.find({ dept: { $regex: `^${dept}$`, $options: "i" } });
            const deptEmpIds = deptUsers.map(u => u.emp_id);
            if (filter.$or) {
                filter = { $and: [{ $or: filter.$or }, { emp_id: { $in: deptEmpIds } }] };
                delete filter.$or;
            } else {
                filter.emp_id = { $in: deptEmpIds };
            }
        }

        if (asset) {
            if (filter.$and) {
                filter.$and.push({ asset_id: asset });
            } else if (filter.$or) {
                filter = { $and: [{ $or: filter.$or }, { asset_id: asset }] };
                delete filter.$or;
            } else {
                filter.asset_id = asset;
            }
        }

        const total = await HardwareRequest.countDocuments(filter);
        const tickets = await HardwareRequest.find(filter)
            .sort({ order_date: -1 })
            .skip(skip)
            .limit(limit);

        const enrichedTickets = await Promise.all(
            tickets.map(async (ticket) => {
                const hardware = await Hardware.findOne({ asset_id: ticket.asset_id });
                const user = await User.findOne({ emp_id: ticket.emp_id });
                return {
                    ...ticket.toObject(),
                    asset_name: hardware ? hardware.name : "Unknown Asset",
                    emp_name: user ? user.name : "Unknown User",
                    emp_dept: user ? user.dept : "Unknown Dept"
                };
            })
        );

        res.json({
            tickets: enrichedTickets,
            total: total,
            page: page,
            limit: limit,
            pages: Math.ceil(total / limit)
        });
    } catch (err) {
        console.error("❌ Tickets API Error:", err);
        res.status(500).json({ message: err.message });
    }
});

ticketsRouter.put("/:id/status", async (req, res) => {
    try {
        const { status } = req.body;
        const ticket = await HardwareRequest.findByIdAndUpdate(
            req.params.id,
            { status },
            { new: true }
        );
        res.json(ticket);
    } catch (err) {
        console.error("Error updating status:", err);
        res.status(500).json({ message: err.message });
    }
});

ticketsRouter.put("/:id/priority", async (req, res) => {
    try {
        res.json({ message: "Priority update not applicable for hardware requests" });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

ticketsRouter.put("/:id/assignment", async (req, res) => {
    try {
        res.json({ message: "Assignment update not applicable for hardware requests" });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

ticketsRouter.get("/filter-options", async (req, res) => {
    try {
        const users = await User.find({}, { dept: 1 });
        const departments = [...new Set(users.map(u => u.dept))].filter(d => d).sort();
        const requests = await HardwareRequest.find({}, { status: 1 });
        const statuses = [...new Set(requests.map(r => r.status))].sort();
        const assets = await Hardware.find({}, { asset_id: 1, name: 1 }).sort({ name: 1 });

        res.json({
            departments,
            statuses,
            assets
        });
    } catch (err) {
        console.error("Error fetching filter options:", err);
        res.status(500).json({ message: err.message });
    }
});

ticketsRouter.get("/user/:emp_id", async (req, res) => {
    try {
        const empId = req.params.emp_id;
        if (!empId) {
            return res.status(400).json({ message: "emp_id is required" });
        }
        const user = await User.findOne({ emp_id: empId }).lean();
        const requests = await HardwareRequest.find({ emp_id: empId }).sort({ order_date: -1 }).lean();
        const enriched = await Promise.all(
            requests.map(async (r) => {
                const hardware = await Hardware.findOne({ asset_id: r.asset_id }).lean();
                return {
                    request_id: r.request_id || String(r._id),
                    asset_id: r.asset_id,
                    asset_name: hardware ? hardware.name : "Unknown Asset",
                    department: user ? user.dept : "General",
                    priority: "Normal",
                    order_date: r.order_date,
                    status: normalizeStatusTicket(r.status)
                };
            })
        );
        res.json(enriched);
    } catch (err) {
        console.error("❌ My Requests API Error:", err);
        res.status(500).json({ message: "Failed to load user requests" });
    }
});

ticketsRouter.put("/:requestId/user-status", async (req, res) => {
    try {
        const { status, emp_id } = req.body;
        const requestIdParam = req.params.requestId;
        if (!emp_id) {
            return res.status(400).json({ message: "emp_id is required" });
        }
        const numericId = parseInt(requestIdParam);
        const query = Number.isNaN(numericId)
            ? { _id: requestIdParam, emp_id }
            : { request_id: numericId, emp_id };

        const ticket = await HardwareRequest.findOne(query);
        if (!ticket) {
            return res.status(404).json({ message: "Request not found for this user" });
        }
        if (status === "Completed") {
            ticket.status = "allocated";
            await ticket.save();
            return res.json({ message: "Status updated", status: normalizeStatusTicket(ticket.status) });
        }
        return res.status(400).json({ message: "Pending status not applicable for this request type" });
    } catch (err) {
        console.error("❌ User status update error:", err);
        res.status(500).json({ message: "Failed to update status" });
    }
});

ticketsRouter.get("/stats", async (req, res) => {
    try {
        const statusStats = await HardwareRequest.aggregate([
            {
                $group: {
                    _id: { $toLower: "$status" },
                    count: { $sum: 1 }
                }
            }
        ]);
        const deptStats = await HardwareRequest.aggregate([
            {
                $lookup: {
                    from: "users",
                    localField: "emp_id",
                    foreignField: "emp_id",
                    as: "userDetails"
                }
            },
            { $unwind: "$userDetails" },
            {
                $group: {
                    _id: "$userDetails.dept",
                    count: { $sum: 1 }
                }
            },
            { $sort: { count: -1 } },
            { $limit: 5 }
        ]);
        res.json({
            statusDistribution: statusStats,
            departmentDistribution: deptStats
        });
    } catch (err) {
        console.error("❌ Stats API Error:", err);
        res.status(500).json({ message: err.message });
    }
});
app.use('/api/tickets', ticketsRouter);


// --- 7. ISSUES ROUTER ---
const issuesRouter = express.Router();
issuesRouter.get("/", async (req, res) => {
	try {
		const page = parseInt(req.query.page) || 1;
		const limit = parseInt(req.query.limit) || 5;
		const search = req.query.search || "";
		const dept = req.query.dept || "";
		const priority = req.query.priority || "";
		const skip = (page - 1) * limit;

		let filter = {};
		if (search) {
			const matchingUsers = await User.find({
				$or: [
					{ name: { $regex: search, $options: "i" } },
					{ dept: { $regex: search, $options: "i" } }
				]
			});
			const matchingEmpIds = matchingUsers.map(u => u.emp_id);
			const matchingHardware = await Hardware.find({
				$or: [
					{ name: { $regex: search, $options: "i" } },
					{ asset_id: { $regex: search, $options: "i" } }
				]
			});
			const matchingAssetIds = matchingHardware.map(h => h.asset_id);

			filter.$or = [
				{ emp_id: { $in: matchingEmpIds } },
				{ asset_id: { $in: matchingAssetIds } },
				{ emp_id: { $regex: search, $options: "i" } },
				{ asset_id: { $regex: search, $options: "i" } },
				{ issue: { $regex: search, $options: "i" } }
			].filter(f => {
				const value = Object.values(f)[0];
				return value !== undefined && !(Array.isArray(value) && value.length === 0);
			});
		}

		if (dept) {
			const deptUsers = await User.find({ dept: { $regex: `^${dept}$`, $options: "i" } });
			const deptEmpIds = deptUsers.map(u => u.emp_id);
			if (filter.$or) {
				filter = { $and: [{ $or: filter.$or }, { emp_id: { $in: deptEmpIds } }] };
				delete filter.$or;
			} else {
				filter.emp_id = { $in: deptEmpIds };
			}
		}

		if (priority) {
			if (filter.$and) {
				filter.$and.push({ priority: priority });
			} else if (filter.$or) {
				filter = { $and: [{ $or: filter.$or }, { priority: priority }] };
				delete filter.$or;
			} else {
				filter.priority = priority;
			}
		}

		const issues = await IssueRequest.find(filter)
			.sort({ created_at: -1 })
			.skip(skip)
			.limit(limit);

		const enrichedIssues = await Promise.all(
			issues.map(async (issue) => {
				const user = await User.findOne({ emp_id: issue.emp_id });
				const hardware = await Hardware.findOne({ asset_id: issue.asset_id });
				return {
					_id: issue._id,
					emp_id: issue.emp_id,
					emp_name: user ? user.name : "Unknown",
					emp_dept: user ? user.dept : "Unknown",
					asset_id: issue.asset_id,
					asset_name: hardware ? hardware.name : "Unknown",
					category: issue.category,
					issue: issue.issue,
					priority: issue.priority,
					technician_status: issue.technician_status,
					description: issue.description,
					created_at: issue.created_at,
					aianalysis: issue.aianalysis || null
				};
			})
		);

		const total = await IssueRequest.countDocuments(filter);
		res.json({
			issues: enrichedIssues,
			total: total,
			page: page,
			limit: limit
		});
	} catch (err) {
		console.error("❌ Error fetching issues:", err);
		res.status(500).json({ message: err.message });
	}
});

issuesRouter.get("/filter-options", async (req, res) => {
	try {
		const depts = await User.distinct("dept");
		const priorities = await IssueRequest.distinct("priority");
		res.json({
			departments: depts || [],
			priorities: priorities || []
		});
	} catch (err) {
		console.error("❌ Error fetching filter options:", err);
		res.status(500).json({ message: err.message });
	}
});

issuesRouter.put("/:id/priority", async (req, res) => {
	try {
		const { priority } = req.body;
		const issue = await IssueRequest.findByIdAndUpdate(
			req.params.id,
			{ priority },
			{ new: true }
		);
		res.json(issue);
	} catch (err) {
		console.error("Error updating priority:", err);
		res.status(500).json({ message: err.message });
	}
});

issuesRouter.put("/:id/technician-status", async (req, res) => {
	try {
		const { technician_status } = req.body;
		const issue = await IssueRequest.findByIdAndUpdate(
			req.params.id,
			{ technician_status },
			{ new: true }
		);
		res.json(issue);
	} catch (err) {
		console.error("Error updating technician status:", err);
		res.status(500).json({ message: err.message });
	}
});

issuesRouter.get("/stats", async (req, res) => {
	try {
		const categoryStats = await IssueRequest.aggregate([
			{
				$group: {
					_id: "$category",
					count: { $sum: 1 }
				}
			},
			{ $sort: { count: -1 } },
			{ $limit: 5 }
		]);
		const priorityStats = await IssueRequest.aggregate([
			{
				$group: {
					_id: { $toLower: "$priority" },
					count: { $sum: 1 }
				}
			}
		]);
		res.json({
			categoryStats,
			priorityStats
		});
	} catch (err) {
		console.error("❌ Issue Stats API Error:", err);
		res.status(500).json({ message: err.message });
	}
});
app.use('/api/issues', issuesRouter);


// --- 8. AI ANALYSIS ROUTER ---
const aiAnalysisRouter = express.Router();
aiAnalysisRouter.post("/:id", async (req, res) => {
    try {
        const issue = await IssueRequest.findById(req.params.id);
        if (!issue) {
            return res.status(404).json({ message: "Issue not found" });
        }
        if (
            !issue.technician_status ||
            issue.technician_status.toLowerCase() !== "unassigned"
        ) {
            return res.status(403).json({
                message: "AI analysis allowed only when technician is unassigned"
            });
        }

        let aiPriority = "Low";
        let aiRecommendation = "Monitor";
        let aiReason = "No critical indicators detected.";

        const category = (issue.category || "").toLowerCase();
        const combinedText = (
            (issue.issue || "") +
            " " +
            (issue.issue_description || "") +
            " " +
            (issue.priority || "")
        ).toLowerCase();

        if (/critical|urgent|crash|down|failure|not working/.test(combinedText)) {
            aiPriority = "High";
            aiRecommendation = "Immediate technician assignment recommended.";
            aiReason = "Critical keywords detected.";
        }
        else if (/slow|error|lag|disconnect/.test(combinedText)) {
            aiPriority = "Medium";
            aiRecommendation = "Technician inspection advised.";
            aiReason = "Performance-related issue detected.";
        }

        if (category.includes("network") || category.includes("server")) {
            if (aiPriority === "Low") aiPriority = "Medium";
            aiReason += " Related to critical infrastructure.";
        }

        issue.aianalysis = {
            priority: aiPriority,
            recommendation: aiRecommendation,
            reason: aiReason
        };

        await issue.save();
        res.json({
            message: "AI analysis completed",
            aianalysis: issue.aianalysis
        });
    } catch (err) {
        console.error("AI Analysis Error:", err);
        res.status(500).json({ message: "Internal server error" });
    }
});
app.use('/api/aianalysis', aiAnalysisRouter);


// --- 9. INVENTORY ROUTER ---
const inventoryRouter = express.Router();
inventoryRouter.get('/predict', async (req, res) => {
	try {
		const months = parseInt(req.query.months, 10) || 6;
		const hardwareItems = await Hardware.find();
		const now = new Date();
		const start = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
		const predictions = [];
		for (const hw of hardwareItems) {
			const reqs = await HardwareRequest.aggregate([
				{ $match: { asset_id: hw.asset_id, order_date: { $gte: start } } },
				{
					$group: {
						_id: { year: { $year: "$order_date" }, month: { $month: "$order_date" } },
						count: { $sum: "$quantity" }
					}
				},
				{ $sort: { '_id.year': 1, '_id.month': 1 } }
			]);
			const total = reqs.reduce((sum, r) => sum + r.count, 0);
			const avg = reqs.length ? total / reqs.length : 0;
			predictions.push({
				asset_id: hw.asset_id,
				name: hw.name,
				model: hw.model,
				predicted_next_month: Math.round(avg)
			});
		}
		res.json({ months, predictions });
	} catch (err) {
		res.status(500).json({ error: 'Prediction failed', details: err.message });
	}
});

inventoryRouter.get("/", async (req, res) => {
	try {
		const page = parseInt(req.query.page, 10) || 1;
		const limit = parseInt(req.query.limit, 10) || 5;
		const search = req.query.search || "";
		const itemFilter = req.query.item || "All";
		const supplierFilter = req.query.supplier || "All";

		const hwFilter = {};
		if (itemFilter && itemFilter !== "All") {
			hwFilter.name = itemFilter;
		}

		const hardwareItems = await Hardware.find(hwFilter).sort({ asset_id: 1 });
		const groupedItems = new Map();
		for (const item of hardwareItems) {
			const key = `${item.name}|||${item.model}`;
			if (!groupedItems.has(key)) {
				groupedItems.set(key, item);
			}
		}

		const enriched = await Promise.all(
			Array.from(groupedItems.values()).map(async (item) => {
				const purchasesAgg = await Purchase.aggregate([
					{ $match: { asset_name: item.name, model_name: item.model } },
					{ $group: { _id: null, totalQty: { $sum: "$quantity" } } }
				]);
				const totalPurchased = purchasesAgg.length ? purchasesAgg[0].totalQty : 0;

				const allocatedCount = await Allocation.countDocuments({
					status: "allocated",
					asset_id: { $in: (await Hardware.find({ name: item.name, model: item.model }, { asset_id: 1 }).lean()).map(h => h.asset_id) }
				});

				const stock = totalPurchased - allocatedCount;
				const lastPurchase = await Purchase.findOne({ asset_name: item.name, model_name: item.model })
					.sort({ arrival_date: -1 })
					.lean();
				const vendor = lastPurchase
					? await Vendor.findOne({ seller_id: lastPurchase.seller_id }).lean()
					: null;

				return {
					_id: item._id,
					name: item.name,
					model: item.model,
					stock,
					seller: vendor ? vendor.seller_name : "N/A",
					vendor_id: vendor ? vendor.seller_id : null
				};
			})
		);

		let filtered = enriched;
		if (supplierFilter !== "All") {
			filtered = filtered.filter((item) => item.seller === supplierFilter);
		}
		if (search) {
			const searchLower = search.toLowerCase();
			filtered = filtered.filter((item) =>
				item.name.toLowerCase().includes(searchLower) ||
				item.model.toLowerCase().includes(searchLower) ||
				item.seller.toLowerCase().includes(searchLower)
			);
		}

		const total = filtered.length;
		const pages = Math.ceil(total / limit) || 1;
		const startIdx = (page - 1) * limit;
		const paged = filtered.slice(startIdx, startIdx + limit);

		res.json({
			items: paged,
			total,
			page,
			limit,
			pages
		});
	} catch (err) {
		console.error("❌ Inventory API Error:", err);
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.get("/filter-options", async (req, res) => {
	try {
		const hardwareItems = await Hardware.find({}, { name: 1 }).lean();
		const items = [...new Set(hardwareItems.map((i) => i.name))].sort();
		const vendors = await Vendor.find({}, { seller_name: 1 }).lean();
		const suppliers = [...new Set(vendors.map((v) => v.seller_name))].sort();
		res.json({ items, suppliers });
	} catch (err) {
		console.error("Error fetching filter options:", err);
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.get("/form-options", async (req, res) => {
	try {
		const hardwareItems = await Hardware.find({}, { name: 1, model: 1 }).lean();
		const itemsMap = new Map();
		hardwareItems.forEach(item => {
			if (!itemsMap.has(item.name)) {
				itemsMap.set(item.name, []);
			}
			if (!itemsMap.get(item.name).includes(item.model)) {
				itemsMap.get(item.name).push(item.model);
			}
		});
		const items = Array.from(itemsMap.keys()).sort();
		const models = [...new Set(hardwareItems.map(i => i.model))].sort();
		const vendors = await Vendor.find({}).lean();
		const vendorsByName = vendors.reduce((acc, v) => {
			acc[v.seller_name] = {
				seller_id: v.seller_id,
				phone: v.phone,
				gst_number: v["GST Number"] || v.gst_number
			};
			return acc;
		}, {});
		const supplierNames = vendors.map(v => v.seller_name).sort();
		const sellerIds = vendors.map(v => v.seller_id).sort();

		res.json({
			items,
			models,
			supplierNames,
			sellerIds,
			vendorsByName,
			itemModelsMap: Object.fromEntries(itemsMap)
		});
	} catch (err) {
		console.error("Error fetching form options:", err);
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.get("/export", async (req, res) => {
	try {
		const itemFilter = req.query.item || "All";
		const supplierFilter = req.query.supplier || "All";
		const search = req.query.search || "";
		const format = req.query.format || "csv";

		const hwFilter = {};
		if (itemFilter && itemFilter !== "All") {
			hwFilter.name = itemFilter;
		}

		const hardwareItems = await Hardware.find(hwFilter).sort({ asset_id: 1 });
		const groupedItems = new Map();
		for (const item of hardwareItems) {
			const key = `${item.name}|||${item.model}`;
			if (!groupedItems.has(key)) {
				groupedItems.set(key, item);
			}
		}

		const enriched = await Promise.all(
			Array.from(groupedItems.values()).map(async (item) => {
				const purchasesAgg = await Purchase.aggregate([
					{ $match: { asset_name: item.name, model_name: item.model } },
					{ $group: { _id: null, totalQty: { $sum: "$quantity" } } }
				]);
				const stock = purchasesAgg.length ? purchasesAgg[0].totalQty : 0;
				const lastPurchase = await Purchase.findOne({ asset_name: item.name, model_name: item.model })
					.sort({ arrival_date: -1 })
					.lean();
				const vendor = lastPurchase
					? await Vendor.findOne({ seller_id: lastPurchase.seller_id }).lean()
					: null;

				return {
					_id: item._id,
					name: item.name,
					model: item.model,
					stock,
					seller: vendor ? vendor.seller_name : "N/A",
					vendor_id: vendor ? vendor.seller_id : null,
					status: getStatusLabel(stock)
				};
			})
		);

		let filtered = enriched;
		if (supplierFilter !== "All") {
			filtered = filtered.filter((item) => item.seller === supplierFilter);
		}
		if (search) {
			const searchLower = search.toLowerCase();
			filtered = filtered.filter((item) =>
				item.name.toLowerCase().includes(searchLower) ||
				item.model.toLowerCase().includes(searchLower) ||
				item.seller.toLowerCase().includes(searchLower)
			);
		}

		if (format === "csv") {
			const headers = ["Item Name", "Model", "Stock Level", "Supplier"];
			const rows = filtered.map(item => [
				`"${item.name}"`,
				`"${item.model}"`,
				item.stock,
				`"${item.seller}"`
			]);
			const csv = [headers.join(","), ...rows.map(row => row.join(","))].join("\n");
			res.setHeader("Content-Type", "text/csv");
			res.setHeader("Content-Disposition", "attachment; filename=inventory_export.csv");
			res.send(csv);
		}
		else if (format === "excel") {
			const headers = ["Item Name", "Model", "Stock Level", "Supplier"];
			const rows = filtered.map(item => [
				item.name,
				item.model,
				item.stock,
				item.seller
			]);
			let html = `<table><thead><tr>`;
			headers.forEach(h => html += `<th>${h}</th>`);
			html += `</tr></thead><tbody>`;
			rows.forEach(row => {
				html += `<tr>`;
				row.forEach(cell => html += `<td>${cell}</td>`);
				html += `</tr>`;
			});
			html += `</tbody></table>`;
			res.setHeader("Content-Type", "application/vnd.ms-excel");
			res.setHeader("Content-Disposition", "attachment; filename=inventory_export.xls");
			res.send(html);
		}
		else if (format === "pdf") {
			res.status(200).json({
				success: true,
				items: filtered.map(item => ({
					name: item.name,
					model: item.model,
					stock: item.stock,
					seller: item.seller
				})),
				filters: {
					item: itemFilter,
					supplier: supplierFilter,
					search: search
				}
			});
		}
	} catch (err) {
		console.error("❌ Export API Error:", err);
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.get("/all-hardware", async (req, res) => {
	try {
		const hardware = await Hardware.find().lean();
		res.json(hardware);
	} catch (err) {
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.get("/all-vendors", async (req, res) => {
	try {
		const vendors = await Vendor.find().lean();
		res.json(vendors);
	} catch (err) {
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.get("/:id", async (req, res) => {
	try {
		const item = await Hardware.findById(req.params.id);
		if (!item) return res.status(404).json({ message: "Item not found" });

		const purchasesAgg = await Purchase.aggregate([
			{ $match: { asset_name: item.name, model_name: item.model } },
			{ $group: { _id: null, totalQty: { $sum: "$quantity" } } }
		]);
		const stock = purchasesAgg.length ? purchasesAgg[0].totalQty : 0;

		const lastPurchase = await Purchase.findOne({ asset_name: item.name, model_name: item.model })
			.sort({ arrival_date: -1 })
			.lean();
		const vendor = lastPurchase
			? await Vendor.findOne({ seller_id: lastPurchase.seller_id }).lean()
			: null;

		res.json({
			...item.toObject(),
			stock,
			seller: vendor ? vendor.seller_name : "N/A",
			vendor_id: vendor ? vendor.seller_id : null
		});
	} catch (err) {
		console.error("Error fetching inventory item:", err);
		res.status(500).json({ message: err.message });
	}
});

inventoryRouter.post("/add", async (req, res) => {
	try {
		const {
			itemName,
			brand,
			model,
			supplier,
			phone,
			gst,
			seller_id,
			quantity,
			arrival_date
		} = req.body;

		if (!itemName || !model || !supplier || !quantity || !seller_id) {
			return res.status(400).json({
				message: "Missing required fields: itemName, model, supplier, quantity, seller_id"
			});
		}

		let asset_id;
		try {
			const lastHardware = await Hardware.findOne({})
				.select('asset_id')
				.sort({ _id: -1 })
				.lean();

			if (lastHardware && lastHardware.asset_id) {
				const match = lastHardware.asset_id.match(/AS(\d+)/);
				if (match) {
					const lastNumber = parseInt(match[1], 10);
					const nextNumber = lastNumber + 1;
					asset_id = `AS${String(nextNumber).padStart(3, '0')}`;
				} else {
					asset_id = "AS001";
				}
			} else {
				asset_id = "AS001";
			}
		} catch (error) {
			console.error("Error generating asset_id:", error);
			asset_id = `AS-${String(Date.now()).slice(-6)}`;
		}

		let purchase_id;
		try {
			const lastPurchase = await Purchase.findOne({})
				.select('purchase_id')
				.sort({ _id: -1 })
				.lean();

			if (lastPurchase && lastPurchase.purchase_id) {
				const match = lastPurchase.purchase_id.match(/P(\d+)/);
				if (match) {
					const lastNumber = parseInt(match[1], 10);
					const nextNumber = lastNumber + 1;
					purchase_id = `P${String(nextNumber).padStart(3, '0')}`;
				} else {
					purchase_id = "P001";
				}
			} else {
				purchase_id = "P001";
			}
		} catch (error) {
			console.error("Error generating purchase_id:", error);
			purchase_id = `P001-${String(Date.now()).slice(-6)}`;
		}

		let vendor = await Vendor.findOne({ seller_id });
		if (!vendor) {
			vendor = new Vendor({
				seller_id,
				seller_name: supplier,
				phone: phone || 0,
				gst_number: gst || "N/A"
			});
			await vendor.save();
		}

		const qty = parseInt(quantity);
		const hardwareEntries = [];
		const match = asset_id.match(/AS(\d+)/);
		if (!match) {
			return res.status(500).json({ message: "Invalid asset_id format" });
		}
		const baseNumber = parseInt(match[1], 10);

		for (let i = 0; i < qty; i++) {
			const currentAssetId = `AS${String(baseNumber + i).padStart(3, '0')}`;
			const hardware = new Hardware({
				asset_id: currentAssetId,
				name: itemName,
				model: model
			});
			await hardware.save();
			hardwareEntries.push(hardware);
		}

		const purchase = new Purchase({
			purchase_id,
			asset_name: itemName,
			model_name: model,
			quantity: qty,
			seller_id,
			arrival_date: arrival_date ? new Date(arrival_date) : new Date()
		});
		await purchase.save();

		res.status(201).json({
			message: `${qty} item(s) added successfully`,
			data: {
				totalItems: qty,
				hardwareEntries,
				purchase,
				vendor
			}
		});
	} catch (err) {
		console.error("❌ Error adding new item:", err);
		if (err.code === 11000) {
			const field = Object.keys(err.keyPattern)[0];
			return res.status(400).json({
				message: `Duplicate ${field}: This ${field} already exists in the database`
			});
		}
		res.status(500).json({
			message: err.message || "Failed to add item"
		});
	}
});
app.use('/api/inventory', inventoryRouter);


// --- 10. SETTINGS ROUTER ---
const settingsRouter = express.Router();
settingsRouter.post("/change-password", async (req, res) => {
	const { identifier, newPassword } = req.body;
	if (!identifier || !newPassword) {
		return res.status(400).json({ message: "Missing fields" });
	}
	let user = await User.findOne({ username: identifier })
		|| await User.findOne({ emp_id: identifier });

	if (!user) {
		return res.status(404).json({ message: "User not found" });
	}
	const isSamePassword = await bcrypt.compare(newPassword, user.password);
	if (isSamePassword) {
		return res.status(400).json({
			message: "New password cannot be the same as old password"
		});
	}
	if (user.role !== "Superadmin" && user.passwordChangedCount && user.passwordChangedCount >= 1) {
		return res.status(403).json({
			message: "Password can only be changed once. Please contact the super admin to reset it."
		});
	} else {
		user.password = newPassword;
		user.passwordChangedCount = (user.passwordChangedCount || 0) + 1;
		await user.save();
		res.json({ message: "Password Updated successfully" });
	}
});

settingsRouter.post("/user-change-password", async (req, res) => {
	const { identifier, newPassword } = req.body;
	if (!identifier || !newPassword) {
		return res.status(400).json({ message: "Missing fields" });
	}
	if (identifier.toLowerCase() === 'admin') {
		return res.status(403).json({ message: "Cannot reset password for admin user" });
	} else {
		let user = await User.findOne({ username: identifier })
			|| await User.findOne({ emp_id: identifier });

		if (!user) {
			return res.status(404).json({ message: "User not found" });
		}
		if (user.role && user.role.toLowerCase() === 'admin') {
			return res.status(403).json({ message: "Admins cannot reset other admins' passwords" });
		}
		const isSamePassword = await bcrypt.compare(newPassword, user.password);
		if (isSamePassword) {
			return res.status(400).json({
				message: "New password cannot be the same as old password"
			});
		} else {
			user.password = newPassword;
			user.passwordChangedCount = 0;
			await user.save();
			res.json({ message: " User Password Updated successfully" });
		}
	}
});

settingsRouter.post("/validate-user", async (req, res) => {
	const { identifier } = req.body;
	if (!identifier) {
		return res.status(400).json({ message: "Employee ID required" });
	}
	const user = await User.findOne({ emp_id: identifier });
	if (!user) {
		return res.status(404).json({ message: "Employee not found" });
	}
	if (user.role && user.role.toLowerCase() === "admin") {
		return res.status(403).json({ message: "Admin users cannot be modified" });
	}
	res.json({ message: "Employee ID valid" });
});
app.use('/api/settings', settingsRouter);


// --- 11. USER SETTINGS ROUTER ---
const userSettingsRouter = express.Router();
userSettingsRouter.post("/change-password", async (req, res) => {
    const { emp_id, currentPassword, newPassword } = req.body;
    if (!emp_id || !currentPassword || !newPassword) {
        return res.status(400).json({ message: "All fields required" });
    }
    const user = await User.findOne({ emp_id });
    if (!user) {
        return res.status(404).json({ message: "User not found" });
    }
    if (user.passwordChangedCount && user.passwordChangedCount >= 1) {
        return res.status(403).json({
            message: "Password can only be changed once. Please contact the super admin to reset it."
        });
    }
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
        return res.status(401).json({ message: "Current password incorrect" });
    }
    if (currentPassword === newPassword) {
        return res.status(400).json({
            message: "New password cannot be the same as old password"
        });
    }
    user.password = newPassword;
    user.passwordChangedCount = (user.passwordChangedCount || 0) + 1;
    await user.save();
    res.json({ success: true, message: "Password updated successfully" });
});
app.use('/api/user-settings', userSettingsRouter);


// --- 12. EXPORTS ROUTER ---
const exportsRouter = express.Router();
exportsRouter.get("/data", async (req, res) => {
	try {
		const { from, to } = req.query;
		let filter = {};
		if (from || to) {
			let start = from ? new Date(`${from}T00:00:00`) : new Date("1970-01-01T00:00:00");
			let end = to ? new Date(`${to}T23:59:59.999`) : new Date();
			if (isNaN(start.getTime()) || isNaN(end.getTime())) {
				return res.status(400).json({ success: false, message: "Invalid date range." });
			}
			filter.order_date = { $gte: start, $lte: end };
		}

		const requests = await HardwareRequest.find(filter).sort({ order_date: -1 });
		const exportData = await Promise.all(
			requests.map(async (req) => {
				const hardware = await Hardware.findOne({ asset_id: req.asset_id });
				const user = await User.findOne({ emp_id: req.emp_id });
				return {
					request_id: req.request_id || "N/A",
					emp_id: req.emp_id || "N/A",
					emp_name: user ? user.name : "N/A",
					emp_dept: user ? user.dept : "N/A",
					asset_id: req.asset_id || "N/A",
					asset_name: hardware ? hardware.name : "N/A",
					quantity: req.quantity || 1,
					status: req.status || "N/A",
					order_date: req.order_date ? new Date(req.order_date).toLocaleDateString() : "N/A"
				};
			})
		);
		res.status(200).json({
			success: true,
			message: "Export data retrieved successfully",
			count: exportData.length,
			data: exportData
		});
	} catch (err) {
		console.error("❌ Error fetching export data:", err);
		res.status(500).json({
			success: false,
			message: "Server error while fetching export data",
			error: err.message
		});
	}
});
app.use('/api/export', exportsRouter);


// --- 13. USER REQUEST ROUTER ---
const userRequestRouter = express.Router();
userRequestRouter.post("/assign/:request_id", async (req, res) => {
  try {
    const requestId = Number(req.params.request_id);
    const request = await HardwareRequest.findOne({ request_id: requestId });
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }
    if (!request.asset_id) {
      return res.status(400).json({ message: "Request has no asset_id to assign" });
    }
    const alreadyAllocated = await Allocation.findOne({
      asset_id: request.asset_id,
      status: "allocated"
    });
    if (alreadyAllocated) {
      return res.status(400).json({ message: "Asset already allocated" });
    }
    await Allocation.create({
      asset_id: request.asset_id,
      emp_id: request.emp_id,
      request_id: request.request_id,
      status: "allocated"
    });
    request.status = "allocated";
    await request.save();
    res.json({
      message: "Asset assigned successfully",
      asset_id: request.asset_id
    });
  } catch (err) {
    console.error("ASSIGN ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

userRequestRouter.get("/names", async (req, res) => {
  try {
    const names = await Hardware.distinct("name");
    res.json(names);
  } catch (err) {
    console.error("NAMES ERROR:", err);
    res.status(500).json([]);
  }
});

userRequestRouter.get("/models", async (req, res) => {
  try {
    const { name } = req.query;
    if (!name) return res.json([]);
    const models = await Hardware.distinct("model", { name });
    res.json(models);
  } catch (err) {
    console.error("MODELS ERROR:", err);
    res.status(500).json([]);
  }
});

userRequestRouter.get("/count", async (req, res) => {
  try {
    const { name, model } = req.query;
    if (!name || !model) return res.json({ available: 0 });
    const purchases = await Purchase.find({ asset_name: name, model_name: model });
    const totalQty = purchases.reduce((sum, p) => sum + (p.quantity || 0), 0);
    const hardware = await Hardware.find({ name, model }, { asset_id: 1 });
    const assetIds = hardware.map(h => h.asset_id);
    const allocatedCount = await Allocation.countDocuments({
      asset_id: { $in: assetIds },
      status: "allocated"
    });
    const available = Math.max(0, totalQty - allocatedCount);
    res.json({ available });
  } catch (err) {
    console.error("COUNT ERROR:", err);
    res.status(500).json({ available: 0 });
  }
});

userRequestRouter.post("/", async (req, res) => {
  try {
    const { emp_id, name, model, quantity } = req.body;
    if (!emp_id || !name || !model || !quantity) {
      return res.status(400).json({ message: "Missing fields" });
    }
    if (quantity !== 1) {
      return res.status(400).json({ message: "Only 1 asset can be allocated per request" });
    }
    const allAssets = await Hardware.find({ name, model });
    if (allAssets.length === 0) {
      return res.status(404).json({ message: "No such hardware exists" });
    }
    const assignedAssets = await Allocation.find(
      { status: "allocated" },
      { asset_id: 1, _id: 0 }
    );
    const assignedIds = assignedAssets.map(a => a.asset_id);
    const freeAsset = allAssets.find(asset => !assignedIds.includes(asset.asset_id));

    const lastRequest = await HardwareRequest.findOne().sort({ request_id: -1 });
    const nextRequestId = lastRequest ? lastRequest.request_id + 1 : 1;

    if (!freeAsset) {
      await HardwareRequest.create({
        request_id: nextRequestId,
        emp_id,
        asset_id: null,
        quantity,
        status: "rejected",
        order_date: new Date()
      });
      return res.status(400).json({ message: "No assets available. Request rejected." });
    }

    await HardwareRequest.create({
      request_id: nextRequestId,
      emp_id,
      asset_id: freeAsset.asset_id,
      quantity,
      status: "allocated",
      order_date: new Date()
    });

    await Allocation.create({
      asset_id: freeAsset.asset_id,
      emp_id,
      request_id: nextRequestId,
      status: "allocated"
    });

    res.status(201).json({
      message: "Asset allocated successfully",
      request_id: nextRequestId,
      asset_id: freeAsset.asset_id
    });
  } catch (err) {
    console.error("AUTO-ALLOCATION ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

userRequestRouter.get("/:emp_id", async (req, res) => {
  const user = await User.findOne({ emp_id: req.params.emp_id });
  res.json(user || {});
});

app.use('/api/hardware', userRequestRouter);
app.use('/api/requests', userRequestRouter);


// --- 14. USER MAIN ROUTER ---
const userMainRouter = express.Router();
userMainRouter.get("/allocations/employee/:emp_id", async (req, res) => {
    try {
        const { emp_id } = req.params;
        const assets = await Allocation.find(
            { emp_id, status: { $regex: /^allocated$/i } },
            { asset_id: 1, _id: 0 }
        );
        return res.json(assets);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to fetch allocations" });
    }
});

userMainRouter.get("/hardware/asset/:assetId", async (req, res) => {
    try {
        const { assetId } = req.params;
        const hardware = await Hardware.findOne({ asset_id: assetId });
        if (!hardware) {
            return res.status(404).json({ message: "Hardware not found" });
        }
        return res.json({
            name: hardware.name,
            model: hardware.model,
            asset_id: hardware.asset_id
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to fetch hardware details" });
    }
});

userMainRouter.get("/issues/categories", async (_req, res) => {
    try {
        const categories = await HardwareIssue.distinct("category");
        return res.json(categories);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to load categories" });
    }
});

userMainRouter.get("/issues/by-category/:category", async (req, res) => {
    try {
        const { category } = req.params;
        const issues = await HardwareIssue.find(
            { category },
            { issue: 1, priority: 1, _id: 0 }
        );
        return res.json(issues);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to load issues" });
    }
});

userMainRouter.post("/issuerequest", async (req, res) => {
    try {
        const { emp_id, asset_id, category, issue, description } = req.body;
        if (!emp_id || !asset_id || !category || !issue) {
            return res.status(400).json({
                message: "emp_id, asset_id, category and issue are required"
            });
        }
        const allocation = await Allocation.findOne({
            emp_id,
            asset_id,
            status: { $regex: /^allocated$/i }
        });
        if (!allocation) {
            return res.status(403).json({ message: "Asset not allocated to this employee" });
        }
        const issueDoc = await HardwareIssue.findOne({ category, issue });
        if (!issueDoc) {
            return res.status(400).json({ message: "Invalid issue selected" });
        }
        const request = await IssueRequest.create({
            emp_id,
            asset_id,
            category,
            issue,
            priority: issueDoc.priority,
            description: description || ""
        });
        return res.status(201).json({
            message: "Request submitted successfully",
            request_id: request._id
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to submit request" });
    }
});

userMainRouter.post("/login", async (req, res) => {
    try {
        const { username, password, role } = req.body;
        if (!username || !password) {
            return res.status(400).json({ message: "Username and password are required" });
        }
        const user = await User.findOne({ username, role });
        if (!user) {
            return res.status(401).json({ message: "Invalid username or role" });
        }
        if (user.password !== password) {
            return res.status(401).json({ message: "Incorrect password" });
        }
        return res.json({
            message: "Login successful",
            emp_id: user.emp_id,
            name: user.name,
            dept: user.dept,
            role: user.role
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Login failed" });
    }
});
app.use('/api', userMainRouter);


async function updateTechnicianStatus(technicianId) {
    if (!technicianId) return;

    // Count active issue requests for this technician
    const activeCount = await IssueRequest.countDocuments({
        technician_id: technicianId,
        status: { $regex: /^(pending|in progress|assigned)$/i }
    });

    let availability = "Free";
    if (activeCount > 0) {
        const suffix = activeCount === 1 ? "active work" : "active works";
        availability = `Busy (${activeCount} ${suffix})`;
    }

    // Update technician availability in the User model
    await User.findOneAndUpdate(
        { emp_id: technicianId },
        { availability }
    );
}

// --- 15. USER ISSUE ROUTER ---
const userIssueRouter = express.Router();
userIssueRouter.get("/next-id", async (req, res) => {
    try {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        const hours = String(now.getHours()).padStart(2, "0");
        const minutes = String(now.getMinutes()).padStart(2, "0");
        const seconds = String(now.getSeconds()).padStart(2, "0");
        const next_id = `SR-${year}${month}${day}-${hours}${minutes}${seconds}`;
        res.json({ next_id });
    } catch (err) {
        console.error("❌ Next Request ID API Error:", err);
        res.status(500).json({ message: "Failed to generate request ID" });
    }
});

userIssueRouter.get("/technician/:tech_id", async (req, res) => {
    try {
        const techId = req.params.tech_id;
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

userIssueRouter.get("/user/:emp_id", async (req, res) => {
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

userIssueRouter.get("/", async (req, res) => {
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

userIssueRouter.get("/:id", async (req, res) => {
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

userIssueRouter.post("/", async (req, res) => {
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

userIssueRouter.put("/:id/assign", async (req, res) => {
    try {
        const { technician_name, technician_id } = req.body;
        if (!technician_name) {
            return res.status(400).json({ message: "Technician name is required" });
        }
        const existing = await IssueRequest.findById(req.params.id);
        if (!existing) {
            return res.status(404).json({ message: "Request not found" });
        }
        
        const oldTechnicianId = existing.technician_id;

        existing.technician_name = technician_name;
        existing.technician_id = technician_id;
        existing.technician_status = "Assigned";
        existing.status = "In Progress";
        await existing.save();

        if (oldTechnicianId) {
            await updateTechnicianStatus(oldTechnicianId);
        }
        if (technician_id) {
            await updateTechnicianStatus(technician_id);
        }

        res.json({
            message: "Technician assigned successfully",
            request: existing
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Failed to assign technician" });
    }
});

userIssueRouter.put("/:id/complete", async (req, res) => {
    try {
        const { remarks } = req.body;
        const issue = await IssueRequest.findById(req.params.id);
        if (!issue) {
            return res.status(404).json({ message: "Request not found" });
        }
        issue.status = "Completed";
        issue.remarks = remarks || "";
        await issue.save();

        if (issue.technician_id) {
            await updateTechnicianStatus(issue.technician_id);
        }
        res.json({
            message: "Request marked as completed",
            request: issue
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Failed to complete request" });
    }
});

userIssueRouter.put("/:id", async (req, res) => {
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

        // Retrieve existing request before update to know the old technician
        const existing = await IssueRequest.findById(req.params.id);
        const oldTechnicianId = existing ? existing.technician_id : null;

        const updatedRequest = await IssueRequest.findByIdAndUpdate(req.params.id, updateData, { new: true });
        if (!updatedRequest) return res.status(404).json({ message: "Issue request not found" });

        // Update workload statuses
        if (oldTechnicianId) {
            await updateTechnicianStatus(oldTechnicianId);
        }
        if (updatedRequest.technician_id && updatedRequest.technician_id !== oldTechnicianId) {
            await updateTechnicianStatus(updatedRequest.technician_id);
        } else if (updatedRequest.technician_id) {
            await updateTechnicianStatus(updatedRequest.technician_id);
        }

        res.json({ message: "Issue request updated successfully", request: updatedRequest });
    } catch (err) {
        console.error("❌ Update Issue Request Error:", err);
        res.status(500).json({ message: "Failed to update issue request" });
    }
});

userIssueRouter.delete("/:id", async (req, res) => {
    try {
        const existing = await IssueRequest.findById(req.params.id);
        const technicianId = existing ? existing.technician_id : null;

        const deletedRequest = await IssueRequest.findByIdAndDelete(req.params.id);
        if (!deletedRequest) return res.status(404).json({ message: "Issue request not found" });

        if (technicianId) {
            await updateTechnicianStatus(technicianId);
        }

        res.json({ message: "Issue request deleted successfully", request_id: deletedRequest._id });
    } catch (err) {
        console.error("❌ Delete Issue Request Error:", err);
        res.status(500).json({ message: "Failed to delete issue request" });
    }
});
app.use('/api/issue-requests', userIssueRouter);


// =========================================================================
//                        404 & GLOBAL ERROR HANDLERS
// =========================================================================

// 404 - Not Found Handler (must come after all routes)
app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.url}` });
});

// Global Error Handler (must have 4 args for Express to treat as error middleware)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('❌ Unhandled Server Error:', err.stack || err.message || err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error'
  });
});


// =========================================================================
//                             DATABASE CONNECTION
// =========================================================================

// Connect normally to localhost MongoDB on port 27017
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hardware_db';
console.log(`🔗 Connecting to MongoDB normally on: ${MONGO_URI}`);

mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected successfully'))
  .catch(err => console.error('❌ Database Connection Error:', err));


// =========================================================================
//                               SERVER SETUP
// =========================================================================

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log('----------------------------------------------');
  console.log(`🚀 Consolidated Server is running on port: ${PORT}`);

  if (process.env.NODE_ENV !== 'production') {
    console.log(`Admin      → http://localhost:${PORT}/html/AdminLogin.html`);
    console.log(`User       → http://localhost:${PORT}/html/UserLogin.html`);
    console.log(`Super      → http://localhost:${PORT}/html/SuperAdminLogin.html`);
    console.log(`Technician → http://localhost:${PORT}/html/technician_login.html`);
  } else {
    console.log('🌐 App is live on Render');
  }

  console.log('----------------------------------------------');
});
