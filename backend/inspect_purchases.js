const mongoose = require("mongoose");
const MONGO_URI = "mongodb://127.0.0.1:27017/hardware_db";

async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;
    const purchases = await db.collection("purchases").find({}).toArray();
    console.log("ALL PURCHASES:");
    purchases.forEach(p => {
      console.log(`Purchase ID: ${p.purchase_id} | Asset: ${p.asset_name} | Model: ${p.model_name} | Qty: ${p.quantity} | Seller ID: ${p.seller_id}`);
    });
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
  }
}
run();
