import React, { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import LoadingSpinner from '../../components/LoadingSpinner';
import toast from 'react-hot-toast';

const typeOptions = [
  { value: 'all', label: 'All types' },
  { value: 'campaign', label: 'Campaign fraud' },
  { value: 'donor', label: 'Donor fraud' },
];

const sortOptions = [
  { value: 'desc', label: 'Newest first' },
  { value: 'asc', label: 'Oldest first' },
];

const AdminFraudHistory = () => {
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    search: '',
    type: 'all',
    sortOrder: 'desc',
    page: 1,
  });
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const fetchFraudHistory = async (override = {}) => {
    try {
      setLoading(true);
      const params = {
        page: override.page || filters.page,
        search: override.search ?? filters.search,
        type: override.type || filters.type,
        sortOrder: override.sortOrder || filters.sortOrder,
        limit: 10,
      };

      const { data } = await adminAPI.getFraudHistory(params);

      setRecords(data?.data?.items || data?.data?.logs || []);
      setPagination(data?.data?.pagination || null);
      setFilters((prev) => ({ ...prev, ...params }));
    } catch (err) {
      console.error('Failed to load fraud history', err);
      toast.error('Failed to load fraud history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFraudHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setFilters((prev) => ({ ...prev, search: value, page: 1 }));
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchFraudHistory({ page: 1 });
  };

  const handleTypeChange = (e) => {
    fetchFraudHistory({ type: e.target.value, page: 1 });
  };

  const handleSortChange = (e) => {
    fetchFraudHistory({ sortOrder: e.target.value, page: 1 });
  };

  const openDetails = (record) => {
    setSelected(record);
    setModalOpen(true);
  };

  const closeDetails = () => {
    setModalOpen(false);
    setSelected(null);
  };

  const handlePageChange = (newPage) => {
    if (!pagination) return;
    if (newPage < 1 || newPage > pagination.pages) return;
    fetchFraudHistory({ page: newPage });
  };

  const handleToggleCampaignFraud = async (record) => {
    if (record.type !== 'campaign' || !record.campaign?._id) return;

    const currentlyFraud = record.campaign?.fraud?.isFraud || false;
    const actionLabel = currentlyFraud ? 'clear fraud flag' : 'mark as fraud';

    const reason = !currentlyFraud
      ? window.prompt('Enter fraud reason / notes:')
      : '';

    if (!currentlyFraud && !reason) {
      return;
    }

    try {
      await adminAPI.markCampaignFraud(record.campaign._id, {
        isFraud: !currentlyFraud,
        reason: reason || null,
      });
      toast.success(
        `Campaign ${currentlyFraud ? 'cleared from fraud' : 'marked as fraud'}`
      );
      fetchFraudHistory();
    } catch (err) {
      console.error('Failed to update campaign fraud status', err);
      toast.error('Failed to update fraud status');
    }
  };

  const handleToggleDonorFraud = async (record) => {
    if (record.type !== 'donor' || !record.donor?._id) return;

    const currentlyFraud = record.donor?.fraud?.isFraud || false;
    const actionLabel = currentlyFraud ? 'clear fraud flag' : 'mark as fraud';

    const reason = !currentlyFraud
      ? window.prompt('Enter fraud reason / notes:')
      : '';

    if (!currentlyFraud && !reason) {
      return;
    }

    try {
      await adminAPI.markDonorFraud(record.donor._id, {
        isFraud: !currentlyFraud,
        reason: reason || null,
      });
      toast.success(
        `Donor ${currentlyFraud ? 'cleared from fraud' : 'marked as fraud'}`
      );
      fetchFraudHistory();
    } catch (err) {
      console.error('Failed to update donor fraud status', err);
      toast.error('Failed to update fraud status');
    }
  };

  const renderRiskChip = (score) => {
    if (score == null) return <span className="text-gray-500">–</span>;
    let bg = 'bg-emerald-100 text-emerald-700';
    if (score >= 70) bg = 'bg-red-100 text-red-700';
    else if (score >= 40) bg = 'bg-amber-100 text-amber-700';

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${bg}`}>
        Risk {Math.round(score)}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Fraud & Suspicious Activity
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Review fraud flags on campaigns and donors, with reasons and
              audit trail.
            </p>
          </div>
        </div>

        {/* Filters row */}
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col md:flex-row md:items-center md:space-x-4 space-y-3 md:space-y-0 mb-6"
        >
          <div className="flex-1">
            <input
              type="text"
              value={filters.search}
              onChange={handleSearchChange}
              placeholder="Search by campaign title, donor name, email or reason..."
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
            />
          </div>

          <select
            value={filters.type}
            onChange={handleTypeChange}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {typeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={filters.sortOrder}
            onChange={handleSortChange}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            Apply
          </button>
        </form>

        {/* Table / list */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {loading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner />
            </div>
          ) : records.length === 0 ? (
            <div className="py-12 text-center text-gray-500 text-sm">
              No fraud history yet. Fraud flags will appear here when campaigns
              or donors are marked suspicious.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Type
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Target
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Reason
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Risk
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Action
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      By / When
                    </th>
                    <th className="px-4 py-2 text-right font-medium text-gray-500">
                      Controls
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {records.map((rec) => {
                    const createdAt = rec.createdAt || rec.flaggedAt;
                    const when = createdAt
                      ? new Date(createdAt).toLocaleString()
                      : '—';

                    const typeLabel =
                      rec.type === 'donor'
                        ? 'Donor'
                        : rec.type === 'campaign'
                        ? 'Campaign'
                        : rec.type || 'Unknown';

                    const targetLabel =
                      rec.type === 'donor'
                        ? rec.donor?.name || rec.donor?.email || 'Unknown donor'
                        : rec.campaign?.title || 'Unknown campaign';

                    const adminName =
                      rec.by?.fullName ||
                      (rec.by
                        ? `${rec.by.firstName || ''} ${rec.by.lastName || ''}`.trim()
                        : '');

                    const risk = rec.riskScore ?? rec.campaignRiskScore ?? rec.donorRiskScore;

                    const isFraud =
                      rec.type === 'donor'
                        ? rec.donor?.fraud?.isFraud
                        : rec.campaign?.fraud?.isFraud;

                    return (
                      <tr
                        key={rec._id}
                        className="hover:bg-gray-50 cursor-pointer"
                        onClick={() => openDetails(rec)}
                      >
                        <td className="px-4 py-3 text-gray-700">{typeLabel}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900 line-clamp-1">
                              {targetLabel}
                            </span>
                            {rec.donor?.email && (
                              <span className="text-xs text-gray-500">
                                {rec.donor.email}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-xs">
                          <span className="line-clamp-2">
                            {rec.reason || rec.notes || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">{renderRiskChip(risk)}</td>
                        <td className="px-4 py-3 text-gray-700">
                          {rec.action || rec.status || 'FLAGGED'}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          <div className="flex flex-col">
                            <span className="text-xs text-gray-500">
                              {when}
                            </span>
                            {adminName && (
                              <span className="text-xs text-gray-400">
                                by {adminName}
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {rec.type === 'campaign' && rec.campaign?._id && (
                            <button
                              onClick={() => handleToggleCampaignFraud(rec)}
                              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                                isFraud
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {isFraud ? 'Clear fraud' : 'Mark fraud'}
                            </button>
                          )}

                          {rec.type === 'donor' && rec.donor?._id && (
                            <button
                              onClick={() => handleToggleDonorFraud(rec)}
                              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                                isFraud
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-red-50 text-red-700 border border-red-200'
                              }`}
                            >
                              {isFraud ? 'Clear fraud' : 'Mark fraud'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {pagination && pagination.pages > 1 && (
            <div className="px-4 py-3 flex items-center justify-between border-t border-gray-100 bg-gray-50 text-xs text-gray-500">
              <span>
                Page {pagination.current} of {pagination.pages} •{' '}
                {pagination.total} records
              </span>
              <div className="space-x-2">
                <button
                  onClick={() => handlePageChange(pagination.current - 1)}
                  disabled={!pagination.hasPrev}
                  className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  onClick={() => handlePageChange(pagination.current + 1)}
                  disabled={!pagination.hasNext}
                  className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Details modal */}
        {modalOpen && selected && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/30"
            onClick={closeDetails}
          >
            <div
              className="bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6 relative"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"
                onClick={closeDetails}
              >
                ✕
              </button>

              <h2 className="text-lg font-semibold text-gray-900 mb-2">
                Fraud Details
              </h2>
              <p className="text-xs text-gray-500 mb-4">
                {selected.type === 'donor'
                  ? 'Donor flagged as suspicious'
                  : 'Campaign flagged as suspicious'}
              </p>

              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Target
                  </div>
                  <div className="mt-1 text-gray-900">
                    {selected.type === 'donor'
                      ? selected.donor?.name ||
                        selected.donor?.email ||
                        'Unknown donor'
                      : selected.campaign?.title || 'Unknown campaign'}
                  </div>
                  {selected.donor?.email && (
                    <div className="text-xs text-gray-500">
                      {selected.donor.email}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Reason
                  </div>
                  <div className="mt-1 text-gray-900 whitespace-pre-line">
                    {selected.reason || selected.notes || '—'}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-gray-500">
                      Risk score
                    </div>
                    <div className="mt-1">
                      {renderRiskChip(
                        selected.riskScore ??
                          selected.campaignRiskScore ??
                          selected.donorRiskScore
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-gray-500">
                      Action
                    </div>
                    <div className="mt-1 text-gray-900">
                      {selected.action || selected.status || 'FLAGGED'}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Admin & timestamp
                  </div>
                  <div className="mt-1 text-gray-900">
                    {selected.by?.fullName ||
                      `${selected.by?.firstName || ''} ${
                        selected.by?.lastName || ''
                      }`.trim() ||
                      'System'}
                  </div>
                  <div className="text-xs text-gray-500">
                    {selected.createdAt || selected.flaggedAt
                      ? new Date(
                          selected.createdAt || selected.flaggedAt
                        ).toLocaleString()
                      : '—'}
                  </div>
                </div>

                {Array.isArray(selected.timeline) &&
                  selected.timeline.length > 0 && (
                    <div className="mt-3">
                      <div className="text-xs font-medium text-gray-500 mb-1">
                        Related audit trail
                      </div>
                      <ul className="space-y-1 max-h-40 overflow-y-auto text-xs">
                        {selected.timeline.map((t) => (
                          <li
                            key={t._id || `${t.action}-${t.createdAt}`}
                            className="flex items-start space-x-2"
                          >
                            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-gray-400" />
                            <div>
                              <div className="text-gray-800">
                                {t.action || t.status}
                              </div>
                              <div className="text-gray-500">
                                {t.notes}
                                {t.createdAt && (
                                  <>
                                    {' '}
                                    •{' '}
                                    {new Date(
                                      t.createdAt
                                    ).toLocaleString()}
                                  </>
                                )}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminFraudHistory;
