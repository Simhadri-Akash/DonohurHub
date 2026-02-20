// client/src/pages/dashboard/AdminDashboard.jsx
import React, { useEffect, useState } from "react";
import { adminAPI, campaignsAPI } from "../../services/api";
import LoadingSpinner from "../../components/LoadingSpinner";
import { useSocket } from "../../context/SocketContext";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";

const ADMIN_CATEGORIES = [
  "Education",
  "Healthcare",
  "Clean Water",
  "Environment",
  "Disaster Relief",
  "Community Development",
  "Animal Welfare",
  "Arts & Culture",
  "Technology",
  "Other",
];

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [fraudCampaigns, setFraudCampaigns] = useState([]);
  const [fraudDonors, setFraudDonors] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [fraudLoading, setFraudLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(true);

  // Pending campaigns
  const [pendingCampaigns, setPendingCampaigns] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [pendingFilters, setPendingFilters] = useState({
    search: "",
    category: "",
    sort: "recent", // recent | oldest
  });

  // Modals
  const [verifyModal, setVerifyModal] = useState({
    open: false,
    campaign: null,
    status: "approved",
    notes: "",
  });

  const [fraudModal, setFraudModal] = useState({
    open: false,
    campaign: null,
    reason: "",
  });

  const [auditModal, setAuditModal] = useState({
    open: false,
    campaign: null,
    logs: [],
    loading: false,
  });

  // Notifications panel
  const { socket, onlineUsers } = useSocket();
  const [notifications, setNotifications] = useState([]);

  // ===========================
  // Helpers
  // ===========================
  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  const formatDateTime = (dateStr) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return d.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // ===========================
  // Load main dashboard + analytics + fraud + logs
  // ===========================
  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await adminAPI.getDashboard();
        setData(res.data.data);
      } catch (err) {
        console.error("Failed to load admin dashboard:", err);
      } finally {
        setLoading(false);
      }
    };

    const fetchAnalytics = async () => {
      try {
        const res = await adminAPI.getAnalytics({ period: 30 });
        setAnalytics(res.data.data);
      } catch (err) {
        console.error("Failed to load admin analytics:", err);
      } finally {
        setAnalyticsLoading(false);
      }
    };

    const fetchFraud = async () => {
      try {
        const [fraudCampaignRes, fraudDonorRes] = await Promise.all([
          adminAPI.getFraudCampaigns({ page: 1, limit: 10 }),
          adminAPI.getFraudDonors({ page: 1, limit: 10 }),
        ]);

        setFraudCampaigns(fraudCampaignRes.data.data.campaigns || []);
        setFraudDonors(fraudDonorRes.data.data.users || []);
      } catch (err) {
        console.error("Failed to load fraud data:", err);
      } finally {
        setFraudLoading(false);
      }
    };

    const fetchLogs = async () => {
      try {
        const res = await adminAPI.getActivityLogs({ limit: 50 });
        setActivityLogs(res.data.data || []);
      } catch (err) {
        console.error("Failed to load admin activity logs:", err);
      } finally {
        setLogsLoading(false);
      }
    };

    fetchDashboard();
    fetchAnalytics();
    fetchFraud();
    fetchLogs();
  }, []);

  // ===========================
  // Load pending campaigns with filters
  // ===========================
  const loadPendingCampaigns = async () => {
    try {
      setPendingLoading(true);

      const params = {
        page: 1,
        limit: 5,
      };

      if (pendingFilters.search) params.search = pendingFilters.search;
      if (pendingFilters.category) params.category = pendingFilters.category;

      if (pendingFilters.sort === "recent") {
        params.sortBy = "createdAt";
        params.sortOrder = "desc";
      } else {
        params.sortBy = "createdAt";
        params.sortOrder = "asc";
      }

      const res = await adminAPI.getPendingCampaigns(params);
      setPendingCampaigns(res.data.data.campaigns || []);
    } catch (err) {
      console.error("Failed to load pending campaigns:", err);
    } finally {
      setPendingLoading(false);
    }
  };

  useEffect(() => {
    loadPendingCampaigns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFilters]);

  // ===========================
  // Socket notifications
  // ===========================
  useEffect(() => {
    if (!socket) return;

    const handleAdminAlert = (payload) => {
      const item = {
        id: Date.now() + Math.random(),
        type: payload.type || "admin-alert",
        message: payload.message || "Admin alert",
        createdAt: new Date().toISOString(),
      };

      setNotifications((prev) => [item, ...prev].slice(0, 50));
    };

    const handleNotification = (payload) => {
      const item = {
        id: Date.now() + Math.random(),
        type: payload.type || "notification",
        message: payload.message || "Notification",
        createdAt: new Date().toISOString(),
      };

      setNotifications((prev) => [item, ...prev].slice(0, 50));
    };

    socket.on("admin-alert", handleAdminAlert);
    socket.on("notification", handleNotification);

    return () => {
      socket.off("admin-alert", handleAdminAlert);
      socket.off("notification", handleNotification);
    };
  }, [socket]);

  // ===========================
  // Verify / Reject campaign
  // ===========================
  const openVerifyModal = (campaign, status) => {
    setVerifyModal({
      open: true,
      campaign,
      status,
      notes: "",
    });
  };

  const handleVerifySubmit = async () => {
    if (!verifyModal.campaign) return;
    try {
      await campaignsAPI.verify(verifyModal.campaign._id, {
        status: verifyModal.status, // "approved" or "rejected"
        notes: verifyModal.notes,
      });

      toast.success(
        `Campaign ${
          verifyModal.status === "approved" ? "approved" : "rejected"
        } successfully`
      );

      setVerifyModal({
        open: false,
        campaign: null,
        status: "approved",
        notes: "",
      });

      await loadPendingCampaigns();
    } catch (err) {
      console.error("Verify campaign failed:", err);
    }
  };

  // ===========================
  // Fraud flag toggle
  // ===========================
  const openFraudModal = (campaign) => {
    setFraudModal({
      open: true,
      campaign,
      reason: campaign?.fraud?.reason || "",
    });
  };

  // Mark a donor as fraud from Recent Users
  const handleMarkDonorFraud = async (user) => {
    const reason = window.prompt(
      `Why do you want to mark "${user.email}" as fraud/suspicious?`
    );

    if (!reason || !reason.trim()) return;

    try {
      await adminAPI.markDonorFraud(user._id, {
        isFraud: true,
        reason: reason.trim(),
        riskScore: user.fraud?.riskScore || 80,
      });

      toast.success("Donor marked as fraud");

      // refresh fraud donors list
      const res = await adminAPI.getFraudDonors({ page: 1, limit: 10 });
      setFraudDonors(res.data.data.users || []);
    } catch (err) {
      console.error("Failed to mark donor fraud:", err);
      toast.error("Failed to mark donor as fraud");
    }
  };

  // 🚨 New: Mark a creator as fraud (used from campaigns)
  const handleMarkCreatorFraud = async (creator) => {
    if (!creator?._id) {
      toast.error("Creator details not available");
      return;
    }

    const reason = window.prompt(
      `Why do you want to mark campaign creator "${creator.email}" as fraud/suspicious?`
    );

    if (!reason || !reason.trim()) return;

    try {
      await adminAPI.markDonorFraud(creator._id, {
        isFraud: true,
        reason: reason.trim(),
        riskScore: creator.fraud?.riskScore || 80,
      });

      toast.success("Creator marked as fraud");

      // refresh fraud donors list (creators are also users)
      const res = await adminAPI.getFraudDonors({ page: 1, limit: 10 });
      setFraudDonors(res.data.data.users || []);
    } catch (err) {
      console.error("Failed to mark creator fraud:", err);
      toast.error("Failed to mark creator as fraud");
    }
  };

  const handleFraudSubmit = async () => {
    if (!fraudModal.campaign) return;
    try {
      await campaignsAPI.toggleFraud(
        fraudModal.campaign._id,
        fraudModal.reason
      );

      toast.success(
        fraudModal.campaign?.fraud?.isFraud
          ? "Fraud flag removed"
          : "Campaign flagged as fraud"
      );

      setFraudModal({
        open: false,
        campaign: null,
        reason: "",
      });

      await loadPendingCampaigns();
    } catch (err) {
      console.error("Fraud flag failed:", err);
    }
  };

  // ===========================
  // Audit trail modal
  // ===========================
  const openAuditModal = async (campaign) => {
    setAuditModal((prev) => ({
      ...prev,
      open: true,
      campaign,
      logs: [],
      loading: true,
    }));

    try {
      const res = await campaignsAPI.getAuditTrail(campaign._id);
      setAuditModal((prev) => ({
        ...prev,
        logs: res.data.data || [],
        loading: false,
      }));
    } catch (err) {
      console.error("Failed to load audit trail:", err);
      setAuditModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const closeAuditModal = () => {
    setAuditModal({
      open: false,
      campaign: null,
      logs: [],
      loading: false,
    });
  };

  // ===========================
  // Export to CSV/Excel
  // ===========================
  const handleExport = async (type) => {
    try {
      let res;
      if (type === "users") {
        res = await adminAPI.exportUsers();
      } else {
        res = await adminAPI.exportDonations();
      }

      const blob = new Blob([res.data], {
        type: "text/csv;charset=utf-8;",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;

      const filename =
        type === "users" ? "donorhub_users.csv" : "donorhub_donations.csv";
      link.setAttribute("download", filename);

      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(
        type === "users"
          ? "Users export started"
          : "Donations export started"
      );
    } catch (err) {
      console.error("Export failed:", err);
      toast.error("Export failed");
    }
  };

  // ===========================
  // Loading / no data states
  // ===========================
  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-bg-soft-blue">
        <LoadingSpinner size="lg" text="Loading admin dashboard..." />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-bg-soft-blue">
        <div className="bg-white rounded-card shadow-soft p-6 text-center max-w-md">
          <h2 className="text-xl font-semibold text-text-primary mb-2">
            Unable to load admin data
          </h2>
          <p className="text-text-secondary text-sm">
            Please refresh the page, or check your server logs for
            /api/admin/dashboard.
          </p>
        </div>
      </div>
    );
  }

  const { overview, growth, recent } = data;
  const advanced = analytics?.advanced || {};
  const donorRetention = advanced.donorRetention;
  const heatmap = advanced.heatmap || [];
  const anomalies = advanced.anomalies || [];

  const handleToggleDonorFraud = async (donor) => {
    const currentlyFraud = donor.fraud?.isFraud;
    const reason = !currentlyFraud
      ? window.prompt(
          `Enter reason for marking ${donor.firstName} ${donor.lastName} as fraud/suspicious:`
        )
      : "Cleared fraud status by admin";

    if (!currentlyFraud && !reason) {
      return;
    }

    try {
      await adminAPI.markDonorFraud(donor._id, {
        isFraud: !currentlyFraud,
        reason,
        riskScore: donor.fraud?.riskScore || 80, // default high risk
      });

      // Refresh fraud donors list
      const res = await adminAPI.getFraudDonors({ page: 1, limit: 10 });
      setFraudDonors(res.data.data.users || []);
    } catch (err) {
      console.error("Failed to update donor fraud status:", err);
    }
  };

  // ===========================
  // Main JSX
  // ===========================
  return (
    <main className="min-h-[60vh] bg-bg-soft-blue py-8">
      <div className="container-custom space-y-6">
        {/* Header + export + online users */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-text-primary">
              Admin Dashboard
            </h1>
            <p className="text-sm text-text-secondary">
              Platform-wide overview of users, campaigns, and donations.
            </p>
            <p className="text-xs text-emerald-700 mt-1">
              Live online users:{" "}
              <span className="font-semibold">{onlineUsers}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleExport("users")}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 transition"
            >
              Export Users
            </button>
            <button
              onClick={() => handleExport("donations")}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-green-50 text-green-700 hover:bg-green-100 transition"
            >
              Export Donations
            </button>
          </div>
        </header>

        {/* Top Overview Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Revenue */}
          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary-600 uppercase">
                Total Payments
              </span>
              <span className="w-8 h-8 rounded-full bg-primary-50 flex items-center justify-center text-primary-600">
                <i className="fas fa-rupee-sign text-sm" />
              </span>
            </div>
            <p className="text-2xl font-bold text-text-primary">
              {formatCurrency(overview.totalRevenue)}
            </p>
            <p className="text-xs text-text-secondary">
              Revenue from all completed donations.
            </p>
          </div>

          {/* Total Donations */}
          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary-600 uppercase">
                Total Donations
              </span>
              <span className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center text-green-600">
                <i className="fas fa-donate text-sm" />
              </span>
            </div>
            <p className="text-2xl font-bold text-text-primary">
              {overview.totalDonations?.toLocaleString("en-IN") || 0}
            </p>
            <p className="text-xs text-text-secondary">
              Number of successful donations.
            </p>
          </div>

          {/* Total Users */}
          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary-600 uppercase">
                Total Users
              </span>
              <span className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <i className="fas fa-users text-sm" />
              </span>
            </div>
            <p className="text-2xl font-bold text-text-primary">
              {overview.totalUsers?.toLocaleString("en-IN") || 0}
            </p>
            <p className="text-xs text-text-secondary">
              Donors, creators, and admins.
            </p>
          </div>

          {/* Total Campaigns */}
          <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary-600 uppercase">
                Total Campaigns
              </span>
              <span className="w-8 h-8 rounded-full bg-orange-50 flex items-center justify-center text-orange-500">
                <i className="fas fa-bullhorn text-sm" />
              </span>
            </div>
            <p className="text-2xl font-bold text-text-primary">
              {overview.totalCampaigns?.toLocaleString("en-IN") || 0}
            </p>
            <p className="text-xs text-text-secondary">
              Across all categories.
            </p>
          </div>
        </section>

        {/* Campaign Status & Growth Row */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Campaign status cards */}
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-card shadow-soft p-4">
              <p className="text-xs text-text-secondary uppercase mb-1">
                Pending Campaigns
              </p>
              <p className="text-2xl font-bold text-amber-600">
                {overview.pendingCampaigns || 0}
              </p>
              <p className="text-xs text-text-secondary">
                Waiting for admin review.
              </p>
            </div>
            <div className="bg-white rounded-card shadow-soft p-4">
              <p className="text-xs text-text-secondary uppercase mb-1">
                Active Campaigns
              </p>
              <p className="text-2xl font-bold text-green-600">
                {overview.activeCampaigns || 0}
              </p>
              <p className="text-xs text-text-secondary">
                Currently fundraising.
              </p>
            </div>
            <div className="bg-white rounded-card shadow-soft p-4">
              <p className="text-xs text-text-secondary uppercase mb-1">
                Completed Campaigns
              </p>
              <p className="text-2xl font-bold text-primary-600">
                {overview.completedCampaigns || 0}
              </p>
              <p className="text-xs text-text-secondary">
                Fully completed / closed.
              </p>
            </div>
          </div>

          {/* Growth this month */}
          <div className="bg-white rounded-card shadow-soft p-4 space-y-3">
            <p className="text-xs font-semibold text-primary-600 uppercase mb-1">
              This Month
            </p>

            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">New Users</span>
              <span className="font-semibold text-text-primary">
                {growth.newUsersThisMonth || 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">New Campaigns</span>
              <span className="font-semibold text-text-primary">
                {growth.newCampaignsThisMonth || 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">New Donations</span>
              <span className="font-semibold text-text-primary">
                {growth.newDonationsThisMonth || 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-text-secondary">Revenue This Month</span>
              <span className="font-semibold text-primary-600">
                {formatCurrency(growth.revenueThisMonth)}
              </span>
            </div>
          </div>
        </section>

        {/* Pending Campaigns Review + Notifications */}
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Pending campaigns */}
          <div className="xl:col-span-2 bg-white rounded-card shadow-soft p-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  Pending Campaigns Review
                </h3>
                <p className="text-xs text-text-secondary">
                  Approve / reject campaigns and manage fraud flags.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Search title / creator email"
                  className="border border-gray-200 rounded-full px-3 py-1 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  value={pendingFilters.search}
                  onChange={(e) =>
                    setPendingFilters((f) => ({
                      ...f,
                      search: e.target.value,
                    }))
                  }
                />
                <select
                  className="border border-gray-200 rounded-full px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  value={pendingFilters.category}
                  onChange={(e) =>
                    setPendingFilters((f) => ({
                      ...f,
                      category: e.target.value,
                    }))
                  }
                >
                  <option value="">All categories</option>
                  {ADMIN_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  className="border border-gray-200 rounded-full px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  value={pendingFilters.sort}
                  onChange={(e) =>
                    setPendingFilters((f) => ({
                      ...f,
                      sort: e.target.value,
                    }))
                  }
                >
                  <option value="recent">Most recent</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </div>
            </div>

            {pendingLoading ? (
              <div className="py-6 flex justify-center">
                <LoadingSpinner size="md" text="Loading pending campaigns..." />
              </div>
            ) : pendingCampaigns.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No pending campaigns found with current filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="bg-gray-50 text-[11px] uppercase text-text-secondary">
                      <th className="px-3 py-2 text-left">Title</th>
                      <th className="px-3 py-2 text-left">Creator</th>
                      <th className="px-3 py-2 text-left">Category</th>
                      <th className="px-3 py-2 text-left">Target</th>
                      <th className="px-3 py-2 text-left">Created</th>
                      <th className="px-3 py-2 text-left">Fraud</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingCampaigns.map((c) => (
                      <tr
                        key={c._id}
                        className="border-b border-gray-100 last:border-0"
                      >
                        <td className="px-3 py-2 align-top">
                          <p className="font-medium text-text-primary line-clamp-2">
                            {c.title}
                          </p>
                        </td>
                        <td className="px-3 py-2 align-top text-[11px] text-text-secondary">
                          {c.creatorId
                            ? `${c.creatorId.firstName} ${c.creatorId.lastName}`
                            : "-"}
                          <br />
                          <span className="text-[10px]">
                            {c.creatorId?.email}
                          </span>
                        </td>
                        <td className="px-3 py-2 align-top text-[11px] text-text-secondary">
                          {c.category}
                        </td>
                        <td className="px-3 py-2 align-top text-[11px] text-text-secondary">
                          {formatCurrency(c.targetAmount)}
                        </td>
                        <td className="px-3 py-2 align-top text-[11px] text-text-secondary">
                          {formatDateTime(c.createdAt)}
                        </td>
                        <td className="px-3 py-2 align-top text-[11px]">
                          {c.fraud?.isFraud ? (
                            <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 font-semibold">
                              Fraud
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                              Clean
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 align-top text-right">
                          <div className="flex flex-col gap-1 items-end">
                            <button
                              onClick={() => openVerifyModal(c, "approved")}
                              className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => openVerifyModal(c, "rejected")}
                              className="px-2 py-0.5 rounded-full text-[11px] bg-amber-50 text-amber-700 hover:bg-amber-100"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() => openFraudModal(c)}
                              className="px-2 py-0.5 rounded-full text-[11px] bg-red-50 text-red-700 hover:bg-red-100"
                            >
                              {c.fraud?.isFraud ? "Remove Fraud" : "Mark Fraud"}
                            </button>
                            <button
                              onClick={() => openAuditModal(c)}
                              className="px-2 py-0.5 rounded-full text-[11px] bg-gray-50 text-gray-700 hover:bg-gray-100"
                            >
                              Audit Trail
                            </button>

                            {/* 🆕 Mark creator as fraud from pending campaigns */}
                            {c.creatorId && (
                              <button
                                onClick={() =>
                                  handleMarkCreatorFraud(c.creatorId)
                                }
                                className="px-2 py-0.5 rounded-full text-[11px] border border-red-200 text-red-600 hover:bg-red-50"
                              >
                                Mark Creator Fraud
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Notifications panel */}
          <div className="bg-white rounded-card shadow-soft p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-text-primary">
                Admin Alerts & Notifications
              </h3>
            <span className="text-[11px] text-text-secondary">
                {notifications.length} items
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {notifications.length === 0 ? (
                <p className="text-xs text-text-secondary">
                  No notifications yet. Fraud alerts, suspicious activity, and
                  verification events will appear here.
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="border border-gray-100 rounded-lg px-3 py-2 text-xs"
                  >
                    <p className="font-medium text-text-primary mb-1">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-text-secondary flex justify-between">
                      <span>{n.type}</span>
                      <span>{formatDateTime(n.createdAt)}</span>
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Recent Activity (users, campaigns, donations) */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent users */}
          <div className="bg-white rounded-card shadow-soft p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Recent Users
            </h3>
            <ul className="space-y-2 text-xs">
              {recent.users?.length ? (
                recent.users.map((user) => (
                  <div
                    key={user._id}
                    className="flex items-center justify-between py-2 border-b last:border-b-0 border-gray-50"
                  >
                    <div>
                      <p className="text-xs font-medium text-text-primary">
                        {user.firstName} {user.lastName}
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        {user.email}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-600 capitalize">
                        {user.role}
                      </span>

                      {user.role === "donor" && (
                        <button
                          onClick={() => handleMarkDonorFraud(user)}
                          className="px-2 py-1 rounded-full text-[10px] font-semibold border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          Mark fraud
                        </button>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-text-secondary text-xs">
                  No recent users found.
                </p>
              )}
            </ul>
          </div>

          {/* Recent campaigns */}
          <div className="bg-white rounded-card shadow-soft p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Recent Campaigns
            </h3>
            <ul className="space-y-2 text-xs">
              {recent.campaigns?.length ? (
                recent.campaigns.map((c) => (
                  <li
                    key={c._id}
                    className="border-b last:border-b-0 border-gray-100 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-text-primary line-clamp-1">
                          {c.title}
                        </p>
                        <p className="text-[11px] text-text-secondary">
                          By {c.creatorId?.firstName} {c.creatorId?.lastName} •{" "}
                          <span className="font-semibold">{c.status}</span>
                        </p>
                      </div>

                      {/* 🆕 Mark creator as fraud from recent campaigns */}
                      {c.creatorId && (
                        <button
                          onClick={() => handleMarkCreatorFraud(c.creatorId)}
                          className="px-2 py-1 rounded-full text-[10px] font-semibold border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          Mark creator fraud
                        </button>
                      )}
                    </div>
                  </li>
                ))
              ) : (
                <p className="text-text-secondary text-xs">
                  No recent campaigns found.
                </p>
              )}
            </ul>
          </div>

          {/* Recent donations */}
          <div className="bg-white rounded-card shadow-soft p-4">
            <h3 className="text-sm font-semibold text-text-primary mb-3">
              Recent Donations
            </h3>
            <ul className="space-y-2 text-xs">
              {recent.donations?.length ? (
                recent.donations.map((d) => (
                  <li
                    key={d._id}
                    className="border-b last:border-b-0 border-gray-100 py-2"
                  >
                    <p className="font-medium text-text-primary">
                      {formatCurrency(d.amount)}{" "}
                      <span className="text-[11px] text-text-secondary">
                        to {d.campaignId?.title}
                      </span>
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      {d.donorId
                        ? `${d.donorId.firstName} ${d.donorId.lastName}`
                        : "Anonymous"}
                    </p>
                  </li>
                ))
              ) : (
                <p className="text-text-secondary text-xs">
                  No recent donations found.
                </p>
              )}
            </ul>
          </div>
        </section>

        {/* Analytics placeholder (you can add charts later) */}
        <section className="bg-white rounded-card shadow-soft p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-text-primary">
              Monthly Revenue Trend (last 12 points)
            </h3>
            {analyticsLoading && (
              <span className="text-[11px] text-text-secondary">
                Loading analytics...
              </span>
            )}
          </div>

          {!analyticsLoading && analytics?.monthlyTrends?.length ? (
            <div className="text-xs text-text-secondary">
              <p className="mb-2">
                (For now, showing raw data in text. Later you can turn this into
                a Recharts line chart.)
              </p>
              <div className="grid gap-2 md:grid-cols-3">
                {analytics.monthlyTrends.slice(0, 6).map((m, idx) => (
                  <div
                    key={idx}
                    className="border border-gray-100 rounded-lg p-2"
                  >
                    <p className="font-medium text-text-primary text-xs mb-1">
                      {m._id.month}/{m._id.year}
                    </p>
                    <p className="text-[11px]">
                      Revenue:{" "}
                      <span className="font-semibold">
                        {formatCurrency(m.totalAmount)}
                      </span>
                    </p>
                    <p className="text-[11px]">
                      Donations:{" "}
                      <span className="font-semibold">
                        {m.totalDonations}
                      </span>
                    </p>
                    <p className="text-[11px]">
                      Unique Donors:{" "}
                      <span className="font-semibold">
                        {m.uniqueDonorCount}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : !analyticsLoading ? (
            <p className="text-xs text-text-secondary">
              No analytics data available yet.
            </p>
          ) : null}
        </section>

        {/* Fraud & Risk Monitoring */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Fraud Campaigns */}
          <div className="bg-white rounded-card shadow-soft p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  Fraud / Suspicious Campaigns
                </h3>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Campaigns currently flagged as risky or fraudulent.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {fraudLoading && (
                  <span className="text-[11px] text-text-secondary">
                    Loading...
                  </span>
                )}
                <button
                  onClick={() => navigate("/dashboard/admin/fraud-history")}
                  className="px-3 py-1.5 rounded-full text-[11px] font-semibold
                            bg-slate-50 text-slate-700 hover:bg-slate-100 transition"
                >
                  View fraud history →
                </button>
              </div>
            </div>

            {!fraudLoading && fraudCampaigns.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No campaigns currently marked as fraud.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-[11px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-text-secondary border-b border-gray-100">
                      <th className="py-2 pr-2">Title</th>
                      <th className="py-2 pr-2">Creator</th>
                      <th className="py-2 pr-2">Flagged</th>
                      <th className="py-2 pr-2">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fraudCampaigns.map((c) => (
                      <tr key={c._id} className="border-b border-gray-50">
                        <td className="py-2 pr-2 font-medium text-text-primary line-clamp-1">
                          {c.title}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {c.creatorId
                            ? `${c.creatorId.firstName} ${c.creatorId.lastName}`
                            : "Unknown"}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {c.fraud?.flaggedAt
                            ? new Date(c.fraud.flaggedAt).toLocaleString()
                            : "-"}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary line-clamp-2">
                          {c.fraud?.reason || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Fraud Donors */}
          <div className="bg-white rounded-card shadow-soft p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-text-primary">
                  Fraud / Suspicious Donors
                </h3>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Donors flagged for suspicious behaviour or chargebacks.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {fraudLoading && (
                  <span className="text-[11px] text-text-secondary">
                    Loading...
                  </span>
                )}
                <button
                  onClick={() => navigate("/dashboard/admin/fraud-history")}
                  className="px-3 py-1.5 rounded-full text-[11px] font-semibold
                            bg-slate-50 text-slate-700 hover:bg-slate-100 transition"
                >
                  View all fraud →
                </button>
              </div>
            </div>

            {!fraudLoading && fraudDonors.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No donors currently marked as fraud.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-[11px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-text-secondary border-b border-gray-100">
                      <th className="py-2 pr-2">Donor</th>
                      <th className="py-2 pr-2">Email</th>
                      <th className="py-2 pr-2">Risk</th>
                      <th className="py-2 pr-2">Reason</th>
                      <th className="py-2 pr-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fraudDonors.map((u) => (
                      <tr key={u._id} className="border-b border-gray-50">
                        <td className="py-2 pr-2 font-medium text-text-primary">
                          {u.firstName} {u.lastName}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {u.email}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {u.fraud?.riskScore ?? "-"}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary line-clamp-2">
                          {u.fraud?.reason || "-"}
                        </td>
                        <td className="py-2 pr-2">
                          <button
                            onClick={() => handleToggleDonorFraud(u)}
                            className="px-2 py-1 rounded-full text-[10px] font-semibold
                                      border border-red-200 text-red-600 hover:bg-red-50"
                          >
                            {u.fraud?.isFraud ? "Clear" : "Mark Fraud"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Admin Activity Log */}
        <section className="bg-white rounded-card shadow-soft p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">
                Admin Activity Log
              </h3>
              <p className="text-[11px] text-text-secondary mt-0.5">
                Latest approvals, fraud flags, exports and changes.
              </p>
            </div>

            <div className="flex items-center gap-3">
              {logsLoading && (
                <span className="text-[11px] text-text-secondary">
                  Loading...
                </span>
              )}
              <button
                onClick={() => navigate("/dashboard/admin/logs")}
                className="px-3 py-1.5 rounded-full text-[11px] font-semibold
                          bg-blue-50 text-blue-600 hover:bg-blue-100 transition"
              >
                View all logs →
              </button>
            </div>
          </div>

          {!logsLoading && activityLogs.length === 0 ? (
            <p className="text-xs text-text-secondary">
              No recent admin actions logged.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-[11px]">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-text-secondary border-b border-gray-100">
                    <th className="py-2 pr-2">Type</th>
                    <th className="py-2 pr-2">Action</th>
                    <th className="py-2 pr-2">Target</th>
                    <th className="py-2 pr-2">Admin</th>
                    <th className="py-2 pr-2">Notes</th>
                    <th className="py-2 pr-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLogs.map((log, idx) => (
                    <tr key={idx} className="border-b border-gray-50">
                      <td className="py-2 pr-2 text-text-secondary">
                        {log.type}
                      </td>
                      <td className="py-2 pr-2 font-medium text-text-primary">
                        {log.action}
                      </td>
                      <td className="py-2 pr-2 text-text-secondary">
                        {log.targetName}
                      </td>
                      <td className="py-2 pr-2 text-text-secondary">
                        {log.admin
                          ? `${log.admin.firstName || ""} ${
                              log.admin.lastName || ""
                            }`.trim() || log.admin.email
                          : "-"}
                      </td>
                      <td className="py-2 pr-2 text-text-secondary line-clamp-2">
                        {log.notes || "-"}
                      </td>
                      <td className="py-2 pr-2 text-text-secondary">
                        {log.createdAt
                          ? new Date(log.createdAt).toLocaleString()
                          : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Advanced Donor Analytics */}
        <section className="bg-white rounded-card shadow-soft p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Advanced Donor Analytics
            </h3>
            {analyticsLoading && (
              <span className="text-[11px] text-text-secondary">
                Loading...
              </span>
            )}
          </div>

          {/* Donor retention summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div className="p-3 rounded-xl bg-bg-soft-blue">
              <p className="text-[11px] text-text-secondary uppercase mb-1">
                Total Donors
              </p>
              <p className="text-lg font-bold text-text-primary">
                {donorRetention?.totalDonors ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-green-50">
              <p className="text-[11px] text-text-secondary uppercase mb-1">
                Returning Donors
              </p>
              <p className="text-lg font-bold text-green-700">
                {donorRetention?.returningDonors ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-orange-50">
              <p className="text-[11px] text-text-secondary uppercase mb-1">
                Retention Rate
              </p>
              <p className="text-lg font-bold text-orange-600">
                {donorRetention?.retentionRate ?? 0}%
              </p>
            </div>
          </div>

          {/* Anomaly days */}
          <div className="mb-4">
            <h4 className="text-xs font-semibold text-text-primary mb-2">
              Anomaly Days (sudden spikes)
            </h4>
            {anomalies.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No strong anomalies detected in the selected period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-[11px]">
                  <thead>
                    <tr className="text-left text-[10px] uppercase text-text-secondary border-b border-gray-100">
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2">Revenue</th>
                      <th className="py-2 pr-2">Donations</th>
                      <th className="py-2 pr-2">Anomaly Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anomalies.map((a, idx) => (
                      <tr key={idx} className="border-b border-gray-50">
                        <td className="py-2 pr-2 text-text-secondary">
                          {a.date}
                        </td>
                        <td className="py-2 pr-2 font-medium text-text-primary">
                          {formatCurrency(a.revenue)}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {a.count}
                        </td>
                        <td className="py-2 pr-2 text-text-secondary">
                          {a.anomalyScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Heatmap placeholder (textual) */}
          <div>
            <h4 className="text-xs font-semibold text-text-primary mb-2">
              Donation Time Heatmap (by day & hour)
            </h4>
            {heatmap.length === 0 ? (
              <p className="text-xs text-text-secondary">
                Not enough data yet to build a heatmap.
              </p>
            ) : (
              <p className="text-[11px] text-text-secondary">
                Heatmap data loaded ({heatmap.length} buckets). You can later
                convert this into a Recharts heatmap chart using{" "}
                <code>advanced.heatmap</code>.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* =======================
          VERIFY / REJECT MODAL
      ======================== */}
      {verifyModal.open && verifyModal.campaign && (
        <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-4 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">
              {verifyModal.status === "approved"
                ? "Approve Campaign"
                : "Reject Campaign"}
            </h3>
            <p className="text-xs text-text-secondary">
              Campaign:{" "}
              <span className="font-semibold">
                {verifyModal.campaign.title}
              </span>
            </p>
            <textarea
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary-500"
              rows={3}
              placeholder={
                verifyModal.status === "approved"
                  ? "Optional notes for approval..."
                  : "Reason for rejection..."
              }
              value={verifyModal.notes}
              onChange={(e) =>
                setVerifyModal((v) => ({ ...v, notes: e.target.value }))
              }
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() =>
                  setVerifyModal({
                    open: false,
                    campaign: null,
                    status: "approved",
                    notes: "",
                  })
                }
                className="px-3 py-1.5 rounded-full border border-gray-200 text-text-secondary hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleVerifySubmit}
                className={`px-3 py-1.5 rounded-full text-white ${
                  verifyModal.status === "approved"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =======================
          FRAUD MODAL
      ======================== */}
      {fraudModal.open && fraudModal.campaign && (
        <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-4 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">
              {fraudModal.campaign?.fraud?.isFraud
                ? "Remove Fraud Flag"
                : "Mark Campaign as Fraud"}
            </h3>
            <p className="text-xs text-text-secondary">
              Campaign:{" "}
              <span className="font-semibold">
                {fraudModal.campaign.title}
              </span>
            </p>
            {!fraudModal.campaign?.fraud?.isFraud && (
              <>
                <label className="text-[11px] text-text-secondary">
                  Fraud / suspicious activity reason:
                </label>
                <textarea
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-red-500"
                  rows={3}
                  placeholder="Example: unusually high donations from same card, mismatched documents..."
                  value={fraudModal.reason}
                  onChange={(e) =>
                    setFraudModal((f) => ({
                      ...f,
                      reason: e.target.value,
                    }))
                  }
                />
              </>
            )}
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() =>
                  setFraudModal({
                    open: false,
                    campaign: null,
                    reason: "",
                  })
                }
                className="px-3 py-1.5 rounded-full border border-gray-200 text-text-secondary hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleFraudSubmit}
                className="px-3 py-1.5 rounded-full text-white bg-red-600 hover:bg-red-700"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =======================
          AUDIT TRAIL MODAL
      ======================== */}
      {auditModal.open && auditModal.campaign && (
        <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-4 space-y-3 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-primary">
                Campaign Audit Trail
              </h3>
              <button
                onClick={closeAuditModal}
                className="text-xs text-text-secondary hover:text-text-primary"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              {auditModal.campaign.title}
            </p>

            {auditModal.loading ? (
              <div className="py-4 flex justify-center">
                <LoadingSpinner size="sm" text="Loading history..." />
              </div>
            ) : auditModal.logs.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No audit history found yet.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {auditModal.logs
                  .slice()
                  .sort(
                    (a, b) =>
                      new Date(b.createdAt) - new Date(a.createdAt)
                  )
                  .map((log, idx) => (
                    <li
                      key={idx}
                      className="border border-gray-100 rounded-lg px-3 py-2"
                    >
                      <p className="font-semibold text-text-primary">
                        {log.action}
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        By{" "}
                        {log.by
                          ? `${log.by.firstName} ${log.by.lastName} (${log.by.email})`
                          : "System"}
                      </p>
                      {log.notes && (
                        <p className="text-[11px] text-text-secondary mt-1">
                          Notes: {log.notes}
                        </p>
                      )}
                      <p className="text-[10px] text-text-secondary mt-1">
                        {formatDateTime(log.createdAt)}
                      </p>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

export default AdminDashboard;
