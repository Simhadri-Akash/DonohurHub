import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'

const CampaignCard = ({ campaign, featured = false }) => {
  const [imageError, setImageError] = useState(false)

  const {
    _id,
    title,
    description,
    category,
    targetAmount,
    raisedAmount,
    endDate,
    createdBy,
    image,
    featured: isFeatured,
    urgency
  } = campaign

  // Calculate progress percentage
  const progressPercentage = targetAmount > 0 ? Math.min((raisedAmount / targetAmount) * 100, 100) : 0

  // Calculate days left
  const daysLeft = endDate ? Math.ceil((new Date(endDate) - new Date()) / (1000 * 60 * 60 * 24)) : null

  // Format amounts
  const formatAmount = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }

  // Get urgency badge color
  const getUrgencyColor = () => {
    switch (urgency) {
      case 'critical':
        return 'bg-red-100 text-red-800'
      case 'high':
        return 'bg-orange-100 text-orange-800'
      case 'medium':
        return 'bg-yellow-100 text-yellow-800'
      case 'low':
        return 'bg-green-100 text-green-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className={`campaign-card ${featured || isFeatured ? 'ring-2 ring-primary-500' : ''}`}>
      {/* Campaign Image */}
      <div className="relative">
        {image && !imageError ? (
          <img
            src={image}
            alt={title}
            className="campaign-card-image"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="campaign-card-image bg-gradient-to-br from-primary-100 to-secondary-100 flex items-center justify-center">
            <div className="text-center">
              <i className="fas fa-heart text-4xl text-primary-300 mb-2"></i>
              <p className="text-text-secondary text-sm">No image available</p>
            </div>
          </div>
        )}

        {/* Overlay badges */}
        <div className="absolute top-4 left-4 flex flex-col gap-2">
          {/* Category Badge */}
          <span className="badge badge-primary">
            <i className="fas fa-tag mr-1"></i>
            {category}
          </span>

          {/* Urgency Badge */}
          {urgency && (
            <span className={`badge ${getUrgencyColor()}`}>
              <i className="fas fa-exclamation-triangle mr-1"></i>
              {urgency.charAt(0).toUpperCase() + urgency.slice(1)}
            </span>
          )}

          {/* Featured Badge */}
          {(featured || isFeatured) && (
            <span className="badge bg-yellow-100 text-yellow-800">
              <i className="fas fa-star mr-1"></i>
              Featured
            </span>
          )}
        </div>

        {/* Creator Info */}
        <div className="absolute top-4 right-4">
          <div className="bg-white/90 backdrop-blur-sm rounded-full px-3 py-1 flex items-center space-x-2">
            <div className="w-6 h-6 bg-primary-100 rounded-full flex items-center justify-center">
              <i className="fas fa-user text-primary-600 text-xs"></i>
            </div>
            <span className="text-xs text-text-primary font-medium">
              {createdBy?.firstName || 'Anonymous'}
            </span>
          </div>
        </div>
      </div>

      {/* Campaign Content */}
      <div className="campaign-card-content">
        {/* Title */}
        <h3 className="campaign-card-title">
          <Link
            to={`/campaigns/${_id}`}
            className="hover:text-primary-600 transition-colors duration-200"
          >
            {title}
          </Link>
        </h3>

        {/* Description */}
        <p className="campaign-card-description">
          {description}
        </p>

        {/* Progress Section */}
        <div className="mb-6">
          <div className="flex justify-between items-end mb-2">
            <div>
              <p className="text-2xl font-bold text-text-primary">
                {formatAmount(raisedAmount)}
              </p>
              <p className="text-sm text-text-secondary">
                raised of {formatAmount(targetAmount)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xl font-semibold text-primary-600">
                {Math.round(progressPercentage)}%
              </p>
              <p className="text-xs text-text-secondary">
                funded
              </p>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${progressPercentage}%` }}
            ></div>
          </div>
        </div>

        {/* Campaign Stats */}
        <div className="flex items-center justify-between text-sm text-text-secondary mb-4">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-1">
              <i className="fas fa-users text-primary-500"></i>
              <span>{campaign.donors || 0} donors</span>
            </div>
            <div className="flex items-center space-x-1">
              <i className="fas fa-clock text-primary-500"></i>
              {daysLeft !== null ? (
                <span className={daysLeft <= 7 ? 'text-red-600 font-medium' : ''}>
                  {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left
                </span>
              ) : (
                <span>No deadline</span>
              )}
            </div>
          </div>
        </div>

        {/* CTA Button */}
        <Link
          to={`/campaigns/${_id}`}
          className="w-full btn btn-primary hover:shadow-button-hover transition-all duration-200"
        >
          <i className="fas fa-heart mr-2"></i>
          Donate Now
        </Link>

        {/* Quick Actions */}
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button
              className="text-text-secondary hover:text-primary-600 transition-colors duration-200"
              title="Save campaign"
            >
              <i className="far fa-bookmark text-lg"></i>
            </button>
            <button
              className="text-text-secondary hover:text-primary-600 transition-colors duration-200"
              title="Share campaign"
            >
              <i className="fas fa-share-alt text-lg"></i>
            </button>
          </div>

          <span className="text-xs text-text-secondary">
            Created {formatDistanceToNow(new Date(campaign.createdAt), { addSuffix: true })}
          </span>
        </div>
      </div>
    </div>
  )
}

export default CampaignCard