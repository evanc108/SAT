import React from 'react'

interface ProgressBarProps {
  value: number // 0-100
  color?: string // Tailwind bg color class
  className?: string
  showLabel?: boolean
}

export default function ProgressBar({
  value,
  color = 'bg-blue-600',
  className = '',
  showLabel = false,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value))

  return (
    <div className={['flex items-center gap-2', className].filter(Boolean).join(' ')}>
      <div className="flex-1 overflow-hidden rounded-full bg-slate-100 h-2">
        <div
          className={['h-full rounded-full transition-all duration-500', color].join(' ')}
          style={{ width: `${clamped}%` }}
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {showLabel && (
        <span className="text-xs font-medium text-slate-500 tabular-nums w-8 text-right">
          {Math.round(clamped)}%
        </span>
      )}
    </div>
  )
}
