import React from 'react'

const LoadingSpinner = ({
  size = 'md',
  text = 'Loading...',
  color = 'primary',
  overlay = false,
  pulse = false
}) => {
  const sizeClasses = {
    xs: 'w-4 h-4',
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
    '2xl': 'w-20 h-20'
  }

  const colorClasses = {
    primary: 'border-primary-600 border-t-transparent',
    secondary: 'border-secondary-600 border-t-transparent',
    success: 'border-green-600 border-t-transparent',
    danger: 'border-red-600 border-t-transparent',
    white: 'border-white border-t-transparent',
    gray: 'border-gray-400 border-t-transparent'
  }

  const textSizeClasses = {
    xs: 'text-xs',
    sm: 'text-sm',
    md: 'text-sm',
    lg: 'text-base',
    xl: 'text-lg',
    '2xl': 'text-lg'
  }

  const spinnerClasses = `
    loading-spinner
    ${sizeClasses[size]}
    ${colorClasses[color]}
    ${pulse ? 'animate-pulse' : ''}
  `

  const containerClasses = `
    flex flex-col items-center justify-center
    ${overlay ? 'fixed inset-0 bg-white/80 backdrop-blur-sm z-50' : ''}
    ${text ? 'space-y-4' : ''}
  `

  return (
    <div className={containerClasses}>
      {/* Main Spinner */}
      <div className={spinnerClasses}></div>

      {/* Loading Text with Animated Dots */}
      {text && (
        <div className={`text-center ${textSizeClasses[size]}`}>
          <span className="text-text-secondary font-medium">
            {text}
          </span>
          <span className="inline-flex">
            <span className="animate-bounce" style={{ animationDelay: '0ms' }}>.</span>
            <span className="animate-bounce" style={{ animationDelay: '150ms' }}>.</span>
            <span className="animate-bounce" style={{ animationDelay: '300ms' }}>.</span>
          </span>
        </div>
      )}

      {/* Optional Progress Bar */}
      {pulse && (
        <div className="w-48 h-1 bg-gray-200 rounded-full overflow-hidden">
          <div className="h-full bg-primary-600 rounded-full animate-slide-right"></div>
        </div>
      )}

      {/* Optional Background Pattern */}
      {overlay && (
        <div className="absolute inset-0 opacity-5">
          <div className="bg-pattern-dots w-full h-full"></div>
        </div>
      )}
    </div>
  )
}

// Custom hook for loading states
export const useLoadingSpinner = (initialState = false) => {
  const [isLoading, setIsLoading] = React.useState(initialState)

  const showLoading = React.useCallback(() => {
    setIsLoading(true)
  }, [])

  const hideLoading = React.useCallback(() => {
    setIsLoading(false)
  }, [])

  const LoadingComponent = React.useCallback((props) => {
    if (!isLoading) return null
    return <LoadingSpinner {...props} />
  }, [isLoading])

  return {
    isLoading,
    setIsLoading,
    showLoading,
    hideLoading,
    LoadingComponent
  }
}

// Page Loading Spinner - for full page loading states
export const PageLoadingSpinner = ({ text = 'Loading page...' }) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-bg-soft-blue">
      <div className="text-center">
        <LoadingSpinner size="xl" text={text} />

        {/* Additional loading animation */}
        <div className="mt-8 flex justify-center space-x-2">
          <div className="w-3 h-3 bg-primary-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
          <div className="w-3 h-3 bg-primary-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
          <div className="w-3 h-3 bg-primary-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
        </div>
      </div>
    </div>
  )
}

// Card Loading Skeleton
export const CardSkeleton = () => {
  return (
    <div className="bg-white rounded-card shadow-soft p-6 animate-pulse">
      <div className="space-y-4">
        {/* Image placeholder */}
        <div className="w-full h-48 bg-gray-200 rounded-lg"></div>

        {/* Content placeholder */}
        <div className="space-y-3">
          <div className="h-4 bg-gray-200 rounded w-3/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          <div className="h-4 bg-gray-200 rounded w-5/6"></div>
        </div>

        {/* Progress placeholder */}
        <div className="space-y-2">
          <div className="h-2 bg-gray-200 rounded"></div>
          <div className="flex justify-between">
            <div className="h-4 bg-gray-200 rounded w-1/4"></div>
            <div className="h-4 bg-gray-200 rounded w-1/6"></div>
          </div>
        </div>

        {/* Button placeholder */}
        <div className="h-12 bg-gray-200 rounded-full"></div>
      </div>
    </div>
  )
}

export default LoadingSpinner