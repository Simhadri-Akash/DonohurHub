import React from 'react'
import { Link } from 'react-router-dom'

const Footer = () => {
  const currentYear = new Date().getFullYear()

  const footerLinks = {
    company: [
      { name: 'About Us', path: '/about' },
      { name: 'Contact', path: '/contact' },
      { name: 'FAQ', path: '/faq' },
      { name: 'Blog', path: '/blog' },
    ],
    support: [
      { name: 'Help Center', path: '/help' },
      { name: 'Safety', path: '/safety' },
      { name: 'Community Guidelines', path: '/guidelines' },
      { name: 'Terms of Service', path: '/terms' },
    ],
    legal: [
      { name: 'Privacy Policy', path: '/privacy' },
      { name: 'Cookie Policy', path: '/cookies' },
      { name: 'Refund Policy', path: '/refunds' },
      { name: 'Compliance', path: '/compliance' },
    ],
    campaigns: [
      { name: 'Start a Campaign', path: '/campaigns/create' },
      { name: 'Browse Campaigns', path: '/campaigns' },
      { name: 'Success Stories', path: '/success-stories' },
      { name: 'Campaign Guidelines', path: '/campaign-guidelines' },
    ]
  }

  const socialLinks = [
    { name: 'Facebook', icon: '📘', url: '#' },
    { name: 'Twitter', icon: '🐦', url: '#' },
    { name: 'Instagram', icon: '📷', url: '#' },
    { name: 'LinkedIn', icon: '💼', url: '#' },
  ]

  return (
    <footer className="bg-gray-900 text-gray-300">
      <div className="container-custom py-12">
        {/* Main Footer Content */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-2">
            <div className="flex items-center space-x-2 mb-4">
              <div className="text-3xl">💝</div>
              <span className="text-xl font-bold text-white">DonorHub</span>
            </div>
            <p className="text-gray-400 mb-6 max-w-md">
              Connecting generous donors with verified campaigns to create real, measurable impact in communities around the world.
            </p>

            {/* Social Links */}
            <div className="flex space-x-4">
              {socialLinks.map((social, index) => (
                <a
                  key={index}
                  href={social.url}
                  className="w-10 h-10 bg-gray-800 hover:bg-primary-600 rounded-full flex items-center justify-center transition-colors duration-200"
                  aria-label={social.name}
                >
                  <span className="text-xl">{social.icon}</span>
                </a>
              ))}
            </div>

            {/* Contact Info */}
            <div className="mt-6 space-y-2">
              <div className="flex items-center space-x-2">
                <span>📧</span>
                <span className="text-gray-400">support@donorhub.com</span>
              </div>
              <div className="flex items-center space-x-2">
                <span>📞</span>
                <span className="text-gray-400">+1 (555) 123-4567</span>
              </div>
            </div>
          </div>

          {/* Links Columns */}
          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h3 className="text-white font-semibold mb-4 capitalize">
                {category === 'company' ? 'Company' :
                 category === 'support' ? 'Support' :
                 category === 'legal' ? 'Legal' : 'Campaigns'}
              </h3>
              <ul className="space-y-2">
                {links.map((link) => (
                  <li key={link.path}>
                    <Link
                      to={link.path}
                      className="text-gray-400 hover:text-white transition-colors duration-200"
                    >
                      {link.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Section */}
        <div className="border-t border-gray-800 mt-12 pt-8">
          <div className="flex flex-col md:flex-row justify-between items-center">
            {/* Copyright */}
            <div className="text-center md:text-left mb-4 md:mb-0">
              <p className="text-gray-400">
                © {currentYear} DonorHub. All rights reserved.
              </p>
            </div>

            {/* Trust Badges */}
            <div className="flex items-center space-x-6">
              <div className="flex items-center space-x-2">
                <span className="text-green-500">🔒</span>
                <span className="text-gray-400 text-sm">Secure Payments</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-blue-500">✓</span>
                <span className="text-gray-400 text-sm">Verified Campaigns</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-purple-500">💎</span>
                <span className="text-gray-400 text-sm">Transparent Impact</span>
              </div>
            </div>
          </div>

          {/* Additional Links */}
          <div className="mt-6 text-center">
            <div className="flex flex-wrap justify-center items-center space-x-6 text-sm text-gray-400">
              <Link to="/accessibility" className="hover:text-white">
                Accessibility
              </Link>
              <span>•</span>
              <Link to="/sitemap" className="hover:text-white">
                Sitemap
              </Link>
              <span>•</span>
              <Link to="/careers" className="hover:text-white">
                Careers
              </Link>
              <span>•</span>
              <Link to="/press" className="hover:text-white">
                Press
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Back to Top Button */}
      <button
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="fixed bottom-6 right-6 bg-primary-600 hover:bg-primary-700 text-white p-3 rounded-full shadow-lg transition-all duration-200 hover:scale-110"
        aria-label="Back to top"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
        </svg>
      </button>
    </footer>
  )
}

export default Footer