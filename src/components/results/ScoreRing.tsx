// SVG arc ring for score display.
// The arc spans 270° (from ~7:30 to ~4:30 position), gap at the bottom.

interface ScoreRingProps {
  score: number
  min: number   // 200 for sections, 400 for total
  max: number   // 800 for sections, 1600 for total
  size?: number
  strokeWidth?: number
  color: string        // stroke color for the fill arc
  trackColor?: string
  children?: React.ReactNode
}

export default function ScoreRing({
  score,
  min,
  max,
  size = 160,
  strokeWidth = 10,
  color,
  trackColor = '#e0d8c3',
  children,
}: ScoreRingProps) {
  const r = (size / 2) - strokeWidth - 2
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * r
  const arcLength = 0.75 * circumference   // 270° of arc
  const pct = Math.max(0, Math.min(1, (score - min) / (max - min)))
  const filled = pct * arcLength

  // rotate(135) places the arc start at ~7:30 position (gap at bottom)
  const rotation = `rotate(135 ${cx} ${cy})`

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {/* Track */}
        <circle
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${arcLength} ${circumference}`}
          strokeLinecap="round"
          transform={rotation}
        />
        {/* Fill */}
        <circle
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${filled} ${circumference - filled}`}
          strokeLinecap="round"
          transform={rotation}
          style={{ transition: 'stroke-dasharray 1s cubic-bezier(0.4,0,0.2,1)' }}
        />
      </svg>
      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </div>
    </div>
  )
}
