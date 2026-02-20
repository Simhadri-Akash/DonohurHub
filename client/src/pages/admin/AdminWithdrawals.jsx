// client/src/pages/admin/AdminWithdrawals.jsx
import React, { useEffect, useState, useCallback } from 'react';
import { adminWithdrawAPI } from '../../services/adminWithdrawAPI';
import { useSocket } from '../../context/SocketContext';
import toast from 'react-hot-toast';
import ApproveRejectModal from '../../components/admin/ApproveRejectModal';
import LoadingSpinner from '../../components/LoadingSpinner'; // adjust path if different

const StatusBadge = ({ status = 'pending' }) => {
  const cls =
    status === 'approved'
      ? 'bg-green-50 text-green-700'
      : status === 'rejected'
      ? 'bg-red-50 text-red-700'
      : 'bg-yellow-50 text-yellow-700';
  return (
    <span
      className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${cls}`}
    >
      {status}
    </span>
  );
};

const formatDate = (iso) => {
  try {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso || '—';
  }
};

const AdminWithdrawals = () => {
  const { socket } = useSocket();
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState(null);
  const [selected, setSelected] = useState(null); // { ...withdrawal, mode }
  const [modalOpen, setModalOpen] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  const loadWithdrawals = useCallback(async () => {
    setLoading(true);
    setLoadingError(null);
    try {
      const res = await adminWithdrawAPI.getAll();
      // Accept flexible payload shapes
      const payload = res?.data?.data ?? res?.data ?? [];
      const list = Array.isArray(payload) ? payload : payload.withdrawals ?? payload.items ?? [];
      setWithdrawals(list);
    } catch (err) {
      console.error('Failed to load withdrawals', err);
      setLoadingError('Unable to fetch withdrawal requests. Please try again.');
      toast.error('Unable to fetch withdrawal requests.');
      setWithdrawals([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWithdrawals();
  }, [loadWithdrawals]);

  // Realtime subscription
  useEffect(() => {
    if (!socket) return;

    const onApproved = (payload) => {
      if (!payload?.withdrawalId) return;
      setWithdrawals((prev) =>
        prev.map((w) =>
          String(w._id || w.id) === String(payload.withdrawalId)
            ? { ...w, status: 'approved', adminMessage: payload.adminMessage || w.adminMessage }
            : w
        )
      );
      toast.success(payload?.message || `Withdrawal approved: ₹${payload?.amount ?? ''}`);
    };

    const onRejected = (payload) => {
      if (!payload?.withdrawalId) return;
      setWithdrawals((prev) =>
        prev.map((w) =>
          String(w._id || w.id) === String(payload.withdrawalId)
            ? { ...w, status: 'rejected', adminMessage: payload.adminMessage || w.adminMessage }
            : w
        )
      );
      toast.error(payload?.message || 'Withdrawal rejected');
    };

    // safe attach
    socket.on && socket.on('withdrawal:approved', onApproved);
    socket.on && socket.on('withdrawal:rejected', onRejected);

    return () => {
      socket.off && socket.off('withdrawal:approved', onApproved);
      socket.off && socket.off('withdrawal:rejected', onRejected);
    };
  }, [socket]);

  const handleOpenModal = (withdrawal, mode) => {
    setSelected({ ...withdrawal, mode });
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setSelected(null);
  };

  const handleConfirm = async (id, mode, message = '') => {
    if (!id) return;
    setProcessingId(id);
    try {
      if (mode === 'approve') {
        const res = await adminWithdrawAPI.approve(id, { message });
        toast.success(res?.data?.message || 'Withdrawal approved');
      } else {
        const res = await adminWithdrawAPI.reject(id, { message });
        toast.success(res?.data?.message || 'Withdrawal rejected');
      }

      // optimistic: refresh list
      await loadWithdrawals();
      handleCloseModal();
    } catch (err) {
      console.error('Approve/Reject failed', err);
      const msg = err?.response?.data?.error ?? err?.response?.data?.message ?? 'Action failed';
      toast.error(msg);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Withdrawal Requests</h1>
        <div className="text-sm text-gray-500">{withdrawals.length} requests</div>
      </header>

      <div className="bg-white rounded-card shadow-soft p-4">
        {loading ? (
          <div className="py-12 text-center">
            <LoadingSpinner text="Loading withdrawal requests…" />
          </div>
        ) : loadingError ? (
          <div className="py-8 text-center">
            <div className="mb-3 text-red-600">{loadingError}</div>
            <div>
              <button
                onClick={loadWithdrawals}
                className="px-4 py-2 bg-blue-600 text-white rounded"
              >
                Retry
              </button>
            </div>
          </div>
        ) : withdrawals.length === 0 ? (
          <div className="py-12 text-center text-gray-500">No withdrawal requests found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-text-secondary border-b">
                  <th className="py-3 pr-4">Creator</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Requested At</th>
                  <th className="py-3 px-4">Bank</th>
                  <th className="py-3 pl-4">Status</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => {
                  const id = w._id || w.id;
                  const creatorName =
                    w.creatorId?.fullName ||
                    `${w.creatorId?.firstName || ''} ${w.creatorId?.lastName || ''}`.trim() ||
                    w.creatorEmail ||
                    '—';
                  const creatorEmail = w.creatorId?.email || w.creatorEmail || '';
                  const bankName = w.bankDetails?.bankName || w.bankDetails?.ifsc || '—';
                  return (
                    <tr key={id} className="border-b last:border-0 hover:bg-gray-50/60">
                      <td className="py-3 pr-4">
                        <div className="font-medium">{creatorName}</div>
                        <div className="text-xs text-gray-500">{creatorEmail}</div>
                      </td>

                      <td className="py-3 px-4 font-medium">
                        ₹{Number(w.amount || 0).toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 px-4 text-text-secondary">{formatDate(w.createdAt)}</td>

                      <td className="py-3 px-4 text-text-secondary">
                        {bankName}
                        {w.bankDetails?.accountNumber && (
                          <div className="text-xs mt-1">A/C: {w.bankDetails.accountNumber}</div>
                        )}
                      </td>

                      <td className="py-3 pl-4">
                        <StatusBadge status={w.status} />
                      </td>

                      <td className="py-3 pl-4 text-right">
                        {w.status === 'pending' ? (
                          <div className="inline-flex gap-2">
                            <button
                              onClick={() => handleOpenModal(w, 'approve')}
                              disabled={processingId === id}
                              className="px-3 py-1 rounded-full bg-green-600 text-white text-xs disabled:opacity-60"
                            >
                              {processingId === id ? 'Processing…' : 'Approve'}
                            </button>

                            <button
                              onClick={() => handleOpenModal(w, 'reject')}
                              disabled={processingId === id}
                              className="px-3 py-1 rounded-full bg-red-50 text-red-700 border border-red-100 text-xs disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-gray-500 italic">{w.adminMessage || 'Processed'}</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && selected && (
        <ApproveRejectModal
          open={modalOpen}
          onClose={handleCloseModal}
          onConfirm={(message) => handleConfirm(selected._id || selected.id, selected.mode, message)}
          mode={selected.mode}
          withdrawal={selected}
        />
      )}
    </div>
  );
};

export default AdminWithdrawals;
