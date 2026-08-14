/**
 * =====================================================
 *  AAI Hardware Resources — Bulk User Import Script
 * =====================================================
 *
 * USAGE:
 *   1. Place this file inside your  backend/  folder
 *   2. Create your CSV file (see users_template.csv)
 *   3. Run:  node bulkImport.js
 *
 * CSV FORMAT (required columns):
 *   emp_id, name, username, dept, role
 *
 * Roles allowed: Employee | Technician | Admin | Superadmin
 *
 * Passwords are auto-generated as:  <username>@AAI123
 * e.g. username "priya.rajan" → password "priya.rajan@AAI123"
 *
 * A CSV report (import_results.csv) is saved after the run
 * showing every user's generated password — keep it safe!
 */

require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt   = require("bcrypt");
const fs       = require("fs");
const path     = require("path");
const readline = require("readline");

// ── CONFIG ──────────────────────────────────────────────────────────────────

const CSV_FILE       = path.join(__dirname, "users_import.csv"); // your input CSV
const RESULTS_FILE   = path.join(__dirname, "import_results.csv"); // output report
const BCRYPT_ROUNDS  = 12;

// Password rule: change this function to use any pattern you like
function generatePassword(username) {
  return `${username}@AAI123`;
}

// ── MONGOOSE MODEL (mirrors your users.js exactly) ──────────────────────────
// We define it inline so this script is self-contained.
// The pre-save hook in your model will hash the password automatically.

const UserSchema = new mongoose.Schema(
  {
    dept:     String,
    emp_id:   { type: String, unique: true },
    name:     String,
    username: { type: String, unique: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ["Employee", "Admin", "Superadmin", "Technician"],
      default: "Employee",
    },
  },
  { timestamps: false, collection: "users", versionKey: false }
);

// Replicate the pre-save hook from your model
UserSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
  this.password = await bcrypt.hash(this.password, salt);
});

const User = mongoose.model("users", UserSchema);

// ── CSV PARSER ───────────────────────────────────────────────────────────────

async function parseCSV(filePath) {
  const rows = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });

  let headers = null;

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue; // skip blank lines

    const cols = trimmed.split(",").map((c) => c.trim());

    if (!headers) {
      headers = cols.map((h) => h.toLowerCase());
      continue;
    }

    const row = {};
    headers.forEach((h, i) => (row[h] = cols[i] || ""));
    rows.push(row);
  }

  return rows;
}

// ── MAIN ─────────────────────────────────────────────────────────────────────

async function main() {
  // 1. Check CSV exists
  if (!fs.existsSync(CSV_FILE)) {
    console.error(`\n❌  CSV file not found: ${CSV_FILE}`);
    console.error(`   Rename your CSV to "users_import.csv" and place it next to this script.\n`);
    process.exit(1);
  }

  // 2. Connect to MongoDB
  const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || "mongodb://localhost:27017/aai";
  console.log(`\n🔗  Connecting to MongoDB...`);
  await mongoose.connect(MONGO_URI);
  console.log(`✅  Connected.\n`);

  // 3. Parse CSV
  const rows = await parseCSV(CSV_FILE);
  console.log(`📄  Found ${rows.length} rows in CSV.\n`);

  const results   = [];
  let imported    = 0;
  let skipped     = 0;
  let failed      = 0;

  // 4. Import each row
  for (const row of rows) {
    const { emp_id, name, username, dept, role } = row;

    // Basic validation
    if (!emp_id || !name || !username) {
      console.warn(`⚠️   Skipping row (missing emp_id/name/username): ${JSON.stringify(row)}`);
      results.push({ emp_id, name, username, dept, role, plainPassword: "", status: "SKIPPED - missing fields" });
      skipped++;
      continue;
    }

    // Normalize role (capitalize first letter)
    const normalizedRole =
      role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();

    const allowedRoles = ["Employee", "Admin", "Superadmin", "Technician"];
    if (!allowedRoles.includes(normalizedRole)) {
      console.warn(`⚠️   Skipping ${username} — invalid role "${role}"`);
      results.push({ emp_id, name, username, dept, role, plainPassword: "", status: `SKIPPED - invalid role: ${role}` });
      skipped++;
      continue;
    }

    const plainPassword = generatePassword(username);

    try {
      const user = new User({
        emp_id,
        name,
        username,
        dept,
        role: normalizedRole,
        password: plainPassword, // the pre-save hook will hash it
      });

      await user.save();

      console.log(`✅  [${normalizedRole}] ${name} (${username}) — imported`);
      results.push({ emp_id, name, username, dept, role: normalizedRole, plainPassword, status: "SUCCESS" });
      imported++;

    } catch (err) {
      if (err.code === 11000) {
        // Duplicate key (emp_id or username already exists)
        const dupField = Object.keys(err.keyPattern || {})[0] || "field";
        console.warn(`⚠️   Skipping ${username} — duplicate ${dupField}`);
        results.push({ emp_id, name, username, dept, role: normalizedRole, plainPassword, status: `SKIPPED - duplicate ${dupField}` });
        skipped++;
      } else {
        console.error(`❌  Failed to import ${username}: ${err.message}`);
        results.push({ emp_id, name, username, dept, role: normalizedRole, plainPassword, status: `FAILED - ${err.message}` });
        failed++;
      }
    }
  }

  // 5. Write results CSV
  const csvHeader  = "emp_id,name,username,dept,role,plainPassword,status";
  const csvBody    = results.map((r) =>
    [r.emp_id, r.name, r.username, r.dept, r.role, r.plainPassword, `"${r.status}"`].join(",")
  );
  fs.writeFileSync(RESULTS_FILE, [csvHeader, ...csvBody].join("\n"), "utf8");

  // 6. Summary
  console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  IMPORT COMPLETE
  ✅  Imported : ${imported}
  ⚠️   Skipped  : ${skipped}
  ❌  Failed   : ${failed}
  Total       : ${rows.length}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  📁  Results saved to: import_results.csv
      (contains plain-text passwords — keep this file safe!)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
