import React, { useState } from "react";
import { withdrawAPI } from "../../services/withdrawAPI";
import toast from "react-hot-toast";

const WithdrawRequestModal = ({ open, onClose, balance, bankDetails }) => {
  const [amount, setAmount] = useState("");

  if (!open) return null;

  const handleSubmit = async () => {
    if (!amount || amount <= 0)
      return toast.error("Enter a valid amount");

    if (amount > balance)
      return toast.error("Withdrawal exceeds balance");

    try {
      const res = await withdrawAPI.requestWithdrawal({ amount });
      toast.success("Withdrawal request submitted");
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Failed to submit request");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-card w-96 shadow-soft space-y-4">
        <h2 className="text-xl font-semibold">Request Withdrawal</h2>

        <p className="text-sm text-text-secondary">
          Available Balance: <b>₹{Number(balance).toLocaleString("en-IN")}</b>
        </p>

        <input
          type="number"
          className="border w-full px-3 py-2 rounded-lg"
          placeholder="Enter withdrawal amount"
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />

        <button
          onClick={handleSubmit}
          className="bg-primary-600 text-white py-2 w-full rounded-lg hover:bg-primary-700"
        >
          Submit Request
        </button>

        <button
          onClick={onClose}
          className="w-full py-2 rounded-lg border hover:bg-gray-100"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

export default WithdrawRequestModal;
