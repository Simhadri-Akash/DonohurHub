// server/scripts/migrate-escrow.js
require('dotenv').config();
const path = require('path');
const mongoose = require('mongoose');

const appRoot = path.join(__dirname, '..'); // server/
let Donation, Campaign;

async function tryConnectUsingProject() {
  // Try to require common DB modules the project may have
  const candidates = [
    './config/database',
    './config/db',
    './config/database.js',
    './config/db.js',
  ];

  for (const c of candidates) {
    try {
      const mod = require(path.join(appRoot, c));
      // If module is a function, call it
      if (typeof mod === 'function') {
        console.log(`Using DB connect function from ${c}`);
        await mod();
        return true;
      }
      // If module exports an object with connectDB
      if (mod && typeof mod.connectDB === 'function') {
        console.log(`Using connectDB from ${c}`);
        await mod.connectDB();
        return true;
      }
      // If module exports config containing MONGO_URI, try to connect
      if (mod && mod.MONGO_URI) {
        console.log(`Found MONGO_URI in ${c}, connecting using mongoose.connect`);
        await mongoose.connect(mod.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
        return true;
      }
    } catch (err) {
      // ignore – try next candidate
    }
  }

  return false;
}

async function connect() {
  // Try project helper first
  const ok = await tryConnectUsingProject();
  if (ok) return;

  // Fallback: use process.env.MONGO_URI
  const uri = process.env.MONGO_URI || process.env.MONGO_URL || process.env.DATABASE_URL || process.env.MONGO_CONN;
  if (!uri) {
    throw new Error('No DB connection available. Set MONGO_URI in .env or export a connectDB function in server/config/database.js');
  }

  console.log('Connecting using MONGO_URI from environment');
  await mongoose.connect(uri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });
}

async function loadModels() {
  // require models AFTER connection (safe), but mongoose allows requiring anytime.
  // Use your project's model paths:
  Donation = require(path.join(appRoot, 'models', 'Donation'));
  Campaign = require(path.join(appRoot, 'models', 'Campaign'));
}

async function runMigration() {
  console.log('Starting escrow migration...');

  // 1) Ensure connection
  await connect();
  console.log('✅ Connected to DB');

  // 2) Load models
  await loadModels();

  // 3) Make sure there is an 'escrowBalance' field on Campaign documents (if not, set default)
  // We'll update per campaign using aggregation of completed donations' netAmount.

  // Compute netAmount for donations where netAmount is missing or zero:
  // (optional) we will update donations to set netAmount explicitly if missing
  const updateDonationsCursor = Donation.find({ status: 'completed' }).cursor();

  console.log('Computing netAmount per donation (may update donation records if netAmount missing)...');

  let updatedDonations = 0;
  for await (const d of updateDonationsCursor) {
    const gatewayFee = d.gatewayFee || d.paymentGatewayFee || 0;
    const platformFee = d.platformFee || d.serviceFee || d.platform_fee || 0;
    const netAmount = (typeof d.netAmount === 'number' && d.netAmount > 0) ? d.netAmount : ( (d.amount || 0) - (gatewayFee || 0) - (platformFee || 0) );

    // If donation doc doesn't have netAmount or it's different, update it
    if (d.netAmount !== netAmount) {
      d.netAmount = netAmount;
      await d.save();
      updatedDonations++;
    }
  }
  console.log(`Updated netAmount on ${updatedDonations} donation(s)`);

  // 4) Aggregate netAmount per campaign
  const aggs = await Donation.aggregate([
    { $match: { status: 'completed' } },
    {
      $group: {
        _id: '$campaignId',
        totalNet: { $sum: { $ifNull: ['$netAmount', '$amount'] } },
        totalGross: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    }
  ]);

  console.log(`Found ${aggs.length} campaign(s) with completed donations.`);

  // 5) Update campaigns
  let updatedCampaigns = 0;
  for (const row of aggs) {
    const campaignId = row._id;
    const totalNet = row.totalNet || 0;

    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      console.warn(`Campaign ${campaignId} not found, skipping.`);
      continue;
    }

    // Ensure field exists; use numeric default 0
    campaign.escrowBalance = Number(totalNet);
    // optionally keep a ledger field; don't overwrite existing currentAmount
    await campaign.save();
    updatedCampaigns++;
    console.log(`→ Campaign ${campaignId}: escrowBalance set to ${totalNet} (gross ${row.totalGross}, donations ${row.count})`);
  }

  console.log(`Migration complete. Updated ${updatedCampaigns} campaigns.`);
}

runMigration()
  .then(() => {
    console.log('Done.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
