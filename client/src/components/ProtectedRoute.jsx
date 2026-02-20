// client/src/components/ProtectedRoute.jsx
import React from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const ProtectedRoute = ({ allowedRoles, children }) => {
  const { isAuthenticated, user, loading } = useAuth()
  const location = useLocation()

  // While auth is being checked
  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-bg-soft-blue">
        <div className="flex flex-col items-center space-y-3">
          <div className="loading-spinner w-8 h-8" />
          <p className="text-text-secondary text-sm">Checking your session…</p>
        </div>
      </div>
    )
  }

  // Not logged in → send to login
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: location }}
        replace
      />
    )
  }

  // Role-based protection
  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    // If they are logged in but don’t have permission, send them to dashboard
    return <Navigate to="/dashboard" replace />
  }

  // ✅ If children are provided (like <ProtectedRoute><CreateCampaign/></ProtectedRoute>)
  if (children) {
    return children
  }

  // ✅ If used as a wrapper in routes (<Route element={<ProtectedRoute />}>)
  return <Outlet />
}

export default ProtectedRoute
