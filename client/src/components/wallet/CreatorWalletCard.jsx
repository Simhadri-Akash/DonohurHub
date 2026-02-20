import React from "react";

const CreatorWalletCard = ({ balance, totalWithdrawn, onWithdrawClick }) => {
  return (
    <div className="bg-white shadow-soft rounded-card p-5 flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-text-primary">Creator Wallet</h2>

      <div className="flex justify-between">
        <div>
          <p className="text-text-secondary text-sm">Available Balance</p>
          <p className="text-2xl font-bold text-green-600">
            ₹{Number(balance || 0).toLocaleString("en-IN")}
          </p>
        </div>

        <div>
          <p className="text-text-secondary text-sm">Total Withdrawn</p>
          <p className="text-lg font-semibold text-text-primary">
            ₹{Number(totalWithdrawn || 0).toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      <button
        onClick={onWithdrawClick}
        className="bg-primary-600 text-white py-2 px-4 rounded-lg hover:bg-primary-700 transition-all"
      >
        Request Withdrawal
      </button>
    </div>
  );
};

export default CreatorWalletCard;
