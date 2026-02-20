import React, { useEffect, useState, useCallback } from 'react';
import { campaignsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/LoadingSpinner';
import CreatorWalletCard from '../../components/wallet/CreatorWalletCard';
import WithdrawRequestModal from '../../components/wallet/WithdrawRequestModal';
import WithdrawalHistory from '../../components/wallet/WithdrawalHistory';
import { withdrawAPI } from '../../services/withdrawAPI'; // <- fixed path
import { useSocket } from '../../context/SocketContext'; // optional: only used if provider exists

const CreatorDashboard = () => {
  const { user } = useAuth();
  const { socket, joinDashboard, leaveDashboard } = (() => {
    try {
      return useSocket();
    } catch (e) {
      return {}; // socket not available in this app (safe fallback)
    }
  })();

  const [wallet, setWallet] = useState({
    balance: 0,
    totalWithdrawn: 0,
    bankDetails: null,
  });
  const [withdrawals, setWithdrawals] = useState([]);
  const [openModal, setOpenModal] = useState(false);

  const [overview, setOverview] = useState({
    totalCampaigns: 0,
    activeCampaigns: 0,
    completedCampaigns: 0,
    totalRaised: 0,
    totalDonors: 0,
  });

  const [monthly, setMonthly] = useState([]);
  const [loading, setLoading] = useState(true);
  const [chartError, setChartError] = useState(null);

  // load creator analytics (campaigns) and wallet + withdrawal history
  const loadCreatorStats = useCallback(async () => {
    try {
      setLoading(true);

      const [overviewRes, monthlyRes] = await Promise.all([
        campaignsAPI.getCreatorOverviewStats(),
        campaignsAPI.getCreatorMonthlyRevenue(),
      ]);

      const o = overviewRes?.data?.data || {};
      setOverview({
        totalCampaigns: o.totalCampaigns || 0,
        activeCampaigns: o.activeCampaigns || 0,
        completedCampaigns: o.completedCampaigns || 0,
        totalRaised: o.totalRaised || 0,
        totalDonors: o.totalDonors || 0,
      });

      const apiMonthly = monthlyRes?.data?.data || {};
      const totals = Array.isArray(apiMonthly.totals) ? apiMonthly.totals : [];

      const months = [
        'Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'
      ];

      const normalized = months.map((label, index) => {
        const entry = totals.find((item) => Number(item.month) === index + 1);
        return {
          month: label,
          totalRevenue: entry?.totalAmount || 0,
          donationCount: entry?.count || 0,
        };
      });

      setMonthly(normalized);
    } catch (err) {
      console.error('Creator dashboard stats failed:', err);
      setChartError('Unable to load full analytics. Showing limited data.');
      if (!monthly.length) {
        setMonthly(
          ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map(label => ({
            month: label, totalRevenue: 0, donationCount: 0
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWalletAndWithdrawals = useCallback(async () => {
    try {
      const [walletRes, myWithdrawalsRes] = await Promise.all([
        withdrawAPI.getCreatorBalance(),
        withdrawAPI.getMyWithdrawals(),
      ]);
      const wt = walletRes?.data?.data || walletRes?.data || {};
      const wList = myWithdrawalsRes?.data?.data || myWithdrawalsRes?.data || [];

      setWallet({
        balance: wt.balance || 0,
        totalWithdrawn: wt.totalWithdrawn || 0,
        bankDetails: wt.bankDetails || null,
      });
      setWithdrawals(Array.isArray(wList) ? wList : []);
    } catch (err) {
      console.error('Failed to load wallet/withdrawals:', err);
      // keep previous state silently
    }
  }, []);

  useEffect(() => {
    loadCreatorStats();
    loadWalletAndWithdrawals();

    // join dashboard room for realtime wallet/withdrawal updates (if socket present)
    if (socket && typeof joinDashboard === 'function') {
      try {
        joinDashboard();
      } catch (e) {
        try { socket.emit?.('join-dashboard'); } catch (_) {}
      }
    } else if (socket) {
      try { socket.emit?.('join-dashboard'); } catch (e) {}
    }

    // listen for external events that should refresh wallet/withdrawals
    if (socket && typeof socket.on === 'function') {
      const refreshHandler = () => {
        loadWalletAndWithdrawals();
      };
      socket.on('withdrawal:approved', refreshHandler);
      socket.on('withdrawal:rejected', refreshHandler);
      socket.on('wallet:update', refreshHandler);

      return () => {
        try {
          socket.off('withdrawal:approved', refreshHandler);
          socket.off('withdrawal:rejected', refreshHandler);
          socket.off('wallet:update', refreshHandler);
        } catch (e) {}
        if (socket && typeof leaveDashboard === 'function') {
          try { leaveDashboard(); } catch (e) {}
        } else {
          try { socket.emit?.('leave-dashboard'); } catch (e) {}
        }
      };
    }

    // if no socket or no on/off, just return a cleanup that leaves dashboard room
    return () => {
      if (socket) {
        try { socket.emit?.('leave-dashboard'); } catch (e) {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, joinDashboard, leaveDashboard, loadCreatorStats, loadWalletAndWithdrawals]);

  // Refresh data after a successful withdrawal request
  const onRequestSuccess = async () => {
    await loadWalletAndWithdrawals();
    setOpenModal(false);
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount || 0);

  const maxRevenue =
    monthly.length > 0 ? Math.max(...monthly.map((m) => m.totalRevenue || 0), 1) : 1;

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingSpinner size="lg" text="Loading your creator analytics..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-text-primary">
            Creator Dashboard
          </h2>
          <p className="text-sm text-text-secondary">
            Track your campaigns, donations, and fundraising performance.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 bg-primary-50 text-primary-700 px-3 py-1.5 rounded-full text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span>
            Logged in as <span className="font-semibold">{user?.firstName}</span> ({user?.role})
          </span>
        </div>
      </header>

      {/* Top Stats + Wallet */}
      <section className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-1">
            <p className="text-xs uppercase tracking-wide text-text-secondary">Total Campaigns</p>
            <p className="text-2xl font-bold text-text-primary">{overview.totalCampaigns}</p>
            <p className="text-[11px] text-text-secondary">All campaigns you have created.</p>
          </div>

          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-1">
            <p className="text-xs uppercase tracking-wide text-text-secondary">Active Campaigns</p>
            <p className="text-2xl font-bold text-primary-600">{overview.activeCampaigns}</p>
            <p className="text-[11px] text-text-secondary">Currently accepting donations.</p>
          </div>

          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-1">
            <p className="text-xs uppercase tracking-wide text-text-secondary">Total Raised</p>
            <p className="text-2xl font-bold text-emerald-600">{formatCurrency(overview.totalRaised)}</p>
            <p className="text-[11px] text-text-secondary">Across your active and completed campaigns.</p>
          </div>

          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-1">
            <p className="text-xs uppercase tracking-wide text-text-secondary">Total Donors</p>
            <p className="text-2xl font-bold text-secondary-600">{overview.totalDonors}</p>
            <p className="text-[11px] text-text-secondary">Unique supporters who backed your work.</p>
          </div>
        </div>

        {/* Wallet card on the right (or below on small screens) */}
        <div className="lg:col-span-1">
          <CreatorWalletCard
            balance={wallet.balance}
            totalWithdrawn={wallet.totalWithdrawn}
            onWithdrawClick={() => setOpenModal(true)}
          />
        </div>
      </section>

      {/* Monthly Revenue Chart */}
      <section className="bg-white rounded-card shadow-soft p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base md:text-lg font-semibold text-text-primary">Monthly Revenue (Creator Analytics)</h3>
            <p className="text-xs text-text-secondary">Real-time donations credited to your campaigns, grouped by month.</p>
          </div>
          {chartError && <span className="text-[11px] text-red-500">{chartError}</span>}
        </div>

        <div className="mt-2">
          <div className="h-52 flex items-end gap-2 border-b border-gray-100 pb-4">
            {monthly.map((m) => {
              const heightPercent = (m.totalRevenue / maxRevenue) * 100;
              return (
                <div key={m.month} className="flex-1 flex flex-col items-center justify-end gap-1">
                  <div className="w-full max-w-[20px] rounded-full bg-primary-100 relative group" style={{ height: `${Math.max(heightPercent, 4)}%` }}>
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] px-2 py-0.5 rounded-full opacity-0 group-hover:opacity-100 transition">
                      {formatCurrency(m.totalRevenue)}
                    </div>
                  </div>
                  <span className="text-[10px] text-text-secondary">{m.month}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] text-text-secondary">
          <span>Peak month: <strong>{monthly.reduce((acc, cur) => cur.totalRevenue > acc.totalRevenue ? cur : acc, { month: '—', totalRevenue: 0 }).month || '—'}</strong></span>
          <span>Total this year: <strong>{formatCurrency(monthly.reduce((sum, m) => sum + (m.totalRevenue || 0), 0))}</strong></span>
        </div>
      </section>

      {/* Withdrawal History */}
      <section className="grid grid-cols-1 gap-4">
        <WithdrawalHistory withdrawals={withdrawals} />
      </section>

      {/* Withdraw modal */}
      <WithdrawRequestModal
        open={openModal}
        onClose={() => setOpenModal(false)}
        balance={wallet.balance}
        bankDetails={wallet.bankDetails}
        onSuccess={onRequestSuccess} // modal should call this after successful submission
      />
    </div>
  );
};

export default CreatorDashboard;
