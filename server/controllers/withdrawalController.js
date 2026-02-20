// server/controllers/withdrawalController.js

const Withdrawal = require('../models/Withdrawal');
const Campaign = require('../models/Campaign');

// Creator requests withdrawal
exports.requestWithdrawal = async (req, res) => {
  try {
    const { campaignId, amount } = req.body;

    if (!campaignId || !amount) {
      return res.status(400).json({ error: "Campaign ID and amount are required" });
    }

    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      return res.status(404).json({ error: "Campaign not found" });
    }

    // Ensure creator owns this campaign
    if (campaign.creatorId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "You do not own this campaign" });
    }

    // Ensure enough funds
    if (campaign.escrowBalance < amount) {
      return res.status(400).json({
        error: `Insufficient balance. Available: ₹${campaign.escrowBalance}`,
      });
    }

    // Create withdrawal entry
    const withdrawal = await Withdrawal.create({
      creatorId: req.user._id,
      campaignId,
      amount,
      status: "pending",
    });

    res.status(201).json({
      success: true,
      message: "Withdrawal request submitted",
      data: withdrawal
    });

  } catch (err) {
    console.error("Withdrawal request error:", err);
    res.status(500).json({ error: "Server error while requesting withdrawal" });
  }
};


// Admin approves withdrawal
exports.approveWithdrawal = async (req, res) => {
  try {
    const withdrawalId = req.params.id;
    const withdrawal = await Withdrawal.findById(withdrawalId).populate("campaignId");

    if (!withdrawal) {
      return res.status(404).json({ error: "Withdrawal request not found" });
    }

    if (withdrawal.status !== "pending") {
      return res.status(400).json({ error: "This withdrawal is already processed" });
    }

    const campaign = withdrawal.campaignId;

    // Ensure campaign has enough escrow funds
    if (campaign.escrowBalance < withdrawal.amount) {
      return res.status(400).json({
        error: `Insufficient escrow balance. Available: ₹${campaign.escrowBalance}`
      });
    }

    // Deduct escrow
    campaign.escrowBalance -= withdrawal.amount;
    await campaign.save();

    // Mark withdrawal completed
    withdrawal.status = "completed";
    withdrawal.completedAt = new Date();
    await withdrawal.save();

    res.status(200).json({
      success: true,
      message: "Withdrawal approved successfully",
      data: withdrawal,
    });

  } catch (err) {
    console.error("Approve withdrawal error:", err);
    res.status(500).json({ error: "Server error while approving withdrawal" });
  }
};


// Admin rejects withdrawal
exports.rejectWithdrawal = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const withdrawal = await Withdrawal.findById(id);
    if (!withdrawal) {
      return res.status(404).json({ error: "Withdrawal request not found" });
    }

    withdrawal.status = "rejected";
    withdrawal.rejectionReason = reason || "No reason provided";
    withdrawal.rejectedAt = new Date();
    await withdrawal.save();

    res.status(200).json({
      success: true,
      message: "Withdrawal rejected",
      data: withdrawal,
    });

  } catch (err) {
    console.error("Reject withdrawal error:", err);
    res.status(500).json({ error: "Server error while rejecting withdrawal" });
  }
};
