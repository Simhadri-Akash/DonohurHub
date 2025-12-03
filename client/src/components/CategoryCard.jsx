import React from 'react'
import { Link } from 'react-router-dom'

const CategoryCard = ({ category }) => {
  const { name, icon, color, campaignCount } = category

  return (
    <Link
      to={`/campaigns?category=${name.toLowerCase()}`}
      className="category-card block group"
    >
      <div className="category-card-icon group-hover:scale-110 transition-transform duration-300">
        <i className={`${icon}`}></i>
      </div>

      <h3 className="category-card-title group-hover:text-primary-600 transition-colors duration-300">
        {name}
      </h3>

      {/* Campaign count indicator */}
      {campaignCount && (
        <div className="mt-3 flex items-center justify-center">
          <span className="text-sm text-text-secondary">
            {campaignCount} campaigns
          </span>
        </div>
      )}

      {/* Hover indicator */}
      <div className="mt-4 flex justify-center">
        <div className="w-0 h-0.5 bg-primary-600 group-hover:w-8 transition-all duration-300"></div>
      </div>
    </Link>
  )
}

export default CategoryCard