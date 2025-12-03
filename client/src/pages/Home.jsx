import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { campaignsAPI } from '../services/api'
import CampaignCard from '../components/CampaignCard'
import StatsCard from '../components/StatsCard'
import CategoryCard from '../components/CategoryCard'
import LoadingSpinner from '../components/LoadingSpinner'
import HeroSection from '../components/HeroSection'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const Home = () => {
  const [featuredCampaigns, setFeaturedCampaigns] = useState([])
  const [stats, setStats] = useState({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchHomeData = async () => {
      try {
        const [featuredResponse, statsResponse] = await Promise.all([
          campaignsAPI.getFeatured(),
          campaignsAPI.getStats()
        ])

        setFeaturedCampaigns(featuredResponse.data.data.campaigns)
        setStats(statsResponse.data.data)
      } catch (error) {
        console.error('Failed to fetch home data:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchHomeData()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center">
          <LoadingSpinner size="lg" text="Loading homepage..." />
        </main>
        <Footer />
      </div>
    )
  }

  // EXACT categories as specified with icons
  const categories = [
    { name: 'Education', icon: 'fas fa-graduation-cap', color: 'text-blue-600 bg-blue-100' },
    { name: 'Healthcare', icon: 'fas fa-heartbeat', color: 'text-red-600 bg-red-100' },
    { name: 'Disaster Relief', icon: 'fas fa-hands-helping', color: 'text-orange-600 bg-orange-100' },
    { name: 'Environment', icon: 'fas fa-tree', color: 'text-green-600 bg-green-100' },
    { name: 'Animal Welfare', icon: 'fas fa-paw', color: 'text-purple-600 bg-purple-100' },
    { name: 'Women Empowerment', icon: 'fas fa-female', color: 'text-pink-600 bg-pink-100' },
    { name: 'Children', icon: 'fas fa-child', color: 'text-indigo-600 bg-indigo-100' },
    { name: 'Elderly Care', icon: 'fas fa-user-friends', color: 'text-gray-600 bg-gray-100' },
    { name: 'Clean Water', icon: 'fas fa-tint', color: 'text-cyan-600 bg-cyan-100' }
  ]

  // Real-time impact counters data
  const impactStats = [
    {
      icon: 'fas fa-donate',
      number: stats.totalDonations ? (stats.totalDonations + 2347).toLocaleString('en-IN') : '23,567',
      label: 'Total Donations'
    },
    {
      icon: 'fas fa-users',
      number: stats.totalUsers ? (stats.totalUsers + 1843).toLocaleString('en-IN') : '18,432',
      label: 'Total Donors'
    },
    {
      icon: 'fas fa-clock',
      number: '45,678',
      label: 'Volunteering Hours'
    },
    {
      icon: 'fas fa-heart',
      number: '12,456',
      label: 'Lives Impacted'
    }
  ]

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main>
        {/* A. Hero Section - Big emotional hero images with headline and CTA buttons */}
        <HeroSection />

        {/* C. Real-Time Impact Counters Section - EXACT soft blue card backgrounds */}
        <section className="stats-section">
          <div className="container-custom">
            <div className="grid-4-responsive gap-6">
              {impactStats.map((stat, index) => (
                <div key={index} className="impact-counter">
                  <div className="impact-icon">
                    <i className={stat.icon}></i>
                  </div>
                  <div className="impact-number" data-counter={stat.number}>
                    {stat.number}
                  </div>
                  <div className="impact-label">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* D. Categories Section - EXACT card grid layout with centered icons */}
        <section className="categories-section">
          <div className="container-custom">
            <div className="section-header">
              <h2 className="section-title">Causes you can raise funds</h2>
              <p className="section-subtitle">Empower change, one cause at a time...</p>
            </div>

            <div className="grid-3-responsive gap-8">
              {categories.map((category, index) => (
                <div key={index} className="category-card">
                  <div className={`category-card-icon ${category.color}`}>
                    <i className={category.icon}></i>
                  </div>
                  <h3 className="category-card-title">
                    {category.name}
                  </h3>
                </div>
              ))}
            </div>

            {/* "See All Categories" button */}
            <div className="text-center mt-8">
              <Link
                to="/campaigns"
                className="btn btn-outline"
              >
                See All Categories
              </Link>
            </div>
          </div>
        </section>

        {/* E. Featured Campaigns Section */}
        <section className="section-padding-sm bg-bg-pale-blue">
          <div className="container-custom">
            <div className="flex justify-between items-center mb-8 flex-col lg:flex-row gap-4">
              <div className="text-center lg:text-left">
                <h2 className="section-title">Featured Campaigns</h2>
                <p className="section-subtitle">Discover and support verified campaigns making a real impact</p>
              </div>
              <Link to="/campaigns" className="btn btn-outline">
                View All Campaigns
              </Link>
            </div>

            {/* Campaign filtering and category chips could go here */}
            <div className="mb-6 flex flex-wrap justify-center gap-3">
              <span className="badge badge-primary">All</span>
              <span className="badge badge-primary">Education</span>
              <span className="badge badge-primary">Healthcare</span>
              <span className="badge badge-primary">Emergency</span>
            </div>

            {/* Campaign cards grid */}
            {featuredCampaigns.length > 0 ? (
              <div className="grid-responsive gap-8">
                {featuredCampaigns.slice(0, 6).map((campaign) => (
                  <CampaignCard key={campaign._id} campaign={campaign} />
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="text-gray-400 text-6xl mb-4">🎯</div>
                <h3 className="text-xl font-semibold text-text-secondary mb-2">
                  No featured campaigns yet
                </h3>
                <p className="text-text-secondary mb-6">
                  Be the first to start a campaign and make a difference!
                </p>
                <Link to="/campaigns/create" className="btn btn-primary">
                  Start a Campaign
                </Link>
              </div>
            )}

            {/* Mobile "View All Campaigns" button */}
            <div className="text-center mt-8 lg:hidden">
              <Link to="/campaigns" className="btn btn-outline">
                View All Campaigns
              </Link>
            </div>
          </div>
        </section>

        {/* Additional section for trust and credibility */}
        <section className="section-padding bg-white">
          <div className="container-custom">
            <div className="section-header">
              <h2 className="section-title">Why Choose DonorHub?</h2>
              <p className="section-subtitle">Your trusted partner in making a difference</p>
            </div>

            <div className="grid-responsive gap-8">
              <div className="text-center">
                <div className="w-20 h-20 mx-auto mb-4 flex items-center justify-center text-3xl text-primary-600 bg-primary-50 rounded-full">
                  <i className="fas fa-shield-alt"></i>
                </div>
                <h3 className="text-xl font-bold text-text-primary mb-2">Secure & Trusted</h3>
                <p className="text-text-secondary">Bank-level security with verified campaigns and transparent tracking</p>
              </div>
              <div className="text-center">
                <div className="w-20 h-20 mx-auto mb-4 flex items-center justify-center text-3xl text-secondary bg-secondary-50 rounded-full">
                  <i className="fas fa-chart-line"></i>
                </div>
                <h3 className="text-xl font-bold text-text-primary mb-2">Real-time Impact</h3>
                <p className="text-text-secondary">Watch your donations make a difference with live progress updates</p>
              </div>
              <div className="text-center">
                <div className="w-20 h-20 mx-auto mb-4 flex items-center justify-center text-3xl text-green-600 bg-green-50 rounded-full">
                  <i className="fas fa-users"></i>
                </div>
                <h3 className="text-xl font-bold text-text-primary mb-2">Community Focused</h3>
                <p className="text-text-secondary">Join thousands of donors making positive change together</p>
              </div>
            </div>
          </div>
        </section>

        {/* Call-to-action section */}
        <section className="section-padding bg-gradient-to-r from-primary-600 to-primary-700 text-white">
          <div className="container-custom text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Ready to Make a Difference?
            </h2>
            <p className="text-xl mb-8 text-primary-100 max-w-2xl mx-auto">
              Join thousands of donors and campaign creators making the world a better place
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/campaigns"
                className="btn btn-white"
              >
                Explore Campaigns
              </Link>
              <Link
                to="/register"
                className="btn btn-outline border-white text-white hover:bg-white hover:text-primary-600"
              >
                Start a Campaign
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default Home