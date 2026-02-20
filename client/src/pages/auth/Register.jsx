import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

const Register = () => {
  const navigate = useNavigate()
  const { register, loading } = useAuth()

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    accountType: 'donor', // donor | ngo
    acceptTerms: false,
  })

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleSubmit = async (e) => {
  e.preventDefault()

  if (formData.password !== formData.confirmPassword) {
    alert('Passwords do not match')
    return
  }

  // Split full name into first & last for the API
  const parts = formData.fullName.trim().split(' ')
  const firstName = parts[0] || ''
  const lastName = parts.slice(1).join(' ') || 'User'

  // ✅ Match backend fields
  const payload = {
    firstName,
    lastName,
    email: formData.email.trim(),
    phone: formData.phone.trim(),
    password: formData.password,
    role: formData.accountType === 'ngo' ? 'creator' : 'donor',
  }

  try {
    console.log('Sending register payload:', payload)
    const res = await register(payload) // POST /api/auth/register
    console.log('Register success:', res)
    navigate('/dashboard')
  } catch (err) {
    console.error('Register failed:', err.response?.data || err.message)
  }
}

  return (
    <div className="min-h-screen bg-[#F3F7FF] flex items-center justify-center py-10 px-4">
      <div className="max-w-5xl w-full bg-white rounded-3xl shadow-soft-lg overflow-hidden grid md:grid-cols-2">
        {/* Left panel */}
        <div className="bg-gradient-to-b from-primary-600 to-primary-800 text-white p-8 md:p-10 flex flex-col justify-between">
          <div>
            <h2 className="text-3xl font-bold mb-3">Welcome to DonorHub</h2>
            <p className="text-primary-100 mb-6">
              Create your account to start supporting verified campaigns or
              raise funds for causes that matter to you.
            </p>

            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2">
                <span className="mt-1 w-5 h-5 rounded-full bg-white/10 flex items-center justify-center">
                  <i className="fas fa-check text-xs" />
                </span>
                <span>Support medical, education, hunger, and more causes.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1 w-5 h-5 rounded-full bg-white/10 flex items-center justify-center">
                  <i className="fas fa-check text-xs" />
                </span>
                <span>Track every donation and see the impact you create.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1 w-5 h-5 rounded-full bg-white/10 flex items-center justify-center">
                  <i className="fas fa-check text-xs" />
                </span>
                <span>NGOs can create campaigns and receive secure payouts.</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 text-xs text-primary-100">
            Already have an account?{' '}
            <Link to="/login" className="text-white font-semibold underline">
              Sign in
            </Link>
          </div>
        </div>
        {/* Right panel: form */}
        <div className="p-8 md:p-10">
          <h2 className="text-2xl font-bold text-text-primary mb-1">
            Create your account
          </h2>
          <p className="text-sm text-text-secondary mb-6">
            It only takes a minute to get started.
          </p>

          {/* Account type toggle */}
          <div className="inline-flex bg-[#F1F5FF] rounded-full p-1 mb-6 text-sm">
            <button
              type="button"
              onClick={() =>
                setFormData((prev) => ({ ...prev, accountType: 'donor' }))
              }
              className={`px-4 py-1.5 rounded-full font-semibold transition-all ${
                formData.accountType === 'donor'
                  ? 'bg-white text-primary-600 shadow-soft'
                  : 'text-text-secondary'
              }`}
            >
              Individual Donor
            </button>
            <button
              type="button"
              onClick={() =>
                setFormData((prev) => ({ ...prev, accountType: 'ngo' }))
              }
              className={`px-4 py-1.5 rounded-full font-semibold transition-all ${
                formData.accountType === 'ngo'
                  ? 'bg-white text-primary-600 shadow-soft'
                  : 'text-text-secondary'
              }`}
            >
              NGO / Organisation
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="form-label">Full Name*</label>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                className="form-input"
                placeholder="Enter your full name"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="form-label">Email ID*</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div>
                <label className="form-label">Phone Number*</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="10-digit mobile number"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="form-label">Password*</label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="Enter password"
                  required
                />
              </div>
              <div>
                <label className="form-label">Confirm Password*</label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="Re-enter password"
                  required
                />
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                id="acceptTerms"
                name="acceptTerms"
                checked={formData.acceptTerms}
                onChange={handleChange}
                className="mt-0.5"
                required
              />
              <label htmlFor="acceptTerms">
                I agree to the{' '}
                <span className="text-primary-600 font-semibold cursor-pointer">
                  Terms & Conditions
                </span>{' '}
                and{' '}
                <span className="text-primary-600 font-semibold cursor-pointer">
                  Privacy Policy
                </span>
                .
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center
                         rounded-full bg-primary-600 hover:bg-primary-700
                         text-white font-semibold py-3 shadow-button hover:shadow-button-hover
                         transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating account...' : 'Sign Up'}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center my-5">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="px-3 text-xs text-text-secondary uppercase tracking-wide">
              or sign up with
            </span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          {/* Social buttons (UI only for now) */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button className="flex-1 inline-flex items-center justify-center gap-2 border border-gray-200 rounded-full py-2.5 text-sm font-semibold text-[#1877F2] hover:bg-blue-50 transition-all">
              <i className="fab fa-facebook-f" />
              Sign up with Facebook
            </button>
            <button className="flex-1 inline-flex items-center justify-center gap-2 border border-gray-200 rounded-full py-2.5 text-sm font-semibold text-[#DB4437] hover:bg-red-50 transition-all">
              <i className="fab fa-google" />
              Sign up with Google
            </button>
          </div>

          <p className="mt-5 text-xs text-text-secondary text-center">
            Already registered?{' '}
            <Link to="/login" className="text-primary-600 font-semibold">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

export default Register
