import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const StartCampaignButton = ({ className = '' }) => {
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()

  const handleClick = () => {
    // 1) Not logged in → go to register
    if (!isAuthenticated) {
      navigate('/register?from=start-campaign')
      return
    }

    // 2) Logged in creator / admin → go to create campaign
    if (user?.role === 'creator' || user?.role === 'admin') {
      navigate('/campaigns/create')
      return
    }

    // 3) Logged in donor → later we can show NGO onboarding
    // For now just send them to dashboard or show a message
    alert('You are logged in as a donor. NGO / Organisation accounts can create campaigns.')
    // or navigate('/dashboard')
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={
        className ||
        'px-8 py-3 rounded-full bg-primary-600 hover:bg-primary-700 text-white font-semibold shadow-button hover:shadow-button-hover transition-all'
      }
    >
      Start a Campaign
    </button>
  )
}

export default StartCampaignButton
