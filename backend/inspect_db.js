const mongoose = require("mongoose");
const MONGO_URI = "mongodb://127.0.0.1:27017/hardware_db";

async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("Connected to MongoDB.");

    const db = mongoose.connection.db;

    // Fetch all purchases
    const purchasesCol = db.collection("purchases");
    const purchases = await purchasesCol.find({}).toArray();
    console.log(`Found ${purchases.length} purchases:`);
    console.log(JSON.stringify(purchases.slice(0, 10), null, 2));

    // Get unique seller_ids from purchases
    const purchaseSellers = [...new Set(purchases.map(p => p.seller_id))];
    console.log("Unique seller IDs in purchases:", purchaseSellers);

    // Fetch all vendors
    const vendorsCol = db.collection("vendors");
    const vendors = await vendorsCol.find({}).toArray();
    console.log("Existing vendors:", vendors.map(v => ({ id: v.seller_id, name: v.seller_name, gst: v["GST Number"] || v.gst_number })));

    // Check missing vendors
    const vendorIds = new Set(vendors.map(v => v.seller_id));
    const missing = purchaseSellers.filter(id => id && !vendorIds.has(id));
    console.log("Missing vendors in vendors collection:", missing);

  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
  }
}
run();
