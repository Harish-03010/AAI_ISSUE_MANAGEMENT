const mongoose = require("mongoose");
const MONGO_URI = "mongodb://127.0.0.1:27017/hardware_db";

async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;
    const rawDoc = await db.collection("issuerequests").findOne({ _id: new mongoose.Types.ObjectId("69611a3df3d8ce5e470893fd") });
    console.log("RAW DOC:", JSON.stringify(rawDoc, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
  }
}
run();
