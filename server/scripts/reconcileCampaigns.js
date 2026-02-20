// server/scripts/reconcileCampaigns.js
// Server-integrated reconciler (recommended).
// Usage:
//   node server/scripts/reconcileCampaigns.js                  -> dry-run for all campaigns
//   node server/scripts/reconcileCampaigns.js --campaign <id>  -> dry-run single campaign
//   node server/scripts/reconcileCampaigns.js --apply --campaign <id>
//   node server/scripts/reconcileCampaigns.js --apply --force-escrow --campaign <id>

require('dotenv').config();
const minimist = require('minimist');

const argv = minimist(process.argv.slice(2), {
  boolean: ['apply', 'force-escrow', 'help'],
  string: ['campaign'],
  alias: { c: 'campaign', a: 'apply', f: 'force-escrow', h: 'help' },
  default: { apply: false, 'force-escrow': false },
});

if (argv.help) {
  console.log(`
  Usage:
    node server/scripts/reconcileCampaigns.js
    node server/scripts/reconcileCampaigns.js --campaign 693a... --apply
    node server/scripts/reconcileCampaigns.js --campaign 693a... --apply --force-escrow

  Notes:
    - Dry-run by default (no writes).
    - Use --apply to persist changes.
    - Use --force-escrow to overwrite escrowBalance with computed net (use with caution).
  `);
  process.exit(0);
}

const mongoose = require('mongoose');

(async () => {
  try {
    // Import your connectDB util from server config
    const { connectDB } = require('../config/database'); // path: server/config/database.js
    await connectDB();
    console.log('✅ Connected to DB via connectDB()');

    // Load models from server/models
    const Campaign = require('../models/Campaign');
    const Donation = require('../models/Donation');

    // Build campaign filter (defensive: validate ObjectId)
    let campaignFilter = {};
    if (argv.campaign) {
    const raw = String(argv.campaign).trim();
    if (!mongoose.isValidObjectId(raw)) {
        console.error('Invalid campaign id provided:', raw);
        await mongoose.disconnect().catch(()=>{});
        process.exit(1);
    }
    campaignFilter = { _id: new mongoose.Types.ObjectId(raw) };
    }

    const campaigns = await Campaign.find(campaignFilter).lean();

    if (!campaigns.length) {
      console.log('No campaigns found for filter:', campaignFilter);
      await mongoose.disconnect();
      return process.exit(0);
    }

    console.log(`Found ${campaigns.length} campaign(s). Mode: ${argv.apply ? 'APPLY' : 'DRY-RUN'}`);

    for (const c of campaigns) {
      const cid = c._id;
      console.log('------------------------------------------------------------');
      console.log(`Campaign: ${c.title || ''} (${cid})`);

      // Aggregate donation metrics (completed)
      const agg = await Donation.aggregate([
        { $match: { campaignId: cid, status: 'completed' } },
        {
          $group: {
            _id: null,
            grossSum: { $sum: '$amount' },
            count: { $sum: 1 },
            uniqueDonors: { $addToSet: '$donorId' },
            totalGatewayFee: { $sum: { $ifNull: ['$gatewayFee', 0] } },
            totalPlatformFee: { $sum: { $ifNull: ['$platformFee', 0] } },
          },
        },
      ]);

      const a = agg[0] || {
        grossSum: 0,
        count: 0,
        uniqueDonors: [],
        totalGatewayFee: 0,
        totalPlatformFee: 0,
      };

      const gross = Number(a.grossSum || 0);
      const donations = Number(a.count || 0);
      const donorCount = Array.isArray(a.uniqueDonors) ? a.uniqueDonors.filter(Boolean).length : 0;
      const gatewayFee = Number(a.totalGatewayFee || 0);
      const platformFee = Number(a.totalPlatformFee || 0);
      const totalFees = gatewayFee + platformFee;
      const net = gross - totalFees;

      const dbCurrent = Number(c.currentAmount || 0);
      const dbEscrow = Number(c.escrowBalance || 0);
      const dbDonorCount = Number(c.donorCount || 0);
      const dbLedgerDonations = Number((c.ledgerSummary && c.ledgerSummary.totalDonations) || 0);

      const drift = {
        currentAmount: dbCurrent - gross,
        escrowBalance: dbEscrow - net,
        donorCount: dbDonorCount - donorCount,
        ledgerTotalDonations: dbLedgerDonations - donations,
      };

      console.log('Aggregated -> gross:', gross, 'net:', net, 'donations:', donations, 'donorCount:', donorCount);
      console.log('Fees -> gateway:', gatewayFee, 'platform:', platformFee, 'totalFees:', totalFees);
      console.log('DB -> currentAmount:', dbCurrent, 'escrowBalance:', dbEscrow, 'donorCount:', dbDonorCount, 'ledger.totalDonations:', dbLedgerDonations);
      console.log('Drift (DB - AGG):', drift);

      const needsFix =
        Math.abs(drift.currentAmount) > 0.0001 ||
        Math.abs(drift.escrowBalance) > 0.0001 ||
        dbDonorCount !== donorCount ||
        dbLedgerDonations !== donations;

      if (!needsFix) {
        console.log('Status: OK — no changes needed.');
        continue;
      }

      console.log('Status: DRIFT DETECTED');

      const suggestedUpdate = {
        currentAmount: gross,
        donorCount,
        'ledgerSummary.totalDonations': donations,
        updatedAt: new Date(),
      };

      if (argv['force-escrow']) {
        suggestedUpdate.escrowBalance = net;
      }

      if (!argv.apply) {
        console.log('Suggested update (dry-run):', suggestedUpdate);
        continue;
      }

      // APPLY MODE: make changes inside a transaction
      const session = await mongoose.startSession();
      try {
        session.startTransaction();

        await Campaign.updateOne({ _id: cid }, { $set: suggestedUpdate }, { session });

        // optional audit log push (best-effort)
        try {
          await Campaign.updateOne(
            { _id: cid },
            {
              $push: {
                auditTrail: {
                  action: 'RECONCILE',
                  by: null,
                  notes: `Reconciled by script: gross=${gross}, net=${net}, fees=${totalFees}`,
                  createdAt: new Date(),
                },
              },
            },
            { session }
          );
        } catch (e) {
          console.warn('Audit push failed (non-fatal):', e.message || e);
        }

        await session.commitTransaction();
        console.log(`Applied updates for campaign ${cid} ✅`);
      } catch (applyErr) {
        await session.abortTransaction();
        console.error(`Failed to apply updates for ${cid}:`, applyErr);
      } finally {
        session.endSession();
      }
    }

    // Disconnect cleanly (connectDB may have created connection)
    await mongoose.disconnect();
    console.log('Done.');
    process.exit(0);
  } catch (err) {
    console.error('Fatal error in reconciler:', err);
    try { await mongoose.disconnect(); } catch(e) {}
    process.exit(1);
  }
})();
