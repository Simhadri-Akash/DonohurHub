import React from 'react'

const ServerError = () => {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-text-primary mb-4">500</h1>
        <p className="text-xl text-text-secondary">Server error</p>
      </div>
    </div>
  )
}

export default ServerError