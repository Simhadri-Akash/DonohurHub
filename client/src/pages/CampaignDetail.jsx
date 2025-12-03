import React from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import LoadingSpinner from '../components/LoadingSpinner'

const CampaignDetail = () => {
  return (
    <div className="min-h-screen bg-bg-soft-blue flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="container-custom py-12">
          <div className="text-center">
            <LoadingSpinner size="lg" text="Loading campaign details..." />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}

export default CampaignDetail