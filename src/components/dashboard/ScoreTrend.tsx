// Pure SVG sparkline for score history. No external dependencies.

interface ScorePoint {
  date: string
  totalScore: number
  rwScore: number
  mathScore: number
}

interface ScoreTrendProps {
  points: ScorePoint[]
}

const SAT_MIN = 400
const SAT_MAX = 1600
const SECTION_MIN = 200
const SECTION_MAX = 800

const W = 280
const H = 72

function normalize(score: number, min: number, max: number): number {
  return ((score - min) / (max - min)) * H
}

function buildPath(scores: number[], min: number, max: number): string {
  if (scores.length === 0) return ''
  const step = W / Math.max(scores.length - 1, 1)

  return scores
    .map((s, i) => {
      const x = i * step
      const y = H - normalize(s, min, max)  // invert: higher score = lower y
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

export default function ScoreTrend({ points }: ScoreTrendProps) {
  if (points.length < 2) return null

  const totalScores = points.map((p) => p.totalScore)
  const rwScores    = points.map((p) => p.rwScore)
  const mathScores  = points.map((p) => p.mathScore)

  const totalPath = buildPath(totalScores, SAT_MIN, SAT_MAX)
  const rwPath    = buildPath(rwScores, SECTION_MIN, SECTION_MAX)
  const mathPath  = buildPath(mathScores, SECTION_MIN, SECTION_MAX)

  const latest  = points[points.length - 1]
  const first   = points[0]
  const delta   = latest.totalScore - first.totalScore
  const deltaStr = delta > 0 ? `+${delta}` : String(delta)
  const deltaColor = delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-red-600' : 'text-forest-500'

  const step = W / Math.max(points.length - 1, 1)

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-forest-900 text-sm">Score History</h3>
          <p className="text-xs text-forest-400 mt-0.5">{points.length} practice test{points.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-forest-400">Since first test</p>
          <p className={`text-base font-bold tabular-nums ${deltaColor}`}>{deltaStr}</p>
        </div>
      </div>

      {/* Sparkline */}
      <svg viewBox={`0 0 ${W} ${H + 8}`} className="w-full overflow-visible" aria-hidden="true">
        {/* Section lines (smaller, faint) */}
        <path d={rwPath} fill="none" stroke="#7c3aed" strokeWidth="1.5" strokeOpacity="0.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d={mathPath} fill="none" stroke="#2563eb" strokeWidth="1.5" strokeOpacity="0.4" strokeLinecap="round" strokeLinejoin="round" />

        {/* Total score line (prominent) */}
        <path d={totalPath} fill="none" stroke="#1a3828" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {/* Data points */}
        {points.map((p, i) => {
          const x = i * step
          const y = H - normalize(p.totalScore, SAT_MIN, SAT_MAX)
          const isLast = i === points.length - 1

          return (
            <g key={i}>
              <circle
                cx={x.toFixed(1)}
                cy={y.toFixed(1)}
                r={isLast ? 4 : 3}
                fill={isLast ? '#c2e242' : '#fff'}
                stroke="#1a3828"
                strokeWidth="2"
              />
              {/* Score label on last point */}
              {isLast && (
                <text
                  x={(x + 6).toFixed(1)}
                  y={(y + 4).toFixed(1)}
                  fontSize="10"
                  fontWeight="700"
                  fill="#0e3a21"
                >
                  {p.totalScore}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-3">
        <LegendItem color="#1a3828" label="Total" />
        <LegendItem color="#7c3aed" label="R&W" faint />
        <LegendItem color="#2563eb" label="Math" faint />
      </div>

      {/* X-axis dates */}
      <div className="flex justify-between mt-2">
        {points.map((p, i) => (
          <span key={i} className="text-xs text-forest-400">
            {new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        ))}
      </div>
    </div>
  )
}

function LegendItem({ color, label, faint }: { color: string; label: string; faint?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-forest-500">
      <span
        className="h-2 w-4 rounded-full inline-block"
        style={{ backgroundColor: color, opacity: faint ? 0.5 : 1 }}
      />
      {label}
    </span>
  )
}
