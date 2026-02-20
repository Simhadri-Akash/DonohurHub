module.exports.calculatePayoutBreakdown = (donations = [], platformFeeRate = 0.05) => {
  let gross = 0;
  let platformFee = 0;
  let gatewayFee = 0;

  donations.forEach(d => {
    gross += d.amount;
    platformFee += d.amount * platformFeeRate; // example: 5% fee
    gatewayFee += d.gatewayFee || 0;
  });

  const amount = gross - platformFee - gatewayFee;

  return { gross, platformFee, gatewayFee, amount };
};
