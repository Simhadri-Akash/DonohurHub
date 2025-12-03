import { Routes, Route } from 'react-router-dom'
import { useContext } from 'react'
import { AuthContext } from './context/AuthContext'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import ProtectedRoute from './components/ProtectedRoute'

// Public Pages
import Home from './pages/Home'
import Campaigns from './pages/Campaigns'
import CampaignDetail from './pages/CampaignDetail'
import About from './pages/About'
import Blog from './pages/Blog'
import BlogDetail from './pages/BlogDetail'
import Contact from './pages/Contact'
import FAQ from './pages/FAQ'

// Auth Pages
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import ForgotPassword from './pages/auth/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword'
import VerifyEmail from './pages/auth/VerifyEmail'

// Dashboard Pages
import Dashboard from './pages/dashboard/Dashboard'
import DonorDashboard from './pages/dashboard/DonorDashboard'
import CreatorDashboard from './pages/dashboard/CreatorDashboard'
import AdminDashboard from './pages/dashboard/AdminDashboard'

// Creator Pages
import CreateCampaign from './pages/campaigns/CreateCampaign'
import MyCampaigns from './pages/campaigns/MyCampaigns'
import EditCampaign from './pages/campaigns/EditCampaign'

// Profile Pages
import Profile from './pages/profile/Profile'
import Settings from './pages/profile/Settings'

// Donation Pages
import DonationSuccess from './pages/donations/DonationSuccess'
import DonationFailed from './pages/donations/DonationFailed'

// Error Pages
import NotFound from './pages/errors/NotFound'
import ServerError from './pages/errors/ServerError'

// Layout Components
import Layout from './components/Layout'
import AuthLayout from './components/AuthLayout'

function App() {
  const { user, loading } = useContext(AuthContext)

  // Show loading spinner while checking authentication
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center space-y-4">
          <div className="loading-spinner w-8 h-8"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="campaigns/:id" element={<CampaignDetail />} />
          <Route path="about" element={<About />} />
          <Route path="blog" element={<Blog />} />
          <Route path="blog/:id" element={<BlogDetail />} />
          <Route path="contact" element={<Contact />} />
          <Route path="faq" element={<FAQ />} />

          {/* Auth Routes */}
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password/:token" element={<ResetPassword />} />
          <Route path="verify-email/:token" element={<VerifyEmail />} />

          {/* Protected Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="dashboard" element={<Dashboard />}>
              {/* Redirect to appropriate dashboard based on role */}
              <Route index element={
                user?.role === 'admin' ? <AdminDashboard /> :
                user?.role === 'creator' ? <CreatorDashboard /> :
                <DonorDashboard />
              } />

              {/* Role-specific dashboard routes */}
              <Route path="donor" element={<DonorDashboard />} />
              <Route path="creator" element={<CreatorDashboard />} />
              <Route path="admin" element={<AdminDashboard />} />
            </Route>

            {/* Creator-only Routes */}
            <Route path="campaigns/create" element={
              <ProtectedRoute allowedRoles={['creator', 'admin']}>
                <CreateCampaign />
              </ProtectedRoute>
            } />

            <Route path="campaigns/my" element={
              <ProtectedRoute allowedRoles={['creator', 'admin']}>
                <MyCampaigns />
              </ProtectedRoute>
            } />

            <Route path="campaigns/edit/:id" element={
              <ProtectedRoute allowedRoles={['creator', 'admin']}>
                <EditCampaign />
              </ProtectedRoute>
            } />

            {/* Profile Routes */}
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<Settings />} />

            {/* Admin-only Routes */}
            <Route path="admin/*" element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            } />
          </Route>

          {/* Donation Result Pages */}
          <Route path="donation/success" element={<DonationSuccess />} />
          <Route path="donation/failed" element={<DonationFailed />} />
        </Route>

        {/* Error Routes */}
        <Route path="/404" element={<NotFound />} />
        <Route path="/500" element={<ServerError />} />

        {/* Catch all route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  )
}

export default App