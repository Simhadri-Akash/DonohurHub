// client/src/App.jsx
import { Routes, Route } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";

// Public Pages
import Home from "./pages/Home";
import Campaigns from "./pages/Campaigns";
import CampaignDetail from "./pages/CampaignDetail";
import About from "./pages/About";
import Blog from "./pages/Blog";
import BlogDetail from "./pages/BlogDetail";
import Contact from "./pages/Contact";
import FAQ from "./pages/FAQ";
import Team from "./pages/Team";

// Auth Pages
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import VerifyEmail from "./pages/auth/VerifyEmail";

// Dashboard Pages
import Dashboard from "./pages/dashboard/Dashboard";
import DonorDashboard from "./pages/dashboard/DonorDashboard";
import CreatorDashboard from "./pages/dashboard/CreatorDashboard";
import AdminDashboard from "./pages/dashboard/AdminDashboard";
import AdminFraudHistory from "./pages/dashboard/AdminFraudHistory";
import AdminActivityLogs from "./pages/dashboard/AdminActivityLogs";

// Creator Pages
import CreateCampaign from "./pages/campaigns/CreateCampaign";
import MyCampaigns from "./pages/campaigns/MyCampaigns";
import EditCampaign from "./pages/campaigns/EditCampaign";

// Profile Pages
import Profile from "./pages/profile/Profile";
import Settings from "./pages/profile/Settings";

// Donation Pages
import DonationSuccess from "./pages/donations/DonationSuccess";
import DonationFailed from "./pages/donations/DonationFailed";

// Error Pages
import NotFound from "./pages/errors/NotFound";
import ServerError from "./pages/errors/ServerError";

// Layout
import Layout from "./components/Layout";
import AdminWithdrawals from './pages/admin/AdminWithdrawals';
function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center space-y-4">
          <div className="loading-spinner w-8 h-8" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Routes>
        {/* All main app routes share the Layout */}
        <Route path="/" element={<Layout />}>
          {/* Public routes */}
          <Route index element={<Home />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="campaigns/:id" element={<CampaignDetail />} />
          <Route path="team" element={<Team />} />
          <Route path="about" element={<About />} />
          <Route path="blog" element={<Blog />} />
          <Route path="blog/:id" element={<BlogDetail />} />
          <Route path="contact" element={<Contact />} />
          <Route path="faq" element={<FAQ />} />

          {/* Auth routes */}
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password/:token" element={<ResetPassword />} />
          <Route path="verify-email/:token" element={<VerifyEmail />} />

          {/* Protected routes – any logged-in user */}
          <Route element={<ProtectedRoute />}>
            {/* Unified /dashboard with role-based default */}
            <Route path="dashboard" element={<Dashboard />}>
              <Route
                index
                element={
                  user?.role === "admin" ? (
                    <AdminDashboard />
                  ) : user?.role === "creator" ? (
                    <CreatorDashboard />
                  ) : (
                    <DonorDashboard />
                  )
                }
              />
              <Route path="donor" element={<DonorDashboard />} />
              <Route path="creator" element={<CreatorDashboard />} />
            </Route>

            {/* Creator-only routes (plus admin) */}
            <Route
              path="campaigns/create"
              element={
                <CreateCampaign />
              }
            />
            <Route
              path="campaigns/my"
              element={
                <MyCampaigns />
              }
            />
            <Route
              path="campaigns/edit/:id"
              element={
                <EditCampaign />
              }
            />

            {/* Profile */}
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<Settings />} />
          </Route>

          {/* Admin-only routes (separate group) */}
          <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
            {/* /admin → same dashboard you see inside /dashboard when role=admin */}
            <Route path="admin" element={<AdminDashboard />} />
            {/* /admin/fraud-history */}
            <Route path="admin/fraud-history" element={<AdminFraudHistory />} />
            {/* /admin/logs */}
            <Route path="admin/logs" element={<AdminActivityLogs />} />
          </Route>

          {/* Donation result pages (public URLs) */}
          <Route path="donation/success" element={<DonationSuccess />} />
          <Route path="donation/failed" element={<DonationFailed />} />
        </Route>
        <Route
          path="/dashboard/admin/withdrawals"
          element={
            <ProtectedRoute roles={['admin']}>
              <AdminWithdrawals />
            </ProtectedRoute>
          }
        />
        {/* Error pages */}
        <Route path="/404" element={<NotFound />} />
        <Route path="/500" element={<ServerError />} />

        {/* Catch-all */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

export default App;
