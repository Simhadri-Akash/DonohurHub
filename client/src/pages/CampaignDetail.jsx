// client/src/pages/profile/CampaignDetail.jsx
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { campaignsAPI } from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import toast from "react-hot-toast";
import DonateModal from "../components/DonateModal";
import { useAuth } from "../context/AuthContext";

const statusColors = {
  pending: "bg-amber-100 text-amber-700 border-amber-200",
  active: "bg-emerald-100 text-emerald-700 border-emerald-200",
  completed: "bg-blue-100 text-blue-700 border-blue-200",
  rejected: "bg-red-100 text-red-700 border-red-200",
  cancelled: "bg-gray-100 text-gray-600 border-gray-200",
};

const verificationColors = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

const CampaignDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();

  const [campaign, setCampaign] = useState(null);
  const [stats, setStats] = useState(null);
  const [recentDonations, setRecentDonations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Donate modal state
  const [donateOpen, setDonateOpen] = useState(false);

  const loadCampaign = async () => {
    try {
      setLoading(true);
      const res = await campaignsAPI.getById(id);

      // server response shape: { data: { campaign, recentDonations, stats } }
      const payload = res?.data?.data || res?.data || {};
      const { campaign: camp, stats: s, recentDonations: recent } = payload;

      setCampaign(camp || null);
      setStats(s || null);
      setRecentDonations(recent || []);
    } catch (err) {
      console.error("Failed to load campaign:", err);
      toast.error("Failed to load campaign details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) loadCampaign();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-bg-soft-blue">
        <LoadingSpinner size="lg" text="Loading campaign..." />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-bg-soft-blue">
        <div className="bg-white rounded-card shadow-soft p-6 text-center max-w-md">
          <h2 className="text-xl font-semibold text-text-primary mb-2">
            Campaign not found
          </h2>
          <p className="text-text-secondary text-sm">
            This campaign may have been removed or is not accessible.
          </p>
        </div>
      </div>
    );
  }

  const {
    title,
    description,
    category,
    status,
    creatorId,
    targetAmount,
    currentAmount,
    donorCount,
    endDate,
    mainImage,
    images = [],
    verification,
    fraud,
    riskScore,
    auditTrail = [],
  } = campaign;

  const progress =
    targetAmount > 0
      ? Math.min((currentAmount / targetAmount) * 100, 100)
      : 0;

  const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  const formatDate = (d) =>
    d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium" }) : "-";

  const sortedAuditTrail = [...auditTrail].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );

  return (
    <main className="min-h-[60vh] bg-bg-soft-blue py-10">
      <div className="container-custom space-y-6">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2">
            <p className="text-sm text-primary-600 font-semibold uppercase tracking-wide">
              {category}
            </p>
            <h1 className="text-2xl md:text-3xl font-bold text-text-primary">
              {title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 mt-2">
              {/* Status badge */}
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${statusColors[status] ||
                  "bg-gray-100 text-gray-700 border-gray-200"}`}
              >
                {status.toUpperCase()}
              </span>

              {/* Verification status */}
              {verification && (
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${verificationColors[verification.status] ||
                    "bg-gray-50 text-gray-700 border-gray-200"}`}
                >
                  {verification.status === "approved"
                    ? "Verified Campaign"
                    : verification.status === "pending"
                    ? "Pending Verification"
                    : "Verification Rejected"}
                </span>
              )}

              {/* Fraud badge */}
              {fraud?.isFraud && (
                <span className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold bg-red-50 text-red-700 border-red-200">
                  ⚠️ Marked as Fraud
                </span>
              )}

              {/* Risk score */}
              {typeof riskScore === "number" && (
                <span className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium bg-slate-50 text-slate-700 border-slate-200">
                  Risk Score: {riskScore}/100
                </span>
              )}
            </div>

            {/* Creator */}
            {creatorId && (
              <p className="text-xs text-text-secondary mt-1">
                Created by{" "}
                <span className="font-medium text-text-primary">
                  {creatorId.firstName} {creatorId.lastName}
                </span>
              </p>
            )}
          </div>

          {/* Simple stats card */}
          <div className="bg-white rounded-card shadow-soft p-4 w-full max-w-sm space-y-3">
            <div>
              <p className="text-xs text-text-secondary mb-1">Amount Raised</p>
              <p className="text-xl font-bold text-text-primary">
                {formatCurrency(currentAmount)}
              </p>
              <p className="text-xs text-text-secondary">
                of {formatCurrency(targetAmount)} goal
              </p>
            </div>

            <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
              <div
                className="h-2 rounded-full bg-primary-500"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>{donorCount || 0} donors</span>
              <span>Ends on {formatDate(endDate)}</span>
            </div>

            {/* Donate button */}
            <div className="pt-2">
              <button
                onClick={() => setDonateOpen(true)}
                className="w-full px-3 py-2 rounded-md bg-primary-600 text-white font-medium hover:bg-primary-700 transition"
              >
                Donate Now
              </button>

              {/* Quick small action for logged-in creator/admin to view donations etc. */}
              {user?.role === "creator" || user?.role === "admin" ? (
                <p className="text-[11px] text-text-secondary mt-2">
                  As a creator/admin you can view and manage donations from the
                  dashboard.
                </p>
              ) : null}
            </div>
          </div>
        </header>

        {/* Content grid */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: main content */}
          <div className="lg:col-span-2 space-y-4">
            {/* Media */}
            {mainImage || images?.length ? (
              <div className="bg-white rounded-card shadow-soft overflow-hidden">
                {mainImage && (
                  <img
                    src={mainImage}
                    alt={title}
                    className="w-full h-64 md:h-80 object-cover"
                  />
                )}
                {images?.length > 1 && (
                  <div className="grid grid-cols-3 gap-2 p-3 border-t border-gray-100">
                    {images.slice(0, 3).map((img, i) => (
                      <img
                        key={i}
                        src={img}
                        alt={`Campaign image ${i + 1}`}
                        className="w-full h-20 object-cover rounded-lg"
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {/* Description */}
            <div className="bg-white rounded-card shadow-soft p-4 space-y-2">
              <h2 className="text-base font-semibold text-text-primary">
                Campaign Story
              </h2>
              <p className="text-sm leading-relaxed text-text-secondary whitespace-pre-line">
                {description}
              </p>
            </div>

            {/* 🔍 Audit Trail / Activity Timeline */}
            <div className="bg-white rounded-card shadow-soft p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-semibold text-text-primary">
                  Campaign Activity Timeline
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Automatic audit log of key actions
                </p>
              </div>

              {sortedAuditTrail.length === 0 ? (
                <p className="text-xs text-text-secondary">No activity recorded yet.</p>
              ) : (
                <ol className="relative border-l border-gray-200 ml-2 space-y-3">
                  {sortedAuditTrail.map((entry, idx) => (
                    <li key={idx} className="ml-3">
                      <span className="absolute -left-[5px] mt-1 flex h-2 w-2">
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-500" />
                      </span>
                      <div className="text-xs">
                        <p className="font-semibold text-text-primary">{entry.action}</p>
                        {entry.notes && (
                          <p className="text-[11px] text-text-secondary mt-0.5">
                            {entry.notes}
                          </p>
                        )}
                        <p className="text-[11px] text-text-secondary mt-0.5">
                          {entry.by?.firstName && (
                            <>
                              By{" "}
                              <span className="font-medium">
                                {entry.by.firstName} {entry.by.lastName}
                              </span>{" "}
                              •{" "}
                            </>
                          )}
                          {new Date(entry.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* Right: side panels */}
          <div className="space-y-4">
            {/* Verification + fraud box */}
            <div className="bg-white rounded-card shadow-soft p-4 space-y-3">
              <h3 className="text-sm font-semibold text-text-primary">Trust & Safety</h3>

              <div className="space-y-2 text-xs">
                <div>
                  <p className="text-[11px] text-text-secondary mb-0.5">Verification Status</p>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${verificationColors[verification?.status] ||
                      "bg-gray-50 text-gray-700 border-gray-200"}`}
                  >
                    {verification?.status ? verification.status.toUpperCase() : "NOT SET"}
                  </span>
                  {verification?.notes && (
                    <p className="text-[11px] text-text-secondary mt-1">{verification.notes}</p>
                  )}
                </div>

                <div className="border-t border-gray-100 pt-2">
                  <p className="text-[11px] text-text-secondary mb-0.5">Fraud Status</p>
                  {fraud?.isFraud ? (
                    <>
                      <p className="text-[11px] font-semibold text-red-600">Marked as fraud</p>
                      {fraud.reason && <p className="text-[11px] text-text-secondary">Reason: {fraud.reason}</p>}
                      <p className="text-[11px] text-text-secondary">Flagged at: {formatDate(fraud.flaggedAt)}</p>
                    </>
                  ) : (
                    <p className="text-[11px] text-emerald-600">No fraud flags on this campaign.</p>
                  )}
                </div>

                {typeof riskScore === "number" && (
                  <div className="border-t border-gray-100 pt-2">
                    <p className="text-[11px] text-text-secondary mb-0.5">Anomaly / Risk Score</p>
                    <p className="text-[11px] font-semibold text-slate-700">{riskScore} / 100</p>
                    <p className="text-[11px] text-text-secondary">
                      Higher scores indicate more suspicious patterns based on donation behaviour and campaign meta-data.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Recent donations */}
            <div className="bg-white rounded-card shadow-soft p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">Recent Donations</h3>
              {recentDonations?.length === 0 ? (
                <p className="text-xs text-text-secondary">No donations yet for this campaign.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {recentDonations.slice(0, 6).map((d) => (
                    <li key={d._id} className="border-b last:border-b-0 border-gray-100 pb-2">
                      <p className="font-medium text-text-primary">
                        {formatCurrency(d.amount)}{" "}
                        <span className="text-[11px] text-text-secondary">
                          by{" "}
                          {d.displayName ||
                            `${d.donorId?.firstName} ${d.donorId?.lastName}` ||
                            "Anonymous"}
                        </span>
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        {new Date(d.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Donate modal */}
      <DonateModal
        open={donateOpen}
        onClose={() => setDonateOpen(false)}
        campaign={campaign}
        user={user}
        onSuccess={() => {
          // refresh campaign and recent donations after successful donation
          setDonateOpen(false);
          loadCampaign();
        }}
      />
    </main>
  );
};

export default CampaignDetail;
