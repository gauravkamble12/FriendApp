require('dotenv').config();
const connectDB = require('./config/db');
const { seedDemoData } = require('./utils/seedData');

async function seed() {
  await connectDB();
  console.log('Seeding demo data...');
  await seedDemoData({ clearExisting: true });

  console.log('\nSeed complete!');
  console.log('Demo accounts (all use password: password123):');
  console.log('  - aarav@friendapp.dev  (@aarav)');
  console.log('  - maya@friendapp.dev   (@maya)');
  console.log('  - liam@friendapp.dev   (@liam)');
  console.log('  - sophia@friendapp.dev (@sophia)');

  await connectDB.disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
