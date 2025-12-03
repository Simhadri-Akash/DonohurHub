import React from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const About = () => {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="container-custom py-12">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-text-primary mb-6">About DonorHub</h1>
            <p className="text-lg text-text-secondary max-w-3xl mx-auto">
              Connecting generous donors with verified campaigns to create real, measurable impact in communities around the world.
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}

export default About