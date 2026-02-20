import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import StartCampaignButton from './StartCampaignButton'   // ✅ add this

const HeroSection = () => {
  const [currentSlide, setCurrentSlide] = useState(0)

  const heroSlides = [
    {
      id: 1,
      title: "Support Clean Water Initiatives",
      subtitle: "Help communities gain access to safe, clean drinking water. Every contribution transforms lives.",
      ctaPrimary: "Donate Now",
      ctaSecondary: "Start Campaign",
      image: "https://res.cloudinary.com/dgu2swfnc/image/upload/v1765215882/cleanwater_tyvb1z.jpg",
      overlay: true
    },
    {
      id: 2,
      title: "Empower Education for All",
      subtitle: "Join us in providing quality education to underprivileged children around the world.",
      ctaPrimary: "Support Education",
      ctaSecondary: "Learn More",
      image: "https://res.cloudinary.com/dgu2swfnc/image/upload/v1765436618/education_jnaa3g.jpg",
      overlay: true
    },
    {
      id: 3,
      title: "Healthcare for Every Child",
      subtitle: "Your donations provide essential medical care to children in need across the globe.",
      ctaPrimary: "Save Lives",
      ctaSecondary: "View Impact",
      image: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=1200&h=600&fit=crop&crop=entropy&auto=format",
      overlay: true
    }
  ]

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % heroSlides.length)
    }, 5000)

    return () => clearInterval(timer)
  }, [heroSlides.length])

  const goToSlide = (index) => setCurrentSlide(index)
  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % heroSlides.length)
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)

  const currentHero = heroSlides[currentSlide]

  return (
    <section className="hero-section relative h-screen min-h-[600px] overflow-hidden">
      {/* Background Image with Overlay */}
      <div className="absolute inset-0">
        <img
          src={currentHero.image}
          alt={currentHero.title}
          className="w-full h-full object-cover"
        />
        {currentHero.overlay && (
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/60"></div>
        )}
      </div>

      {/* Hero Content */}
      <div className="relative z-10 h-full flex items-center">
        <div className="container-custom">
          <div className="max-w-4xl mx-auto text-center text-white">
            <h1 className="hero-title text-white mb-6 animate-fade-in">
              {currentHero.title}
            </h1>

            <p className="hero-subtitle text-white mb-8 animate-slide-up">
              {currentHero.subtitle}
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center animate-slide-up">
              {/* Primary – always go to campaigns list */}
              <Link
                to="/campaigns"
                className="btn btn-white btn-lg text-primary-600 hover:bg-gray-100"
              >
                <i className="fas fa-heart mr-2"></i>
                {currentHero.ctaPrimary}
              </Link>

              {/* Secondary – uses auth-aware StartCampaignButton */}
              <StartCampaignButton
                className="btn btn-outline border-white text-white hover:bg-white hover:text-primary-600 btn-lg"
              />
            </div>

            {/* Trust Indicators */}
            <div className="mt-12 flex flex-wrap justify-center items-center gap-8 text-white">
              <div className="flex items-center space-x-2">
                <i className="fas fa-shield-alt text-2xl"></i>
                <span className="text-sm font-medium">Secure Donations</span>
              </div>
              <div className="flex items-center space-x-2">
                <i className="fas fa-check-circle text-2xl"></i>
                <span className="text-sm font-medium">Verified Campaigns</span>
              </div>
              <div className="flex items-center space-x-2">
                <i className="fas fa-chart-line text-2xl"></i>
                <span className="text-sm font-medium">Real-time Impact</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* (rest of your slide nav + scroll indicator stays the same) */}
      {/* ... */}
    </section>
  )
}

export default HeroSection
