import React from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const FAQ = () => {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="container-custom py-12">
          <h1 className="text-4xl font-bold text-text-primary mb-6">Frequently Asked Questions</h1>
          <p className="text-text-secondary">FAQ coming soon...</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

export default FAQ