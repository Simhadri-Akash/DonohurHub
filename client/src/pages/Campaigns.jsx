import React, { useState, useEffect } from 'react'
import CampaignCard from '../components/CampaignCard'
import LoadingSpinner from '../components/LoadingSpinner'
import mockCampaigns from '../mock/mockCampaigns'
import api from '../services/api'

const Campaigns = () => {
  const [campaigns, setCampaigns] = useState([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({
    category: 'all',
    search: '',
    sortBy: 'newest'
  })

  // Mock data for campaigns
  const mockCampaigns = [
    {
      _id: '1',
      title: 'Clean Water for Rural Communities',
      description: 'Help us provide clean drinking water to rural communities that lack access to safe water sources. Your donation will help install water purification systems.',
      category: 'Clean Water',
      targetAmount: 500000,
      raisedAmount: 125000,
      donors: 245,
      endDate: '2024-03-15',
      createdBy: { firstName: 'Sarah', lastName: 'Johnson' },
      urgency: 'high',
      image: 'https://images.unsplash.com/photo-1542332204-1d2a60761a37?w=400&h=300&fit=crop&crop=entropy&auto=format'
    },
    {
      _id: '2',
      title: 'Education for Every Child',
      description: 'Support our mission to provide quality education to underprivileged children. Funds will be used for school supplies, books, and teacher training.',
      category: 'Education',
      targetAmount: 750000,
      raisedAmount: 380000,
      donors: 512,
      endDate: '2024-04-20',
      createdBy: { firstName: 'Michael', lastName: 'Chen' },
      urgency: 'medium',
      image: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=400&h=300&fit=crop&crop=entropy&auto=format'
    },
    {
      _id: '3',
      title: 'Emergency Medical Relief',
      description: 'Provide immediate medical assistance to communities affected by natural disasters. Your contribution helps deliver critical medical supplies.',
      category: 'Healthcare',
      targetAmount: 300000,
      raisedAmount: 280000,
      donors: 189,
      endDate: '2024-02-10',
      createdBy: { firstName: 'Emma', lastName: 'Wilson' },
      urgency: 'critical',
      image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=400&h=300&fit=crop&crop=entropy&auto=format'
    }
  ]

  useEffect(() => {
const fetchCampaigns = async () => {
      try {
        setLoading(true)

        // Call backend API
        const res = await api.get('/campaigns')

        const apiCampaigns = res.data?.data?.campaigns || res.data?.data || []

        if (apiCampaigns.length > 0) {
          // Use real DB campaigns
          setCampaigns(apiCampaigns)
        } else {
          // Fallback to mock data if DB is empty
          console.warn('No campaigns in DB, using mock data.')
          setCampaigns(mockCampaigns)
        }
      } catch (err) {
        console.error('Failed to load campaigns from API, using mock data:', err)
       setCampaigns(mockCampaigns)
      } finally {
        setLoading(false)
      }
    }

    fetchCampaigns()
  }, [])

  const categories = ['all', 'Education', 'Healthcare', 'Clean Water', 'Environment', 'Disaster Relief']
    // Apply filters + sorting
  let visibleCampaigns = [...campaigns]

  // search by title/description/category
  if (filters.search.trim()) {
    const q = filters.search.toLowerCase()
    visibleCampaigns = visibleCampaigns.filter(c =>
      c.title.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q)
    )
  }

  // category filter
  if (filters.category !== 'all') {
    visibleCampaigns = visibleCampaigns.filter(
      c => (c.category || '').toLowerCase() === filters.category.toLowerCase()
    )
  }

  // sort
  visibleCampaigns.sort((a, b) => {
    const getDate = (d) => (d ? new Date(d) : new Date(0))
    const getProgress = (c) =>
      c.targetAmount > 0 ? c.raisedAmount / c.targetAmount : 0

    switch (filters.sortBy) {
      case 'ending':
        return getDate(a.endDate) - getDate(b.endDate)
      case 'most-funded':
        return getProgress(b) - getProgress(a)
      case 'urgent':
        const priority = { critical: 3, high: 2, medium: 1, low: 0 }
        return (priority[b.urgency] || 0) - (priority[a.urgency] || 0)
      case 'newest':
      default:
        return getDate(b.createdAt || b._id?.toString().slice(0, 8)) -
               getDate(a.createdAt || a._id?.toString().slice(0, 8))
    }
  })

  return (
    <div className="min-h-screen bg-bg-soft-blue flex flex-col">

      <main className="flex-1">
        <div className="container-custom py-12">
          {/* Header */}
          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold text-text-primary mb-4">
              Discover Campaigns
            </h1>
            <p className="text-lg text-text-secondary max-w-2xl mx-auto">
              Support verified campaigns making a real impact in communities around the world
            </p>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-card shadow-soft p-6 mb-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Search */}
              <div>
                <input
                  type="text"
                  placeholder="Search campaigns..."
                  className="form-input"
                  value={filters.search}
                  onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                />
              </div>

              {/* Category Filter */}
              <div>
                <select
                  className="form-input"
                  value={filters.category}
                  onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                >
                  {categories.map(category => (
                    <option key={category} value={category}>
                      {category === 'all' ? 'All Categories' : category}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort */}
              <div>
                <select
                  className="form-input"
                  value={filters.sortBy}
                  onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
                >
                  <option value="newest">Newest First</option>
                  <option value="ending">Ending Soon</option>
                  <option value="most-funded">Most Funded</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>
          </div>

          {/* Campaigns Grid */}
          {loading ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner size="lg" text="Loading campaigns..." />
            </div>
          ) : visibleCampaigns.length > 0 ? (
            <div className="grid-responsive">
               {visibleCampaigns.map(campaign => (
                <CampaignCard key={campaign._id} campaign={campaign} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-400 text-6xl mb-4">🔍</div>
              <h3 className="text-xl font-semibold text-text-primary mb-2">
                No campaigns found
              </h3>
              <p className="text-text-secondary mb-6">
                Try adjusting your filters or search terms
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default Campaigns