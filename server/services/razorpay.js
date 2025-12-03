const Razorpay = require('razorpay');
const crypto = require('crypto');
const { catchAsync, ValidationError } = require('../middleware/errorHandler');

// Initialize Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Create a new Razorpay order
const createOrder = catchAsync(async (amount, currency = 'INR', receipt = null) => {
  const options = {
    amount: amount * 100, // Razorpay expects amount in paise
    currency,
    receipt: receipt || `receipt_${Date.now()}`,
    payment_capture: 1, // Auto capture payment
    notes: {
      platform: 'DonorHub'
    }
  };

  try {
    const order = await razorpay.orders.create(options);
    return order;
  } catch (error) {
    console.error('Razorpay order creation error:', error);
    throw new ValidationError('Failed to create payment order. Please try again.');
  }
});

// Verify Razorpay payment signature
const verifyPaymentSignature = (razorpayOrderId, razorpayPaymentId, razorpaySignature) => {
  try {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    const generatedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    return generatedSignature === razorpaySignature;
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
};

// Get payment details
const getPaymentDetails = catchAsync(async (paymentId) => {
  try {
    const payment = await razorpay.payments.fetch(paymentId);
    return payment;
  } catch (error) {
    console.error('Razorpay payment fetch error:', error);
    throw new ValidationError('Payment not found or invalid.');
  }
});

// Get order details
const getOrderDetails = catchAsync(async (orderId) => {
  try {
    const order = await razorpay.orders.fetch(orderId);
    return order;
  } catch (error) {
    console.error('Razorpay order fetch error:', error);
    throw new ValidationError('Order not found or invalid.');
  }
});

// Process refund
const processRefund = catchAsync(async (paymentId, amount = null) => {
  try {
    const refundOptions = {
      payment_id: paymentId
    };

    // If partial refund, specify amount
    if (amount) {
      refundOptions.amount = amount * 100; // Convert to paise
    }

    const refund = await razorpay.payments.refund(refundOptions);
    return refund;
  } catch (error) {
    console.error('Razorpay refund error:', error);
    throw new ValidationError('Refund failed. Please try again.');
  }
});

// Get all payments for an order
const getOrderPayments = catchAsync(async (orderId) => {
  try {
    const payments = await razorpay.orders.fetchPayments(orderId);
    return payments;
  } catch (error) {
    console.error('Razorpay order payments fetch error:', error);
    throw new ValidationError('Failed to fetch order payments.');
  }
});

// Validate payment amount matches order amount
const validatePaymentAmount = (order, payment) => {
  return order.amount === payment.amount;
};

// Create donation order with campaign details
const createDonationOrder = catchAsync(async (campaignId, amount, donorInfo) => {
  const receipt = `donation_${campaignId}_${Date.now()}`;
  const notes = {
    campaignId: campaignId.toString(),
    donorName: donorInfo.fullName || 'Anonymous',
    platform: 'DonorHub',
    type: 'donation'
  };

  const options = {
    amount: amount * 100,
    currency: 'INR',
    receipt,
    payment_capture: 1,
    notes
  };

  try {
    const order = await razorpay.orders.create(options);
    return order;
  } catch (error) {
    console.error('Donation order creation error:', error);
    throw new ValidationError('Failed to create donation order. Please try again.');
  }
});

// Webhook signature verification
const verifyWebhookSignature = (body, signature) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
      console.warn('Razorpay webhook secret not configured');
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');

    return expectedSignature === signature;
  } catch (error) {
    console.error('Webhook signature verification error:', error);
    return false;
  }
};

// Process webhook events
const processWebhookEvent = async (event) => {
  try {
    const { event: eventType, payload } = event;

    switch (eventType) {
      case 'payment.captured':
        await handlePaymentCaptured(payload.payment.entity);
        break;

      case 'payment.failed':
        await handlePaymentFailed(payload.payment.entity);
        break;

      case 'refund.processed':
        await handleRefundProcessed(payload.refund.entity);
        break;

      default:
        console.log(`Unhandled webhook event: ${eventType}`);
    }
  } catch (error) {
    console.error('Webhook processing error:', error);
    throw error;
  }
};

// Handle successful payment capture
const handlePaymentCaptured = async (payment) => {
  try {
    const Donation = require('../models/Donation');
    const Campaign = require('../models/Campaign');
    const { sendDonationReceipt } = require('./email');
    const io = require('../server').get('io');

    // Find donation with this order ID
    const donation = await Donation.findOne({
      razorpayOrderId: payment.order_id
    }).populate('donorId campaignId');

    if (!donation) {
      console.log(`No donation found for order ${payment.order_id}`);
      return;
    }

    // Update donation status
    donation.status = 'completed';
    donation.razorpayPaymentId = payment.id;
    donation.razorpaySignature = payment.signature || '';
    await donation.save();

    // Update campaign amount (will be done automatically by donation post-save middleware)

    // Send receipt email (async)
    if (donation.donorId && donation.campaignId) {
      sendDonationReceipt(
        donation.donorId.email,
        donation.donorId.firstName,
        donation,
        donation.campaignId
      ).catch(err => {
        console.error('Failed to send donation receipt:', err);
      });

      // Send real-time update via WebSocket
      if (io) {
        io.to(`campaign-${donation.campaignId._id}`).emit('donation:received', {
          campaignId: donation.campaignId._id,
          amount: donation.amount,
          donorName: donation.isAnonymous ? 'Anonymous' : donation.donorId.fullName,
          message: donation.message,
          timestamp: donation.createdAt
        });
      }
    }

    console.log(`Payment captured successfully: ${payment.id}`);
  } catch (error) {
    console.error('Error handling payment captured:', error);
    throw error;
  }
};

// Handle failed payment
const handlePaymentFailed = async (payment) => {
  try {
    const Donation = require('../models/Donation');

    // Find donation with this order ID
    const donation = await Donation.findOne({
      razorpayOrderId: payment.order_id
    });

    if (donation) {
      donation.status = 'failed';
      await donation.save();
      console.log(`Payment failed: ${payment.id}`);
    }
  } catch (error) {
    console.error('Error handling payment failed:', error);
    throw error;
  }
};

// Handle refund processed
const handleRefundProcessed = async (refund) => {
  try {
    const Donation = require('../models/Donation');

    // Find donation with this payment ID
    const donation = await Donation.findOne({
      razorpayPaymentId: refund.payment_id
    });

    if (donation) {
      donation.status = 'refunded';
      donation.refundId = refund.id;
      donation.refundAmount = refund.amount / 100; // Convert from paise
      donation.refundReason = refund.notes?.reason || 'Refund processed';
      donation.refundedAt = new Date();
      await donation.save();

      console.log(`Refund processed: ${refund.id}`);
    }
  } catch (error) {
    console.error('Error handling refund processed:', error);
    throw error;
  }
};

// Get payment statistics
const getPaymentStats = catchAsync(async (startDate, endDate) => {
  try {
    const filters = {
      from: startDate,
      to: endDate,
      count: 100,
      skip: 0
    };

    // Razorpay doesn't have a direct API for getting payment stats
    // This would typically be calculated from our database
    const Donation = require('../models/Donation');
    const stats = await Donation.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate, $lte: endDate },
          status: 'completed'
        }
      },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalPayments: { $sum: 1 },
          averageAmount: { $avg: '$amount' }
        }
      }
    ]);

    return stats[0] || { totalAmount: 0, totalPayments: 0, averageAmount: 0 };
  } catch (error) {
    console.error('Error getting payment stats:', error);
    throw new ValidationError('Failed to get payment statistics.');
  }
});

module.exports = {
  createOrder,
  verifyPaymentSignature,
  getPaymentDetails,
  getOrderDetails,
  processRefund,
  getOrderPayments,
  validatePaymentAmount,
  createDonationOrder,
  verifyWebhookSignature,
  processWebhookEvent,
  handlePaymentCaptured,
  handlePaymentFailed,
  handleRefundProcessed,
  getPaymentStats
};