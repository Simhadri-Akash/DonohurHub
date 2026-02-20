// client/src/components/CampaignCard.jsx
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDistanceToNow, parseISO, isValid } from 'date-fns'

const CampaignCard = ({ campaign, featured = false }) => {
  const [imageError, setImageError] = useState(false)

  // robust field extraction with fallbacks
  const {
    _id,
    title = 'Untitled',
    description = '',
    category = '',
    targetAmount = 0,
    currentAmount = 0, // backend name
    donorCount = 0,
    endDate = null,
    createdAt = null,
    mainImage,
    images = [],
    urgency,
    creatorId = null
  } = campaign || {}

  // choose an image URL (prefer mainImage, then images[0])
  const imageUrl = (!imageError && (mainImage || (Array.isArray(images) && images.length > 0 ? images[0] : null))) || null
  const safeTarget = Number(targetAmount) || 0
  const safeRaised = Number(currentAmount) || 0
  // Calculate progress percentage (guard division by zero)
  const progressPercentage = targetAmount > 0 ? Math.min((Number(currentAmount || 0) / Number(targetAmount || 0)) * 100, 100) : 0

  // Calculate days left safely
  let daysLeft = null
  if (endDate) {
    let parsed = typeof endDate === 'string' ? parseISO(endDate) : new Date(endDate)
    if (isValid(parsed)) {
      const msPerDay = 1000 * 60 * 60 * 24
      daysLeft = Math.max(0, Math.ceil((parsed.getTime() - Date.now()) / msPerDay))
    }
  }

  const formatAmount = (amount) => {
    const n = Number(amount || 0)
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(n)
  }

  const getUrgencyColor = () => {
    switch (urgency) {
      case 'critical': return 'bg-red-100 text-red-800'
      case 'high': return 'bg-orange-100 text-orange-800'
      case 'medium': return 'bg-yellow-100 text-yellow-800'
      case 'low': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  // created label safe
  let createdLabel = 'Unknown'
  if (createdAt) {
    const rawCreated = typeof createdAt === 'string' ? parseISO(createdAt) : new Date(createdAt)
    if (isValid(rawCreated)) {
      createdLabel = formatDistanceToNow(rawCreated, { addSuffix: true })
    }
  }

  return (
    <div className={`campaign-card ${featured ? 'ring-2 ring-primary-500' : ''}`}>
      <div className="relative">
        {imageUrl ? (
          <img
            src={imageUrl}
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

        <div className="absolute top-4 left-4 flex flex-col gap-2">
          <span className="badge badge-primary"><i className="fas fa-tag mr-1"></i>{category}</span>
          {urgency && <span className={`badge ${getUrgencyColor()}`}><i className="fas fa-exclamation-triangle mr-1"></i>{urgency.charAt(0).toUpperCase() + urgency.slice(1)}</span>}
          {featured && <span className="badge bg-yellow-100 text-yellow-800"><i className="fas fa-star mr-1"></i>Featured</span>}
        </div>

        <div className="absolute top-4 right-4">
          <div className="bg-white/90 backdrop-blur-sm rounded-full px-3 py-1 flex items-center space-x-2">
            <div className="w-6 h-6 bg-primary-100 rounded-full flex items-center justify-center">
              <i className="fas fa-user text-primary-600 text-xs"></i>
            </div>
            <span className="text-xs text-text-primary font-medium">
              {creatorId?.firstName || creatorId?.name || 'Anonymous'}
            </span>
          </div>
        </div>
      </div>

      <div className="campaign-card-content">
        <h3 className="campaign-card-title">
          <Link to={`/campaigns/${_id}`} className="hover:text-primary-600 transition-colors duration-200">{title}</Link>
        </h3>

        <p className="campaign-card-description">{description}</p>

        <div className="mb-6">
          <div className="flex justify-between items-end mb-2">
            <div>
              <p className="text-2xl font-bold text-text-primary">{formatAmount(currentAmount)}</p>
              <p className="text-sm text-text-secondary">raised of {formatAmount(targetAmount)}</p>
            </div>
            <div className="text-right">
              <p className="text-xl font-semibold text-primary-600">{Math.round(progressPercentage)}%</p>
              <p className="text-xs text-text-secondary">funded</p>
            </div>
          </div>

          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progressPercentage}%` }} />
          </div>
        </div>

        <div className="flex items-center justify-between text-sm text-text-secondary mb-4">
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-1">
              <i className="fas fa-users text-primary-500"></i>
              <span>{Number(donorCount || 0)} donors</span>
            </div>
            <div className="flex items-center space-x-1">
              <i className="fas fa-clock text-primary-500"></i>
              {daysLeft !== null ? <span className={daysLeft <= 7 ? 'text-red-600 font-medium' : ''}>{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left</span> : <span>No deadline</span>}
            </div>
          </div>
        </div>

        <Link to={`/campaigns/${_id}`} className="w-full btn btn-primary hover:shadow-button-hover transition-all duration-200">
          <i className="fas fa-heart mr-2" /> Donate Now
        </Link>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button className="text-text-secondary hover:text-primary-600"><i className="far fa-bookmark text-lg"></i></button>
            <button className="text-text-secondary hover:text-primary-600"><i className="fas fa-share-alt text-lg"></i></button>
          </div>

          <span className="text-xs text-text-secondary">Created {createdLabel}</span>
        </div>
      </div>
    </div>
  )
}

export default CampaignCard
