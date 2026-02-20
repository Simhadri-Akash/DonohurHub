// server/services/razorpay.js
const Razorpay = require('razorpay');
const crypto = require('crypto');
const { ValidationError } = require('../middleware/errorHandler');

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

// lazily initialize razorpay only if keys present
let razorpay = null;
if (KEY_ID && KEY_SECRET) {
  try {
    razorpay = new Razorpay({
      key_id: KEY_ID,
      key_secret: KEY_SECRET,
    });
  } catch (err) {
    console.error('Razorpay init error:', err);
    razorpay = null;
  }
} else {
  console.warn('Razorpay keys not set in environment (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).');
}

// --- Receipt helper (keeps <= 40 chars) ---
function makeShortReceipt(prefix = 'don', campaignId = '', extra = '') {
  const campaignSuffix = String(campaignId || '').slice(-6);
  const timeSuffix = String(extra || Date.now()).slice(-6);
  let receipt = `${prefix}_${campaignSuffix}_${timeSuffix}`;
  if (receipt.length <= 40) return receipt;
  return receipt.slice(0, 40);
}

// Create a new Razorpay order (generic) - plain async (NOT wrapped with catchAsync)
async function createOrder(amount, currency = 'INR', receipt = null) {
  if (!razorpay) {
    throw new ValidationError('Payment provider not configured. Please contact support.');
  }
  if (!amount || Number(amount) <= 0) {
    throw new ValidationError('Invalid payment amount.');
  }

  const safeReceipt = receipt || makeShortReceipt('rec', '', Date.now());

  const options = {
    amount: Math.round(Number(amount) * 100),
    currency,
    receipt: safeReceipt,
    payment_capture: 1,
    notes: { platform: 'DonorHub' },
  };

  try {
    const order = await razorpay.orders.create(options);
    return order;
  } catch (error) {
    console.error('Razorpay order creation error:', {
      statusCode: error?.statusCode || error?.status,
      message: error?.message,
      body: error?.error || error,
    });

    if (error?.statusCode === 401) {
      throw new ValidationError('Payment provider authentication failed. Check Razorpay API keys.');
    } else if (error?.statusCode === 400) {
      const razorMsg = error?.error?.description || error?.message || 'Bad request to payment provider';
      throw new ValidationError(`Payment gateway rejected request: ${razorMsg}`);
    }
    throw new ValidationError('Failed to create payment order. Please try again later.');
  }
}

// Create donation order with campaign details - plain async (NOT wrapped)
async function createDonationOrder(campaignId, amount, donorInfo) {
  if (!razorpay) {
    throw new ValidationError('Payment provider not configured on server.');
  }
  if (!campaignId) throw new ValidationError('Invalid campaign id for donation order.');
  if (!amount || Number(amount) <= 0) throw new ValidationError('Invalid donation amount.');

  const safeReceipt = makeShortReceipt('don', campaignId, Date.now());

  const options = {
    amount: Math.round(Number(amount) * 100),
    currency: 'INR',
    receipt: safeReceipt,
    payment_capture: 1,
    notes: {
      campaignId: String(campaignId).slice(-12),
      donorName: donorInfo?.fullName || donorInfo?.email || 'Anonymous',
      platform: 'DonorHub',
      type: 'donation',
    },
  };

  try {
    const order = await razorpay.orders.create(options);
    if (!order || !order.id) {
      console.error('Razorpay returned invalid order object:', order);
      throw new ValidationError('Payment gateway returned invalid order. Try again later.');
    }
    return order;
  } catch (error) {
    console.error('Donation order creation error:', {
      statusCode: error?.statusCode || error?.status,
      message: error?.message,
      body: error?.error || error,
    });
    if (error?.statusCode === 401) {
      throw new ValidationError('Payment provider authentication failed. Please check server config.');
    } else if (error?.statusCode === 400) {
      const razorMsg = error?.error?.description || error?.message;
      throw new ValidationError(`Payment gateway rejected request: ${razorMsg}`);
    }
    throw new ValidationError('Failed to create donation order. Please try again.');
  }
}

// Verify signature helper for client verify flow
function verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature) {
  try {
    const secret = KEY_SECRET;
    if (!secret) return false;
    const generatedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    return generatedSignature === razorpaySignature;
  } catch (err) {
    console.error('Signature verification error:', err);
    return false;
  }
}

async function getPaymentDetails(paymentId) {
  try {
    if (!razorpay) throw new ValidationError('Payment provider not configured.');
    return await razorpay.payments.fetch(paymentId);
  } catch (error) {
    console.error('Razorpay payment fetch error:', error);
    throw new ValidationError('Payment not found or invalid.');
  }
}

async function getOrderDetails(orderId) {
  try {
    if (!razorpay) throw new ValidationError('Payment provider not configured.');
    return await razorpay.orders.fetch(orderId);
  } catch (error) {
    console.error('Razorpay order fetch error:', error);
    throw new ValidationError('Order not found or invalid.');
  }
}

async function processRefund(paymentId, amount = null) {
  try {
    if (!razorpay) throw new ValidationError('Payment provider not configured.');
    const refundOptions = { payment_id: paymentId };
    if (amount) refundOptions.amount = Math.round(Number(amount) * 100);
    return await razorpay.payments.refund(refundOptions);
  } catch (error) {
    console.error('Razorpay refund error:', error);
    throw new ValidationError('Refund failed. Please try again.');
  }
}

async function getOrderPayments(orderId) {
  try {
    if (!razorpay) throw new ValidationError('Payment provider not configured.');
    return await razorpay.orders.fetchPayments(orderId);
  } catch (error) {
    console.error('Razorpay order payments fetch error:', error);
    throw new ValidationError('Failed to fetch order payments.');
  }
}

function validatePaymentAmount(order, payment) {
  try {
    return order.amount === payment.amount;
  } catch (err) {
    console.error('validatePaymentAmount error:', err);
    return false;
  }
}

module.exports = {
  createOrder,
  createDonationOrder,
  verifyPaymentSignature,
  getPaymentDetails,
  getOrderDetails,
  processRefund,
  getOrderPayments,
  validatePaymentAmount,
};
