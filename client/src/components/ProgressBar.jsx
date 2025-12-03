import React from 'react'

const ProgressBar = ({ current, target, showPercentage = false, showLabels = true, height = 'h-2' }) => {
  const percentage = target > 0 ? Math.min((current / target) * 100, 100) : 0

  return (
    <div>
      {showLabels && (
        <div className="flex justify-between text-sm mb-2">
          <span className="text-gray-600">Progress</span>
          {showPercentage && (
            <span className="text-primary-600 font-medium">
              {Math.round(percentage)}%
            </span>
          )}
        </div>
      )}
      <div className={`progress-bar ${height}`}>
        <div
          className={`progress-fill ${height}`}
          style={{ width: `${percentage}%` }}
        ></div>
      </div>
      {showLabels && (
        <div className="flex justify-between text-xs mt-1 text-gray-500">
          <span>₹{current?.toLocaleString('en-IN') || 0}</span>
          <span>₹{target?.toLocaleString('en-IN') || 0}</span>
        </div>
      )}
    </div>
  )
}

export default ProgressBar