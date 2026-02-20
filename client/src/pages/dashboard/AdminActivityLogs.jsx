import React, { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import LoadingSpinner from '../../components/LoadingSpinner';
import toast from 'react-hot-toast';

const actionTypes = [
  { value: 'all', label: 'All actions' },
  { value: 'CAMPAIGN_VERIFY', label: 'Campaign verification' },
  { value: 'CAMPAIGN_FRAUD', label: 'Campaign fraud / clear' },
  { value: 'DONOR_FRAUD', label: 'Donor fraud / clear' },
  { value: 'USER_ROLE', label: 'User role changes' },
  { value: 'EXPORT', label: 'Exports & reports' },
];

const AdminActivityLogs = () => {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    search: '',
    type: 'all',
    page: 1,
  });
  const [selected, setSelected] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const fetchLogs = async (override = {}) => {
    try {
      setLoading(true);
      const params = {
        page: override.page || filters.page,
        search: override.search ?? filters.search,
        type: override.type || filters.type,
        limit: 15,
      };

      const { data } = await adminAPI.getAdminLogs(params);

      setLogs(data?.data?.items || data?.data?.logs || []);
      setPagination(data?.data?.pagination || null);
      setFilters((prev) => ({ ...prev, ...params }));
    } catch (err) {
      console.error('Failed to load admin logs', err);
      toast.error('Failed to load admin activity');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setFilters((prev) => ({ ...prev, search: value, page: 1 }));
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchLogs({ page: 1 });
  };

  const handleTypeChange = (e) => {
    fetchLogs({ type: e.target.value, page: 1 });
  };

  const handlePageChange = (newPage) => {
    if (!pagination) return;
    if (newPage < 1 || newPage > pagination.pages) return;
    fetchLogs({ page: newPage });
  };

  const openDetails = (log) => {
    setSelected(log);
    setModalOpen(true);
  };

  const closeDetails = () => {
    setModalOpen(false);
    setSelected(null);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Admin Activity Log
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Full audit of all admin actions: approvals, fraud flags, exports,
              and changes.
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
              placeholder="Search by admin, target, action or notes..."
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
            />
          </div>

          <select
            value={filters.type}
            onChange={handleTypeChange}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {actionTypes.map((opt) => (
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

        {/* Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {loading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner />
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-gray-500 text-sm">
              No admin actions logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Action
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Admin
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Target
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Notes
                    </th>
                    <th className="px-4 py-2 text-left font-medium text-gray-500">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {logs.map((log) => {
                    const date = log.createdAt
                      ? new Date(log.createdAt).toLocaleString()
                      : '—';

                    const adminName =
                      log.admin?.fullName ||
                      `${log.admin?.firstName || ''} ${
                        log.admin?.lastName || ''
                      }`.trim() ||
                      'Unknown admin';

                    const targetLabel =
                      log.targetType === 'campaign'
                        ? log.campaign?.title || 'Campaign'
                        : log.targetType === 'user'
                        ? log.user?.email || 'User'
                        : log.targetType === 'donor'
                        ? log.donor?.email || 'Donor'
                        : log.target || '—';

                    return (
                      <tr
                        key={log._id}
                        className="hover:bg-gray-50 cursor-pointer"
                        onClick={() => openDetails(log)}
                      >
                        <td className="px-4 py-3 text-gray-900 font-medium">
                          {log.action || log.type}
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          <div className="flex flex-col">
                            <span>{adminName}</span>
                            {log.admin?.email && (
                              <span className="text-xs text-gray-500">
                                {log.admin.email}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-xs">
                          <div className="flex flex-col">
                            <span className="line-clamp-1">{targetLabel}</span>
                            {log.targetId && (
                              <span className="text-xs text-gray-400">
                                #{log.targetId}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-xs">
                          <span className="line-clamp-2">
                            {log.notes || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{date}</td>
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
                Action details
              </h2>
              <p className="text-xs text-gray-500 mb-4">
                Full audit entry for this admin action.
              </p>

              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Action
                  </div>
                  <div className="mt-1 text-gray-900">
                    {selected.action || selected.type}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Admin
                  </div>
                  <div className="mt-1 text-gray-900">
                    {selected.admin?.fullName ||
                      `${selected.admin?.firstName || ''} ${
                        selected.admin?.lastName || ''
                      }`.trim() ||
                      'Unknown admin'}
                  </div>
                  {selected.admin?.email && (
                    <div className="text-xs text-gray-500">
                      {selected.admin.email}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Target
                  </div>
                  <div className="mt-1 text-gray-900">
                    {selected.target ||
                      selected.campaign?.title ||
                      selected.user?.email ||
                      selected.donor?.email ||
                      '—'}
                  </div>
                  {selected.targetId && (
                    <div className="text-xs text-gray-500">
                      ID: {selected.targetId}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Notes
                  </div>
                  <div className="mt-1 text-gray-900 whitespace-pre-line">
                    {selected.notes || '—'}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-gray-500">
                    Timestamp
                  </div>
                  <div className="mt-1 text-gray-900">
                    {selected.createdAt
                      ? new Date(selected.createdAt).toLocaleString()
                      : '—'}
                  </div>
                </div>

                {selected.meta && (
                  <div>
                    <div className="text-xs font-medium text-gray-500 mb-1">
                      Extra data (meta)
                    </div>
                    <pre className="bg-gray-50 rounded-xl p-3 text-xs text-gray-700 max-h-40 overflow-auto">
                      {JSON.stringify(selected.meta, null, 2)}
                    </pre>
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

export default AdminActivityLogs;
