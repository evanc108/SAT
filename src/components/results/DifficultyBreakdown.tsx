import React from 'react'

export interface DifficultyData {
  label: string
  correct: number
  total: number
  avgTimeMs: number
}

interface DifficultyBreakdownProps {
  rw: DifficultyData[]
  math: DifficultyData[]
}

export default function DifficultyBreakdown({ rw, math }: DifficultyBreakdownProps) {
  const combined = mergeDifficulties(rw, math)

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-cream-200 px-6 py-4">
        <h3 className="font-semibold text-forest-900">Performance by Difficulty</h3>
        <p className="text-xs text-forest-400 mt-0.5">
          How you performed across Easy, Medium, and Hard questions
        </p>
      </div>
      <div className="divide-y divide-cream-100">
        {combined.map((d) => {
          const pct = d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0
          const avgSecs = d.avgTimeMs > 0 ? Math.round(d.avgTimeMs / 1000) : null
          const { color, bg, insight } = getDifficultyMeta(d.label, pct)

          return (
            <div key={d.label} className="px-6 py-4">
              <div className="flex items-center justify-between gap-4 mb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${bg}`}>
                    {d.label}
                  </span>
                  <span className="text-xs text-forest-400 tabular-nums">{d.total} questions</span>
                  {avgSecs !== null && (
                    <span className="text-xs text-forest-400 tabular-nums hidden sm:inline">
                      · {avgSecs}s avg
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-semibold text-forest-600 tabular-nums">
                    {d.correct}/{d.total}
                  </span>
                  <span className={`w-10 text-right text-sm font-bold tabular-nums ${color}`}>
                    {pct}%
                  </span>
                </div>
              </div>

              {/* Bar */}
              <div className="progress-track h-2 mb-2">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: getBarColor(pct) }}
                />
              </div>

              {/* Insight callout */}
              {insight && (
                <p className="text-xs text-forest-500 mt-1.5">{insight}</p>
              )}
            </div>
          )
        })}
      </div>

      {/* Takeaway */}
      <DifficultyTakeaway combined={combined} />
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function mergeDifficulties(rw: DifficultyData[], math: DifficultyData[]): DifficultyData[] {
  const order = ['EASY', 'MEDIUM', 'HARD']
  const map: Record<string, DifficultyData> = {}

  for (const d of [...rw, ...math]) {
    if (!map[d.label]) {
      map[d.label] = { label: d.label, correct: 0, total: 0, avgTimeMs: 0 }
    }
    map[d.label].correct += d.correct
    map[d.label].total += d.total
    // Weighted average for time
    if (d.avgTimeMs > 0 && d.total > 0) {
      const prev = map[d.label]
      const totalSoFar = prev.total - d.total
      map[d.label].avgTimeMs =
        Math.round((prev.avgTimeMs * totalSoFar + d.avgTimeMs * d.total) / prev.total)
    }
  }

  return order
    .map((k) => map[k])
    .filter(Boolean)
    .map((d) => ({ ...d, label: d.label.charAt(0) + d.label.slice(1).toLowerCase() }))
}

function getBarColor(pct: number): string {
  if (pct >= 75) return '#22c55e'
  if (pct >= 50) return '#f59e0b'
  return '#ef4444'
}

function getDifficultyMeta(label: string, pct: number): { color: string; bg: string; insight: string | null } {
  const lower = label.toLowerCase()

  const colorMap: Record<string, string> = {
    easy: pct >= 75 ? 'text-emerald-600' : 'text-red-600',
    medium: pct >= 60 ? 'text-amber-600' : 'text-red-600',
    hard: pct >= 50 ? 'text-amber-600' : 'text-forest-500',
  }
  const bgMap: Record<string, string> = {
    easy: 'bg-emerald-50 text-emerald-700',
    medium: 'bg-amber-50 text-amber-700',
    hard: 'bg-red-50 text-red-700',
  }

  let insight: string | null = null
  if (lower === 'easy' && pct < 70) {
    insight = '⚠ Getting less than 70% on Easy questions is the highest leverage area to fix — review fundamentals.'
  } else if (lower === 'easy' && pct >= 90) {
    insight = '✓ Strong foundation on Easy questions — keep it up.'
  } else if (lower === 'medium' && pct < 55) {
    insight = 'Medium questions drive most of your score. Focus here for the biggest point gains.'
  } else if (lower === 'hard' && pct >= 60) {
    insight = '✓ Solid on Hard questions — you\'re likely reading above the median.'
  }

  return { color: colorMap[lower] ?? 'text-forest-600', bg: bgMap[lower] ?? 'bg-cream-100', insight }
}

function DifficultyTakeaway({ combined }: { combined: DifficultyData[] }) {
  const easy = combined.find((d) => d.label.toLowerCase() === 'easy')
  const medium = combined.find((d) => d.label.toLowerCase() === 'medium')
  const hard = combined.find((d) => d.label.toLowerCase() === 'hard')

  if (!easy || !medium) return null

  const easyPct = easy.total > 0 ? Math.round((easy.correct / easy.total) * 100) : 0
  const medPct  = medium.total > 0 ? Math.round((medium.correct / medium.total) * 100) : 0
  const hardPct = hard && hard.total > 0 ? Math.round((hard.correct / hard.total) * 100) : null

  // Most useful takeaway
  let message: string
  if (easyPct < 70) {
    message = `Prioritize Easy questions first — you're leaving ${easy.total - easy.correct} easy points on the table.`
  } else if (medPct < 60) {
    message = `Medium questions are your biggest opportunity — improving here will move your score the most.`
  } else if (hardPct !== null && hardPct >= 60) {
    message = `You're handling Hard questions well. Keep drilling Medium to push your score higher.`
  } else {
    message = `Solid across difficulty levels. Targeted skill practice will get you to the next tier.`
  }

  return (
    <div className="border-t border-cream-200 bg-forest-50 px-6 py-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-forest-500 mb-1">Takeaway</p>
      <p className="text-sm text-forest-800">{message}</p>
    </div>
  )
}
