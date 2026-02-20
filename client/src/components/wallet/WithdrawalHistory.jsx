import React from "react";

const statusStyles = {
  pending: "bg-yellow-50 text-yellow-700",
  approved: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-700",
};

const WithdrawalHistory = ({ withdrawals }) => {
  return (
    <div className="bg-white shadow-soft rounded-card p-5">
      <h2 className="text-lg font-semibold text-text-primary mb-4">
        Withdrawal History
      </h2>

      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b text-left text-text-secondary">
            <th className="py-3 px-2">Amount</th>
            <th className="py-3 px-2">Status</th>
            <th className="py-3 px-2">Requested</th>
            <th className="py-3 px-2">Message</th>
          </tr>
        </thead>
        <tbody>
          {withdrawals.map((w) => (
            <tr key={w._id} className="border-b hover:bg-gray-50">
              <td className="py-2 px-2">
                ₹{Number(w.amount).toLocaleString("en-IN")}
              </td>

              <td className="py-2 px-2">
                <span
                  className={`px-2 py-1 rounded-full text-xs font-semibold ${statusStyles[w.status]}`}
                >
                  {w.status}
                </span>
              </td>

              <td className="py-2 px-2">
                {new Date(w.createdAt).toLocaleDateString("en-IN")}
              </td>

              <td className="py-2 px-2 text-text-secondary">
                {w.adminMessage || "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default WithdrawalHistory;
