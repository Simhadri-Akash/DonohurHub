// server/services/payouts.js
const { ValidationError } = require('../middleware/errorHandler');
const razorpay = require('./razorpay'); // reuse if you added payout endpoints there (or call Razorpay SDK directly)
const axios = require('axios'); // only if needed

// Example: a simple function that simulates a payout. Replace with Razorpay Payouts API implementation.
async function createPayout({ account, amount, currency = 'INR', notes = {} }) {
  // amount in rupees expected - convert as provider requires
  // Implement real provider integration here.
  if (!process.env.ENABLE_REAL_PAYOUTS || process.env.ENABLE_REAL_PAYOUTS === 'false') {
    // simulate
    return {
      id: `payout_sim_${Date.now()}`,
      status: 'processing',
      amount,
      currency
    };
  }

  // TODO: implement Razorpay Payout here using their SDK or API
  throw new ValidationError('Real payouts not implemented. Enable ENABLE_REAL_PAYOUTS and add provider code.');
}

module.exports = {
  createPayout
};
