// client/src/pages/dashboard/DonorDashboard.jsx
import React, { useEffect, useState, useCallback, useRef } from 'react'
import { ResponsiveLine } from '@nivo/line'
import { ResponsiveBar } from '@nivo/bar'
import debounce from 'lodash/debounce'
import { donationsAPI } from '../../services/api'
import { useSocket } from '../../context/SocketContext'

// Small stat card component
const DashboardStatCard = ({ label, value, sublabel, icon }) => (
  <div className="bg-white rounded-card shadow-soft p-4 flex flex-col gap-1">
    <div className="flex items-center justify-between mb-1">
      <span className="text-xs font-medium text-text-secondary uppercase tracking-wide">
        {label}
      </span>
      <span className="w-8 h-8 rounded-full bg-primary-50 flex items-center justify-center text-primary-600">
        <i className={icon} />
      </span>
    </div>
    <div className="text-xl font-semibold text-text-primary">{value}</div>
    {sublabel && <div className="text-xs text-text-secondary mt-1">{sublabel}</div>}
  </div>
)

const DonorDashboard = () => {
  // Get socket + helpers from context
  const { socket, connected, joinDashboard, leaveDashboard } = useSocket()

  const [overview, setOverview] = useState({
    totalDonated: 0,
    totalDonations: 0,
    campaignsSupported: 0,
    livesImpacted: 0,
  })

  const [donationHistory, setDonationHistory] = useState([])
  const [categoryDistribution, setCategoryDistribution] = useState([])
  const [recentDonations, setRecentDonations] = useState([])

  const mountedRef = useRef(true)

  // -------------------------------
  // Fetch stats (debounced)
  // -------------------------------
  const fetchAndSetStats = useCallback(
    debounce(async () => {
      try {
        const res = await donationsAPI.getStats()
        const payload = res.data?.data || {}

        const totals = payload.total || {}
        const monthly = payload.monthly || []
        const categories = payload.byCategory || []
        const recent = payload.recent || []

        if (!mountedRef.current) return

        setOverview(prev => ({
          ...prev,
          totalDonated: totals.totalAmount ?? prev.totalDonated,
          totalDonations: totals.totalDonations ?? prev.totalDonations,
          campaignsSupported: totals.campaignCount ?? prev.campaignsSupported,
          livesImpacted: totals.livesImpacted ?? prev.livesImpacted,
        }))

        setDonationHistory(
          monthly.map(m => ({
            month: m._id?.month ? String(m._id.month) : '',
            amount: m.totalAmount ?? 0
          }))
        )

        setCategoryDistribution(
          categories.map(c => ({
            category: c._id ?? 'Unknown',
            value: c.totalAmount ?? 0
          }))
        )

        setRecentDonations(
          recent.map(r => ({
            id: r._id,
            campaign: r.campaign?.title || 'Campaign',
            amount: r.amount,
            date: r.createdAt,
            status: r.status === 'completed' ? 'Success' : r.status
          }))
        )
      } catch (err) {
        console.error('Failed to load donor stats', err)
      }
    }, 700),
    []
  )

  // -------------------------------
  // Initial stats load
  // -------------------------------
  useEffect(() => {
    mountedRef.current = true
    fetchAndSetStats()

    return () => {
      mountedRef.current = false
      fetchAndSetStats.cancel?.()
    }
  }, [fetchAndSetStats])

  // -------------------------------
  // Real-time WebSocket handlers
  // -------------------------------
  useEffect(() => {
    if (!socket || typeof socket.on !== "function") {
      console.warn("Socket not ready — realtime disabled")
      return
    }

    // Join dashboard room only when connected
    if (connected) {
      joinDashboard?.()
    }

    const handleStats = data => {
      if (!data) return
      setOverview(prev => ({
        ...prev,
        totalDonated: data.totalAmount ?? prev.totalDonated,
        totalDonations: data.totalDonations ?? prev.totalDonations,
      }))
    }

    const handleDonation = payload => {
      fetchAndSetStats()

      if (!payload) return

      setRecentDonations(prev => {
        const id = payload.donationId || `${Date.now()}`
        if (prev.some(p => p.id === id)) return prev

        return [
          {
            id,
            campaign: payload.campaignTitle || 'Campaign',
            amount: payload.amount || 0,
            date: payload.createdAt || new Date().toISOString(),
            status: 'Success'
          },
          ...prev
        ].slice(0, 10)
      })
    }

    // Safe listeners
    socket.on('stats-update', handleStats)
    socket.on('donation:received', handleDonation)
    socket.on('dashboard-donation-update', handleDonation)

    return () => {
      socket.off?.('stats-update', handleStats)
      socket.off?.('donation:received', handleDonation)
      leaveDashboard?.()
    }
  }, [socket, connected, joinDashboard, leaveDashboard, fetchAndSetStats])

  // -------------------------------
  // Chart data
  // -------------------------------
  const donationHistoryData = [{
    id: 'Donations',
    data: donationHistory.length
      ? donationHistory.map(d => ({ x: d.month, y: d.amount }))
      : [{ x: 'Jan', y: 0 }, { x: 'Feb', y: 0 }]
  }]

  const categoryBarData = categoryDistribution.length
    ? categoryDistribution.map(c => ({ category: c.category, value: c.value }))
    : [{ category: 'Health', value: 40 }]

  // -------------------------------
  // Render Dashboard UI
  // -------------------------------
  return (
    <section className="space-y-6">
      {/* Top Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <DashboardStatCard
          label="Total Donated"
          value={`₹${Number(overview.totalDonated).toLocaleString('en-IN')}`}
          sublabel={`${overview.totalDonations} donations`}
          icon="fas fa-rupee-sign"
        />
        <DashboardStatCard
          label="Campaigns Supported"
          value={overview.campaignsSupported}
          sublabel="across multiple causes"
          icon="fas fa-hands-helping"
        />
        <DashboardStatCard
          label="Lives Impacted"
          value={overview.livesImpacted}
          sublabel="through your generosity"
          icon="fas fa-heart"
        />
        <DashboardStatCard
          label="Avg. Donation"
          value={
            overview.totalDonations
              ? `₹${Math.round(overview.totalDonated / overview.totalDonations).toLocaleString('en-IN')}`
              : '₹0'
          }
          sublabel="per donation"
          icon="fas fa-chart-line"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Line Chart */}
        <div className="bg-white rounded-card shadow-soft p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-text-primary">Donation History</h2>
          </div>
          <div className="h-72">
            <ResponsiveLine
              data={donationHistoryData}
              margin={{ top: 20, right: 20, bottom: 40, left: 60 }}
              xScale={{ type: 'point' }}
              yScale={{ type: 'linear', min: 0, max: 'auto' }}
              axisBottom={{ tickSize: 0, tickPadding: 10 }}
              axisLeft={{ tickSize: 0, tickPadding: 10, legend: 'Amount (₹)' }}
              pointSize={8}
              enableArea
              useMesh
              colors={['#2563eb']}
            />
          </div>
        </div>

        {/* Bar Chart */}
        <div className="bg-white rounded-card shadow-soft p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-text-primary">Your Impact by Cause</h2>
          </div>
          <div className="h-72">
            <ResponsiveBar
              data={categoryBarData}
              keys={['value']}
              indexBy="category"
              padding={0.3}
              colors={['#10b981']}
              axisBottom={{ tickRotation: -25 }}
              axisLeft={{ tickPadding: 10 }}
            />
          </div>
        </div>
      </div>

      {/* Recent Donations */}
      <div className="bg-white rounded-card shadow-soft p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-text-primary">Recent Donations</h2>
          <span className="text-xs text-text-secondary">
            Showing last {recentDonations.length} donations
          </span>
        </div>

        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2">Campaign</th>
              <th className="py-2">Date</th>
              <th className="py-2">Amount</th>
              <th className="py-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {recentDonations.map(d => (
              <tr key={d.id} className="border-b">
                <td className="py-2">{d.campaign}</td>
                <td className="py-2">
                  {new Date(d.date).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                  })}
                </td>
                <td className="py-2">₹{Number(d.amount).toLocaleString('en-IN')}</td>
                <td className="py-2 text-right">
                  <span className={`px-2 py-1 rounded-full text-xs ${
                    d.status === 'Success'
                      ? 'bg-green-50 text-green-700'
                      : 'bg-yellow-50 text-yellow-700'
                  }`}>
                    {d.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default DonorDashboard
