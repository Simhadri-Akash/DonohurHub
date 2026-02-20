// client/src/pages/campaigns/CreateCampaign.jsx
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { campaignsAPI } from '../../services/api'
import toast from 'react-hot-toast'

const steps = [
  'Basic Details',
  'Story & Media',
  'Goal & Timeline',
  'Review & Publish',
]

const categories = [
  'Education',
  'Healthcare',
  'Disaster Relief',
  'Environment',
  'Children',
  'Women Empowerment',
  'Animal Welfare',
  'Elderly Care',
  'Clean Water',
]

const CreateCampaign = () => {
  const navigate = useNavigate()
  const { user } = useAuth()

  const [currentStep, setCurrentStep] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  const [formData, setFormData] = useState({
    title: '',
    category: '',
    shortDescription: '',
    story: '',
    targetAmount: '',
    minimumDonation: 100,
    endDate: '',
    location: '',
    coverImage: '',
    ngoName: '',
    isTaxBenefit: false,
    consent: false,
  })

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const nextStep = () => {
    // quick validations per step
    if (currentStep === 0) {
      if (!formData.title.trim()) {
        return toast.error('Please enter a campaign title')
      }
      if (formData.title.trim().length < 10) {
        return toast.error('Title must be at least 10 characters')
      }
      if (!formData.category) {
        return toast.error('Please choose a category')
      }
      if (!formData.shortDescription.trim()) {
        return toast.error('Please add a short description')
      }
    }

    if (currentStep === 1) {
      if (!formData.story.trim() || formData.story.trim().length < 50) {
        return toast.error('Please tell the full story of your campaign (min 50 chars)')
      }
    }

    if (currentStep === 2) {
      if (!formData.targetAmount || Number(formData.targetAmount) <= 0) {
        return toast.error('Please set a valid target amount')
      }
      // server-side validation requires targetAmount >= 1000 (campaignValidation)
      if (Number(formData.targetAmount) < 1000) {
        return toast.error('Target amount must be at least ₹1000')
      }
      if (!formData.endDate) {
        return toast.error('Please choose a campaign end date')
      }
    }

    setCurrentStep((s) => Math.min(s + 1, steps.length - 1))
  }

  const prevStep = () => {
    setCurrentStep((s) => Math.max(s - 1, 0))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!formData.consent) {
      return toast.error('Please confirm that all details are correct')
    }

    // Build payload carefully to match server expectations:
    // - description is required and must be 50-5000 chars
    // - category must match server enum strings
    // - targetAmount must be numeric and >= server minimum
    // - endDate must be a valid ISO date in future per server validation
    // - location should be an object (only include if provided)
    // - images: server expects an array 'images' (we map coverImage -> images[0] if present)
    const description = formData.story.trim()
    if (description.length < 50) {
      return toast.error('Campaign description must be at least 50 characters')
    }

    const payload = {
      title: formData.title.trim(),
      category: formData.category,
      description,
      targetAmount: Number(formData.targetAmount),
      minimumDonation: Number(formData.minimumDonation) || 100,
      endDate: formData.endDate ? new Date(formData.endDate).toISOString() : undefined,
      // location in server schema is an object; send city if user provided a simple string
      location: formData.location ? { city: formData.location.trim() } : undefined,
      tags: [], // optional: add logic to let users add tags later
      urgent: false,
      isFeatured: false,
      // images array: if user provided a single coverImage URL, include it as first image
      images: formData.coverImage ? [formData.coverImage.trim()] : [],
      // optional metadata
      ngoName: formData.ngoName?.trim() || undefined,
      isTaxBenefit: formData.isTaxBenefit,
      summary: formData.shortDescription?.trim() || undefined,
    }

    try {
      setSubmitting(true)
      const res = await campaignsAPI.create(payload)

      toast.success('Campaign created successfully!')
      const createdId = res?.data?.data?.campaign?._id
      if (createdId) {
        navigate(`/campaigns/${createdId}`)
      } else {
        navigate('/campaigns/my')
      }
    } catch (err) {
      console.error('Failed to create campaign', err)

      // If server sent validation details (express-validator wrapper returns details array), display them
      const serverData = err?.response?.data
      if (serverData?.details && Array.isArray(serverData.details)) {
        serverData.details.forEach((d) => {
          toast.error(`${d.field}: ${d.message}`)
        })
      } else if (serverData?.error) {
        toast.error(serverData.error)
      } else if (serverData?.message) {
        toast.error(serverData.message)
      } else {
        toast.error('Failed to create campaign. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  // If someone somehow reaches this page as a donor (should be blocked by route)
  if (user && user.role === 'donor') {
    return (
      <main className="min-h-[60vh] bg-bg-soft-blue py-10">
        <div className="container-custom">
          <div className="bg-white rounded-card shadow-soft p-6 text-center">
            <h1 className="text-xl font-semibold text-text-primary mb-2">
              Campaign creation is only for creators
            </h1>
            <p className="text-text-secondary text-sm">
              Your account is currently a donor account. Please contact support
              if you need creator access.
            </p>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-[60vh] bg-bg-soft-blue py-10">
      <div className="container-custom max-w-5xl">
        <header className="mb-6">
          <p className="text-xs uppercase tracking-wide text-primary-600 font-semibold mb-1">
            Create Campaign
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-text-primary mb-1">
            Let’s set up your fundraising campaign
          </h1>
          <p className="text-sm text-text-secondary">
            Complete the steps below to publish your campaign and start receiving
            donations.
          </p>
        </header>

        {/* Stepper */}
        <div className="mb-6">
          <ol className="flex flex-col md:flex-row md:items-center gap-3 md:gap-0 md:justify-between">
            {steps.map((label, index) => {
              const isActive = index === currentStep
              const isCompleted = index < currentStep

              return (
                <li
                  key={label}
                  className="flex-1 flex items-center md:justify-center"
                >
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border transition-all ${
                        isCompleted
                          ? 'bg-primary-600 text-white border-primary-600'
                          : isActive
                          ? 'bg-primary-50 text-primary-600 border-primary-600'
                          : 'bg-white text-text-secondary border-gray-300'
                      }`}
                    >
                      {isCompleted ? (
                        <i className="fas fa-check text-[10px]" />
                      ) : (
                        index + 1
                      )}
                    </div>
                    <span
                      className={`text-xs md:text-sm font-medium ${
                        isActive ? 'text-primary-700' : 'text-text-secondary'
                      }`}
                    >
                      {label}
                    </span>
                  </div>

                  {index < steps.length - 1 && (
                    <div className="hidden md:block flex-1 h-px bg-gray-200 mx-3" />
                  )}
                </li>
              )
            })}
          </ol>
        </div>

        {/* Form card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-card shadow-soft p-6 space-y-6"
        >
          {/* Step content (inlined instead of separate component) */}
          {currentStep === 0 && (
            <div className="space-y-5">
              <div>
                <label className="form-label">Campaign Title*</label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="e.g. Support Clean Water Initiatives in Rural Villages"
                  required
                />
                <p className="text-xs text-text-secondary mt-1">
                  Title must be at least 10 characters.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="form-label">Category*</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    className="form-input"
                    required
                  >
                    <option value="">Select a category</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label">Location (optional)</label>
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    className="form-input"
                    placeholder="City (will be saved as city in campaign location)"
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Short Description*</label>
                <textarea
                  name="shortDescription"
                  value={formData.shortDescription}
                  onChange={handleChange}
                  className="form-input min-h-[90px]"
                  maxLength={180}
                  placeholder="In one or two sentences, explain why this campaign matters."
                  required
                />
                <p className="mt-1 text-[11px] text-text-secondary">
                  {formData.shortDescription.length}/180 characters
                </p>
              </div>
            </div>
          )}

          {currentStep === 1 && (
            <div className="space-y-5">
              <div>
                <label className="form-label">Tell your campaign story*</label>
                <textarea
                  name="story"
                  value={formData.story}
                  onChange={handleChange}
                  className="form-input min-h-[180px]"
                  placeholder="Share the background, who will benefit, and how the funds will be used..."
                  required
                />
                <p className="text-xs text-text-secondary mt-1">
                  Story/description must be at least 50 characters (server requirement).
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="form-label">Cover Image URL</label>
                  <input
                    type="url"
                    name="coverImage"
                    value={formData.coverImage}
                    onChange={handleChange}
                    className="form-input"
                    placeholder="Paste an image URL for your campaign banner"
                  />
                  <p className="mt-1 text-[11px] text-text-secondary">
                    You can add Cloudinary or Unsplash image URLs here.
                  </p>
                </div>

                <div>
                  <label className="form-label">NGO / Organisation Name</label>
                  <input
                    type="text"
                    name="ngoName"
                    value={formData.ngoName}
                    onChange={handleChange}
                    className="form-input"
                    placeholder="Registered NGO / organisation (if any)"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  id="isTaxBenefit"
                  name="isTaxBenefit"
                  checked={formData.isTaxBenefit}
                  onChange={handleChange}
                  className="mt-0.5"
                />
                <label htmlFor="isTaxBenefit" className="text-text-secondary">
                  Donations to this campaign are eligible for{' '}
                  <span className="font-semibold">tax benefits</span> (80G / local
                  regulation).
                </label>
              </div>
            </div>
          )}

          {currentStep === 2 && (
            <div className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="form-label">Target Amount (₹)*</label>
                  <input
                    type="number"
                    name="targetAmount"
                    value={formData.targetAmount}
                    onChange={handleChange}
                    className="form-input"
                    min={1000}
                    step={500}
                    placeholder="e.g. 250000"
                    required
                  />
                </div>

                <div>
                  <label className="form-label">Minimum Donation (₹)</label>
                  <input
                    type="number"
                    name="minimumDonation"
                    value={formData.minimumDonation}
                    onChange={handleChange}
                    className="form-input"
                    min={50}
                    step={50}
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="form-label">End Date*</label>
                  <input
                    type="date"
                    name="endDate"
                    value={formData.endDate}
                    onChange={handleChange}
                    className="form-input"
                    required
                  />
                </div>
                <div className="flex items-center text-xs text-text-secondary">
                  Choose when your campaign should end. You’ll still be able to
                  extend it later.
                </div>
              </div>

              <div className="bg-bg-soft-blue rounded-card p-4 text-xs text-text-secondary">
                <h4 className="font-semibold text-text-primary mb-1">
                  Tips for a successful campaign
                </h4>
                <ul className="list-disc list-inside space-y-1">
                  <li>Set a realistic goal based on actual costs.</li>
                  <li>Keep supporters updated with progress and photos.</li>
                  <li>Share the campaign link on WhatsApp and social media.</li>
                </ul>
              </div>
            </div>
          )}

          {currentStep === 3 && (
            <div className="space-y-5">
              <div className="bg-white rounded-card border border-gray-100 p-4 space-y-3">
                <h3 className="text-base font-semibold text-text-primary">
                  Campaign Summary
                </h3>

                <div className="grid gap-3 text-sm md:grid-cols-2">
                  <div>
                    <strong>Title</strong>
                    <div className="text-text-secondary">{formData.title}</div>
                  </div>
                  <div>
                    <strong>Category</strong>
                    <div className="text-text-secondary">{formData.category}</div>
                  </div>
                  <div>
                    <strong>Target</strong>
                    <div className="text-text-secondary">₹{formData.targetAmount}</div>
                  </div>
                  <div>
                    <strong>End Date</strong>
                    <div className="text-text-secondary">{formData.endDate}</div>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 text-xs text-text-secondary">
                <input
                  type="checkbox"
                  id="consent"
                  name="consent"
                  checked={formData.consent}
                  onChange={handleChange}
                  className="mt-0.5"
                />
                <label htmlFor="consent">
                  I confirm that all details are accurate and I agree to DonorHub’s{' '}
                  <span className="text-primary-600 font-semibold cursor-pointer">
                    Terms of Service
                  </span>{' '}
                  and{' '}
                  <span className="text-primary-600 font-semibold cursor-pointer">
                    Campaign Guidelines
                  </span>
                  .
                </label>
              </div>
            </div>
          )}

          {/* Footer buttons */}
          <div className="flex justify-between pt-4 border-t border-gray-100 mt-4">
            <button
              type="button"
              onClick={prevStep}
              disabled={currentStep === 0}
              className="btn btn-outline disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Back
            </button>

            {currentStep < steps.length - 1 ? (
              <button
                type="button"
                onClick={nextStep}
                className="btn btn-primary"
              >
                Next step
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary inline-flex items-center gap-2 disabled:opacity-60"
              >
                {submitting && (
                  <span className="w-4 h-4 border-2 border-white/60 border-t-transparent rounded-full animate-spin" />
                )}
                {submitting ? 'Publishing...' : 'Publish Campaign'}
              </button>
            )}
          </div>
        </form>
      </div>
    </main>
  )
}

export default CreateCampaign
