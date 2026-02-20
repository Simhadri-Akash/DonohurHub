// client/src/components/admin/ApproveRejectModal.jsx
import React, { useState } from 'react';
import PropTypes from 'prop-types';

const ApproveRejectModal = ({ open, onClose, onConfirm, mode = 'approve', withdrawal = {} }) => {
  const [message, setMessage] = useState('');
  const title = mode === 'approve' ? 'Approve Withdrawal' : 'Reject Withdrawal';
  const cta = mode === 'approve' ? 'Approve' : 'Reject';

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onMouseDown={onClose}
    >
      <div
        className="bg-white rounded-lg w-[90%] max-w-lg p-6 shadow-lg"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <h3 className="text-lg font-semibold mb-2">{title}</h3>

        <div className="text-sm text-gray-600 mb-4">
          {mode === 'approve'
            ? `Approve withdrawal of ₹${Number(withdrawal.amount || 0).toLocaleString('en-IN')} for ${withdrawal.creatorId?.firstName || withdrawal.creator || 'Creator'}`
            : `Reject withdrawal request of ₹${Number(withdrawal.amount || 0).toLocaleString('en-IN')}. Please provide reason.`}
        </div>

        <label className="text-xs text-gray-600">Admin message (optional)</label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full mt-2 border rounded p-2 min-h-[80px]"
          placeholder={mode === 'approve' ? 'Optional note for creator (e.g., processed via bank transfer).' : 'Reason for rejection (recommended)'}
        />

        <div className="flex justify-end gap-3 mt-4">
          <button onClick={onClose} className="px-4 py-2 border rounded-full">Cancel</button>
          <button
            onClick={() => onConfirm(message)}
            className={`px-4 py-2 rounded-full ${mode === 'approve' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}
          >
            {cta}
          </button>
        </div>
      </div>
    </div>
  );
};

ApproveRejectModal.propTypes = {
  open: PropTypes.bool,
  onClose: PropTypes.func,
  onConfirm: PropTypes.func,
  mode: PropTypes.oneOf(['approve', 'reject']),
  withdrawal: PropTypes.object,
};

export default ApproveRejectModal;
