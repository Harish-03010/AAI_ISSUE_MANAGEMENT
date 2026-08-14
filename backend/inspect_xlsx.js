const XLSX = require("xlsx");
const path = require("path");

function run() {
  try {
    const filePath = path.join(__dirname, "../USERS.xlsx");
    const workbook = XLSX.readFile(filePath);
    console.log("SheetNames:", workbook.SheetNames);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet);
    console.log("Number of rows:", rows.length);
    console.log("First 3 rows:", JSON.stringify(rows.slice(0, 3), null, 2));
  } catch (err) {
    console.error(err);
  }
}
run();
