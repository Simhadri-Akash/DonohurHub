import React from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const BlogDetail = () => {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="container-custom py-12">
          <p className="text-text-secondary">Blog post coming soon...</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

export default BlogDetail