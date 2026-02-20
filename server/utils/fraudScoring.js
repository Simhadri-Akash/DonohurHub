// server/utils/fraudScoring.js
const Donation = require('../models/Donation');

async function computeCampaignRiskScore(campaignId) {
  // Basic heuristics:
  // - Very short description or missing documents
  // - High target amount but no prior history
  // - Strange donation patterns

  let score = 0;

  // Example: donation anomaly
  const agg = await Donation.aggregate([
    { $match: { campaignId, status: 'completed' } },
    {
      $group: {
        _id: null,
        avg: { $avg: '$amount' },
        max: { $max: '$amount' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (agg[0]) {
    const { avg, max, count } = agg[0];
    if (count >= 3 && max > 3 * avg) {
      score += 30;
    }
  }

  // You can add more rules here (e.g., suspicious keywords, etc.)

  return Math.min(score, 100);
}

module.exports = { computeCampaignRiskScore };
