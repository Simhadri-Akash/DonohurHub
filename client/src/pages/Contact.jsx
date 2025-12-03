import React from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const Contact = () => {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="container-custom py-12">
          <h1 className="text-4xl font-bold text-text-primary mb-6">Contact Us</h1>
          <p className="text-text-secondary">Get in touch with our team...</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

export default Contact