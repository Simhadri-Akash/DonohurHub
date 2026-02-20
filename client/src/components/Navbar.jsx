import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useSocket } from '../context/SocketContext'
import logo from '../assets/logo.png'; // or .svg, .jpg, etc.

const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth()
  const { connected } = useSocket()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isProfileMenuOpen && !event.target.closest('.profile-menu')) {
        setIsProfileMenuOpen(false)
      }
      if (isMenuOpen && !event.target.closest('.mobile-menu')) {
        setIsMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isMenuOpen, isProfileMenuOpen])

  const handleLogout = async () => {
    await logout()
    navigate('/')
    setIsProfileMenuOpen(false)
  }

  const isActivePath = (path) => {
    if (path === '/') {
      return location.pathname === '/'
    }
    return location.pathname.startsWith(path)
  }

  // EXACT navigation links as specified
  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'About Us', path: '/about' },
    { name: 'Explore Campaign', path: '/campaigns' },
    { name: 'Team', path: '/team' },
    { name: 'Blog', path: '/blog' },
  ]

  const getDashboardLink = () => {
    if (!user) return '/dashboard'
    switch (user.role) {
      case 'admin':
        return '/dashboard/'
      case 'creator':
        return '/dashboard/creator'
      default:
        return '/dashboard/donor'
    }
  }

  return (
    <nav className="navbar">
      <div className="container-custom">
        <div className="flex justify-between items-center h-16">
          {/* Logo - Left side */}
          <Link to="/" className="flex items-center space-x-2">
             <img src={logo} alt="donorhub" />
          </Link>

          {/* Desktop Navigation - Center */}
          <div className="hidden lg:flex items-center space-x-8">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`nav-link ${isActivePath(link.path) ? 'active' : ''}`}
              >
                {link.name}
              </Link>
            ))}
          </div>

          {/* Right side actions */}
          <div className="hidden md:flex items-center space-x-4">
            {/* Connection Status */}
            <div className="flex items-center space-x-2">
              <div className={`w-2 h-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}></div>
              <span className="text-xs text-text-secondary">
                {connected ? 'Connected' : 'Offline'}
              </span>
            </div>

            {isAuthenticated() ? (
              <>
                {/* Profile Menu */}
                <div className="relative profile-menu">
                  <button
                    onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                    className="flex items-center space-x-2 text-text-secondary hover:text-primary-600 focus:outline-none transition-colors duration-200"
                  >
                    {user?.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.fullName}
                        className="w-8 h-8 rounded-full"
                      />
                    ) : (
                      <div className="w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center text-white font-medium">
                        {user?.firstName?.[0] || 'U'}
                      </div>
                    )}
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {isProfileMenuOpen && (
                    <div className="dropdown-content">
                      <div className="px-4 py-2 border-b border-gray-100">
                        <p className="text-sm font-medium text-text-primary">{user?.fullName}</p>
                        <p className="text-xs text-text-secondary">{user?.email}</p>
                        <span className="badge badge-primary text-xs mt-1">
                          {user?.role?.toUpperCase()}
                        </span>
                      </div>
                      <Link
                        to="/profile"
                        className="dropdown-item"
                        onClick={() => setIsProfileMenuOpen(false)}
                      >
                        Profile
                      </Link>
                      <Link
                        to={getDashboardLink()}
                        className="dropdown-item"
                        onClick={() => setIsProfileMenuOpen(false)}
                      >
                        Dashboard
                      </Link>

                      {user?.role === 'admin' && (
                        <Link
                          to="/dashboard/admin/withdrawals"
                          className="dropdown-item"
                          onClick={() => setIsProfileMenuOpen(false)}
                        >
                          Withdrawal Requests
                        </Link>
                      )}

                      <div className="border-t border-gray-100">
                        <button
                          onClick={handleLogout}
                          className="dropdown-item text-red-600 hover:bg-red-50"
                        >
                          Logout
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* "Sign In" Button - Outlined */}
                <Link to="/login" className="btn btn-outline">
                  Sign In
                </Link>

                {/* "Start a Campaign" Button - Solid fill, rounded */}
                <Link to="/register" className="btn btn-primary">
                  Start a Campaign
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden mobile-menu">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="text-text-secondary hover:text-primary-600 focus:outline-none transition-colors duration-200"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {isMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {isMenuOpen && (
          <div className="lg:hidden border-t border-gray-100 py-4">
            <div className="flex flex-col space-y-3">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`nav-link ${isActivePath(link.path) ? 'active' : ''}`}
                  onClick={() => setIsMenuOpen(false)}
                >
                  {link.name}
                </Link>
              ))}

              {isAuthenticated() ? (
                <>
                  <div className="border-t border-gray-200 pt-3 space-y-3">
                    <div className="flex items-center space-x-2 mb-3 px-3">
                      {user?.avatar ? (
                        <img
                          src={user.avatar}
                          alt={user.fullName}
                          className="w-8 h-8 rounded-full"
                        />
                      ) : (
                        <div className="w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center text-white font-medium">
                          {user?.firstName?.[0] || 'U'}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-medium text-text-primary">{user?.fullName}</p>
                        <p className="text-xs text-text-secondary">{user?.role?.toUpperCase()}</p>
                      </div>
                    </div>

                    <Link
                      to={getDashboardLink()}
                      className="nav-link"
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Dashboard
                    </Link>

                    {user?.role === 'admin' && (
                      <Link
                        to="/dashboard/admin/withdrawals"
                        className="nav-link"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Withdrawal Requests
                      </Link>
                    )}


                    <Link
                      to="/profile"
                      className="nav-link"
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Profile
                    </Link>

                    <button
                      onClick={handleLogout}
                      className="nav-link text-left text-red-600 hover:text-red-700"
                    >
                      Logout
                    </button>
                  </div>
                </>
              ) : (
                <div className="border-t border-gray-200 pt-3 space-y-3">
                  <Link
                    to="/login"
                    className="btn btn-outline w-full"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    className="btn btn-primary w-full"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Start a Campaign
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  )
}

export default Navbar