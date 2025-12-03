import React, { useState, useEffect } from 'react'

const StatsCard = ({ title, value, icon, color = 'text-primary-600', targetValue, prefix = '', suffix = '', duration = 2000 }) => {
  const [displayValue, setDisplayValue] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)

  useEffect(() => {
    // Start animation when component mounts or value changes
    setIsAnimating(true)
    const startValue = 0
    const endValue = targetValue || value || 0
    const increment = endValue / (duration / 16) // 60fps
    let currentValue = startValue

    const timer = setInterval(() => {
      currentValue += increment
      if (currentValue >= endValue) {
        currentValue = endValue
        clearInterval(timer)
        setIsAnimating(false)
      }
      setDisplayValue(Math.floor(currentValue))
    }, 16)

    return () => clearInterval(timer)
  }, [targetValue, value, duration])

  // Format the display value
  const formatValue = (val) => {
    if (typeof val === 'number') {
      return val.toLocaleString('en-IN')
    }
    return val
  }

  return (
    <div className={`impact-counter ${isAnimating ? 'animate-fade-in' : ''}`}>
      {/* Icon Container */}
      <div className={`impact-icon ${color} bg-white`}>
        <i className={icon}></i>
      </div>

      {/* Value Display */}
      <div
        className="impact-number"
        data-counter={formatValue(targetValue || value)}
      >
        {prefix}{formatValue(displayValue)}{suffix}
      </div>

      {/* Label */}
      <div className="impact-label">
        {title}
      </div>

      {/* Optional Progress Indicator */}
      {targetValue && value && (
        <div className="mt-3">
          <div className="w-full bg-gray-200 rounded-full h-1">
            <div
              className="bg-primary-500 h-1 rounded-full transition-all duration-1000 ease-out"
              style={{ width: `${Math.min((value / targetValue) * 100, 100)}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* Trend Indicator */}
      {value && targetValue && (
        <div className="mt-2 flex items-center justify-center">
          <span className={`text-xs font-medium ${
            value >= targetValue ? 'text-green-600' : 'text-primary-600'
          }`}>
            <i className={`fas fa-arrow-${value >= targetValue ? 'up' : 'right'} mr-1`}></i>
            {value >= targetValue
              ? 'Goal Reached!'
              : `${Math.round((value / targetValue) * 100)}% to goal`
            }
          </span>
        </div>
      )}
    </div>
  )
}

export default StatsCard