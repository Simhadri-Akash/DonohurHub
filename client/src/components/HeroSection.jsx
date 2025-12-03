import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'

const HeroSection = () => {
  const [currentSlide, setCurrentSlide] = useState(0)

  // Hero data matching exact specifications
  const heroSlides = [
    {
      id: 1,
      title: "Support Clean Water Initiatives",
      subtitle: "Help communities gain access to safe, clean drinking water. Every contribution transforms lives.",
      ctaPrimary: "Donate Now",
      ctaSecondary: "Start Campaign",
      image: "https://images.unsplash.com/photo-1542332204-1d2a60761a37?w=1200&h=600&fit=crop&crop=entropy&auto=format",
      overlay: true
    },
    {
      id: 2,
      title: "Empower Education for All",
      subtitle: "Join us in providing quality education to underprivileged children around the world.",
      ctaPrimary: "Support Education",
      ctaSecondary: "Learn More",
      image: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1200&h=600&fit=crop&crop=entropy&auto=format",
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
    }, 5000) // Auto-advance every 5 seconds

    return () => clearInterval(timer)
  }, [heroSlides.length])

  const goToSlide = (index) => {
    setCurrentSlide(index)
  }

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % heroSlides.length)
  }

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
  }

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
            {/* Animated Title */}
            <h1 className="hero-title text-white mb-6 animate-fade-in">
              {currentHero.title}
            </h1>

            {/* Subtitle */}
            <p className="hero-subtitle text-white mb-8 animate-slide-up">
              {currentHero.subtitle}
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center animate-slide-up">
              <Link
                to="/campaigns"
                className="btn btn-white btn-lg text-primary-600 hover:bg-gray-100"
              >
                <i className="fas fa-heart mr-2"></i>
                {currentHero.ctaPrimary}
              </Link>

              <Link
                to="/register"
                className="btn btn-outline border-white text-white hover:bg-white hover:text-primary-600 btn-lg"
              >
                <i className="fas fa-rocket mr-2"></i>
                {currentHero.ctaSecondary}
              </Link>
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

      {/* Slide Navigation */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 z-20">
        <div className="flex items-center space-x-3">
          {/* Previous Button */}
          <button
            onClick={prevSlide}
            className="w-10 h-10 bg-white/20 backdrop-blur-sm border border-white/30 rounded-full flex items-center justify-center text-white hover:bg-white/30 transition-all duration-200"
            aria-label="Previous slide"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Slide Indicators */}
          <div className="flex items-center space-x-2">
            {heroSlides.map((_, index) => (
              <button
                key={index}
                onClick={() => goToSlide(index)}
                className={`w-3 h-3 rounded-full transition-all duration-300 ${
                  currentSlide === index
                    ? 'bg-white w-8'
                    : 'bg-white/50 hover:bg-white/70'
                }`}
                aria-label={`Go to slide ${index + 1}`}
              />
            ))}
          </div>

          {/* Next Button */}
          <button
            onClick={nextSlide}
            className="w-10 h-10 bg-white/20 backdrop-blur-sm border border-white/30 rounded-full flex items-center justify-center text-white hover:bg-white/30 transition-all duration-200"
            aria-label="Next slide"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Scroll Indicator */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 z-20 animate-bounce">
        <button
          onClick={() => {
            const nextSection = document.querySelector('.stats-section')
            if (nextSection) {
              nextSection.scrollIntoView({ behavior: 'smooth' })
            }
          }}
          className="text-white hover:text-white/70 transition-colors duration-200"
          aria-label="Scroll down"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </button>
      </div>

      {/* Floating Elements for Visual Interest */}
      <div className="absolute top-20 left-10 w-20 h-20 bg-primary-500/20 rounded-full animate-float hidden lg:block"></div>
      <div className="absolute top-40 right-20 w-16 h-16 bg-secondary-500/20 rounded-full animate-float animation-delay-1000 hidden lg:block"></div>
      <div className="absolute bottom-40 left-20 w-12 h-12 bg-primary-500/15 rounded-full animate-float animation-delay-2000 hidden lg:block"></div>
    </section>
  )
}

export default HeroSection