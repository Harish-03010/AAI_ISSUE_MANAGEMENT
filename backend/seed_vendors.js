const mongoose = require("mongoose");
const Vendor = require("./model/vendors");

const MONGO_URI = "mongodb://127.0.0.1:27017/hardware_db";

const initialVendors = [
  { seller_id: "S001", seller_name: "Dell India", phone: 9876543210, gst_number: "27ABCDE1234F1Z5" },
  { seller_id: "S002", seller_name: "HP India", phone: 9876543211, gst_number: "27BCDEF2345G2Z6" },
  { seller_id: "S003", seller_name: "Lenovo India", phone: 9876543212, gst_number: "27CDEFG3456H3Z7" },
  { seller_id: "S004", seller_name: "Acer India", phone: 9876543213, gst_number: "27DEFGH4567I4Z8" },
  { seller_id: "S005", seller_name: "Logitech India", phone: 9876543214, gst_number: "27EFGHI5678J5Z9" },
  { seller_id: "S006", seller_name: "Canon India", phone: 9876543215, gst_number: "27FGHIJ6789K6Z0" },
  { seller_id: "S007", seller_name: "Microtek India", phone: 9876543216, gst_number: "27GHIJK7890L7Z1" },
  { seller_id: "S008", seller_name: "Epson India", phone: 9876543217, gst_number: "27HIJKL8901M8Z2" }
];

async function seed() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("Connected to MongoDB.");

    for (const vData of initialVendors) {
      let v = await Vendor.findOne({ seller_id: vData.seller_id });
      if (!v) {
        v = new Vendor(vData);
        // We bypass strict validation on extra fields or let mongoose handle it
        await v.save();
        console.log(`Added vendor: ${vData.seller_name}`);
      } else {
        v.gst_number = vData.gst_number;
        v.seller_name = vData.seller_name;
        v.phone = vData.phone;
        await v.save();
        console.log(`Updated vendor: ${vData.seller_name}`);
      }
    }
    console.log("Seeding vendors complete.");
  } catch (err) {
    console.error(err);
  } finally {
    await mongoose.disconnect();
  }
}
seed();
