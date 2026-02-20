const Razorpay = require('razorpay');
const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');
const Donation = require('../models/Donation');
const Campaign = require('../models/Campaign');

// Initialize Razorpay instance
const initializeRazorpay = () => {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

// Create payment order
const createPaymentOrder = async (amount, currency = 'INR', receipt = null) => {
  try {
    const razorpay = initializeRazorpay();

    const options = {
      amount: amount * 100, // Convert to paisa
      currency,
      receipt: receipt || `receipt_${Date.now()}`,
      notes: {
        created_at: new Date().toISOString()
      }
    };

    const order = await razorpay.orders.create(options);
    return order;
  } catch (error) {
    console.error('Error creating payment order:', error);
    throw new AppError('Failed to create payment order', 500);
  }
};

// Verify payment signature
const verifyPaymentSignature = (orderId, paymentId, signature) => {
  try {
    const generatedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    return generatedSignature === signature;
  } catch (error) {
    console.error('Error verifying payment signature:', error);
    throw new AppError('Payment verification failed', 500);
  }
};

// Process donation payment
const processDonationPayment = async (paymentDetails, userId) => {
  try {
    const {
      orderId,
      paymentId,
      signature,
      campaignId,
      amount,
      isAnonymous = false,
      message = ''
    } = paymentDetails;

    // Verify payment signature
    const isValidSignature = verifyPaymentSignature(orderId, paymentId, signature);
    if (!isValidSignature) {
      throw new AppError('Invalid payment signature', 400);
    }

    // Verify campaign exists and is active
    const campaign = await Campaign.findById(campaignId);
    if (!campaign) {
      throw new AppError('Campaign not found', 404);
    }

    if (campaign.status !== 'active') {
      throw new AppError('Campaign is not active', 400);
    }

    // Check if payment already processed
    const existingDonation = await Donation.findOne({ razorpayPaymentId: paymentId });
    if (existingDonation) {
      throw new AppError('Payment already processed', 400);
    }

    // Create donation record
    const donation = new Donation({
      campaignId,
      donorId: userId,
      amount,
      isAnonymous,
      message: message.trim(),
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      status: 'completed'
    });

    await donation.save();

    // Update campaign statistics
    await campaign.addDonation(amount, userId);

    return donation;
  } catch (error) {
    console.error('Error processing donation payment:', error);
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Payment processing failed', 500);
  }
};

// Process refund
const processRefund = async (donationId, reason = '') => {
  try {
    const donation = await Donation.findById(donationId)
      .populate('campaignId')
      .populate('donorId');

    if (!donation) {
      throw new AppError('Donation not found', 404);
    }

    if (donation.status !== 'completed') {
      throw new AppError('Cannot refund incomplete donation', 400);
    }

    if (donation.refundStatus === 'processed') {
      throw new AppError('Refund already processed', 400);
    }

    const razorpay = initializeRazorpay();

    // Create refund in Razorpay
    const refundOptions = {
      payment_id: donation.razorpayPaymentId,
      amount: donation.amount * 100, // Convert to paisa
      notes: {
        reason: reason || 'Refund requested by user',
        donation_id: donation._id.toString(),
        campaign_id: donation.campaignId._id.toString()
      }
    };

    const refund = await razorpay.payments.refund(refundOptions);

    // Update donation record
    donation.refundId = refund.id;
    donation.refundStatus = 'processed';
    donation.refundAmount = donation.amount;
    donation.refundReason = reason;
    donation.status = 'refunded';
    donation.refundedAt = new Date();

    await donation.save();

    // Update campaign statistics (reverse the donation)
    const campaign = donation.campaignId;
    campaign.currentAmount = Math.max(0, campaign.currentAmount - donation.amount);
    campaign.donorCount = Math.max(0, campaign.donorCount - 1);
    await campaign.save();

    return donation;
  } catch (error) {
    console.error('Error processing refund:', error);
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Refund processing failed', 500);
  }
};

// Get payment details
const getPaymentDetails = async (paymentId) => {
  try {
    const razorpay = initializeRazorpay();
    const payment = await razorpay.payments.fetch(paymentId);
    return payment;
  } catch (error) {
    console.error('Error fetching payment details:', error);
    throw new AppError('Failed to fetch payment details', 500);
  }
};

// Get order details
const getOrderDetails = async (orderId) => {
  try {
    const razorpay = initializeRazorpay();
    const order = await razorpay.orders.fetch(orderId);
    return order;
  } catch (error) {
    console.error('Error fetching order details:', error);
    throw new AppError('Failed to fetch order details', 500);
  }
};

// Calculate platform fee
const calculatePlatformFee = (amount, feePercentage = 2.5) => {
  const platformFee = (amount * feePercentage) / 100;
  const netAmount = amount - platformFee;

  return {
    grossAmount: amount,
    platformFee,
    netAmount,
    feePercentage
  };
};

// Create payout to campaign creator
const createPayout = async (campaignId, amount, payoutNotes = {}) => {
  try {
    const campaign = await Campaign.findById(campaignId).populate('creatorId');
    if (!campaign) {
      throw new AppError('Campaign not found', 404);
    }

    const razorpay = initializeRazorpay();

    const payoutOptions = {
      account_number: campaign.creatorId.razorpayAccountId, // Assuming creator has linked Razorpay account
      amount: amount * 100, // Convert to paisa
      currency: 'INR',
      mode: 'UPI',
      notes: {
        campaign_id: campaign._id.toString(),
        campaign_title: campaign.title,
        ...payoutNotes
      }
    };

    const payout = await razorpay.payouts.create(payoutOptions);
    return payout;
  } catch (error) {
    console.error('Error creating payout:', error);
    throw new AppError('Payout creation failed', 500);
  }
};

// Handle webhook events
const handleWebhookEvent = async (event) => {
  try {
    const { event: eventType, payload } = JSON.parse(event);

    switch (eventType) {
      case 'payment.authorized':
        await handlePaymentAuthorized(payload.payment.entity);
        break;

      case 'payment.failed':
        await handlePaymentFailed(payload.payment.entity);
        break;

      case 'payment.captured':
        await handlePaymentCaptured(payload.payment.entity);
        break;

      case 'refund.processed':
        await handleRefundProcessed(payload.refund.entity);
        break;

      case 'payout.processed':
        await handlePayoutProcessed(payload.payout.entity);
        break;

      default:
        console.log(`Unhandled webhook event: ${eventType}`);
    }
  } catch (error) {
    console.error('Error handling webhook event:', error);
    throw new AppError('Webhook processing failed', 500);
  }
};

// Webhook event handlers
const handlePaymentAuthorized = async (payment) => {
  console.log('Payment authorized:', payment.id);
  // Handle payment authorization if needed
};

const handlePaymentFailed = async (payment) => {
  console.log('Payment failed:', payment.id);

  // Find and update the corresponding donation
  const donation = await Donation.findOne({ razorpayPaymentId: payment.id });
  if (donation) {
    donation.status = 'failed';
    donation.failureReason = payment.error_description || 'Payment failed';
    await donation.save();
  }
};

const handlePaymentCaptured = async (payment) => {
  console.log('Payment captured:', payment.id);

  // Find and update the corresponding donation
  const donation = await Donation.findOne({ razorpayPaymentId: payment.id });
  if (donation && donation.status === 'pending') {
    donation.status = 'completed';
    donation.capturedAt = new Date();
    await donation.save();

    // Update campaign statistics
    const campaign = await Campaign.findById(donation.campaignId);
    if (campaign) {
      await campaign.addDonation(donation.amount, donation.donorId);
    }
  }
};

const handleRefundProcessed = async (refund) => {
  console.log('Refund processed:', refund.id);
  // Handle refund processing if needed
};

const handlePayoutProcessed = async (payout) => {
  console.log('Payout processed:', payout.id);
  // Handle payout processing if needed
};

// Verify webhook signature
const verifyWebhookSignature = (body, signature) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(body)
      .digest('hex');

    return expectedSignature === signature;
  } catch (error) {
    console.error('Error verifying webhook signature:', error);
    return false;
  }
};

// Get donation statistics
const getDonationStatistics = async (filters = {}) => {
  try {
    const matchStage = {};

    if (filters.campaignId) {
      matchStage.campaignId = filters.campaignId;
    }

    if (filters.donorId) {
      matchStage.donorId = filters.donorId;
    }

    if (filters.status) {
      matchStage.status = filters.status;
    }

    if (filters.startDate && filters.endDate) {
      matchStage.createdAt = {
        $gte: new Date(filters.startDate),
        $lte: new Date(filters.endDate)
      };
    }

    const statistics = await Donation.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalDonations: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          averageDonation: { $avg: '$amount' },
          maxDonation: { $max: '$amount' },
          minDonation: { $min: '$amount' }
        }
      }
    ]);

    return statistics[0] || {
      totalDonations: 0,
      totalAmount: 0,
      averageDonation: 0,
      maxDonation: 0,
      minDonation: 0
    };
  } catch (error) {
    console.error('Error fetching donation statistics:', error);
    throw new AppError('Failed to fetch donation statistics', 500);
  }
};

module.exports = {
  initializeRazorpay,
  createPaymentOrder,
  verifyPaymentSignature,
  processDonationPayment,
  processRefund,
  getPaymentDetails,
  getOrderDetails,
  calculatePlatformFee,
  createPayout,
  handleWebhookEvent,
  verifyWebhookSignature,
  getDonationStatistics
};