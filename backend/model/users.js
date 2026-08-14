//users.js
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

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
      enum: ['Free', 'Busy'],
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

// ✅ FIXED pre-save hook
UserSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

// Utility to generate next technician ID (TECH001, TECH002, ...)
UserSchema.statics.generateTechId = async function () {
  // Find the highest existing TECH numeric suffix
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

// ✅ compare method
UserSchema.methods.comparePassword = function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("users", UserSchema);
