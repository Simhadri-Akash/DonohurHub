import React from 'react'
import Navbar from '../../components/Navbar'
import Footer from '../../components/Footer'

const ForgotPassword = () => {
  return (
    <div className="min-h-screen bg-bg-soft-blue flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="container-custom py-12">
          <h1 className="text-4xl font-bold text-text-primary mb-6">ForgotPassword</h1>
          <p className="text-text-secondary">Page coming soon...</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

export default ForgotPassword
