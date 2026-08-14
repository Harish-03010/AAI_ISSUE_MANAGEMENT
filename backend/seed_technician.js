// seed_technician.js
// Run: node seed_technician.js
// Creates a default Technician account if it does not already exist.

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./model/users');

async function seedTechnician() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log('✅ MongoDB Connected');

        const existing = await User.findOne({ username: 'tech01' });
        if (existing) {
            console.log(`ℹ️  Technician already exists → username: tech01 | role: ${existing.role}`);
            await mongoose.disconnect();
            return;
        }

        const tech = new User({
            name: 'R. Suresh',
            emp_id: 'TECH001',
            dept: 'IT Support',
            username: 'tech01',
            password: 'tech@1234',
            role: 'Technician'
        });

        await tech.save();
        console.log('');
        console.log('✅ Technician account created successfully!');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('  Name     : R. Suresh');
        console.log('  Emp ID   : TECH001');
        console.log('  Username : tech01');
        console.log('  Password : tech@1234');
        console.log('  Role     : Technician');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('');
    } catch (err) {
        console.error('❌ Seed Error:', err.message);
    } finally {
        await mongoose.disconnect();
        console.log('MongoDB Disconnected');
    }
}

seedTechnician();
