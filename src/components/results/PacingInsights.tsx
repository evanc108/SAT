import React from 'react'

export interface PacingBucket {
  label: string
  icon: string
  description: string
  count: number
  correct: number
  totalWithTime: number  // questions where we had time data
}

interface PacingInsightsProps {
  buckets: PacingBucket[]
  flaggedCount: number
  flaggedCorrect: number
  avgTimeSecs: number | null
}

export default function PacingInsights({
  buckets,
  flaggedCount,
  flaggedCorrect,
  avgTimeSecs,
}: PacingInsightsProps) {
  const nonEmpty = buckets.filter((b) => b.count > 0)
  if (nonEmpty.length === 0 && flaggedCount === 0) return null

  const rushedBucket = buckets.find((b) => b.label === 'Quick')
  const goodBucket   = buckets.find((b) => b.label === 'Good')

  const rushedPct = rushedBucket && rushedBucket.totalWithTime > 0
    ? Math.round((rushedBucket.correct / rushedBucket.totalWithTime) * 100)
    : null
  const goodPct = goodBucket && goodBucket.totalWithTime > 0
    ? Math.round((goodBucket.correct / goodBucket.totalWithTime) * 100)
    : null

  const showRushWarning = rushedPct !== null && goodPct !== null && rushedPct < goodPct - 20

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-cream-200 px-6 py-4">
        <h3 className="font-semibold text-forest-900">Pacing &amp; Strategy</h3>
        <p className="text-xs text-forest-400 mt-0.5">
          How your speed affected accuracy
        </p>
      </div>

      {/* Pacing buckets */}
      {nonEmpty.length > 0 && (
        <div className="grid grid-cols-3 divide-x divide-cream-100">
          {buckets.map((bucket) => {
            if (bucket.count === 0) return null
            const pct = bucket.totalWithTime > 0
              ? Math.round((bucket.correct / bucket.totalWithTime) * 100)
              : null
            const isGoodRange = bucket.label === 'Good'

            return (
              <div key={bucket.label} className={[
                'px-4 py-5 flex flex-col items-center gap-1 text-center',
                isGoodRange ? 'bg-forest-50' : '',
              ].join(' ')}>
                <span className="text-2xl">{bucket.icon}</span>
                <span className="text-xs font-bold uppercase tracking-widest text-forest-500 mt-1">
                  {bucket.label}
                </span>
                <span className="text-xs text-forest-400">{bucket.description}</span>
                <span className="text-2xl font-black text-forest-900 tabular-nums mt-1">
                  {bucket.count}
                </span>
                <span className="text-xs text-forest-400">
                  question{bucket.count !== 1 ? 's' : ''}
                </span>
                {pct !== null && (
                  <span className={[
                    'text-sm font-bold tabular-nums mt-1',
                    pct >= 70 ? 'text-emerald-600' : pct >= 50 ? 'text-amber-600' : 'text-red-600',
                  ].join(' ')}>
                    {pct}% correct
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Insights row */}
      <div className="border-t border-cream-100 divide-y divide-cream-100">
        {/* Rush warning */}
        {showRushWarning && (
          <div className="flex items-start gap-3 px-6 py-4">
            <span className="text-lg shrink-0">⚡</span>
            <div>
              <p className="text-sm font-semibold text-forest-900">Rushing may be hurting your score</p>
              <p className="text-xs text-forest-500 mt-0.5">
                You got {rushedPct}% right when you spent less than 30 seconds, compared to {goodPct}% on
                well-paced questions — a {goodPct! - rushedPct!}-point accuracy gap.
                Slow down on questions you&apos;re unsure about.
              </p>
            </div>
          </div>
        )}

        {/* Avg time context */}
        {avgTimeSecs !== null && (
          <div className="flex items-start gap-3 px-6 py-4">
            <span className="text-lg shrink-0">⏱</span>
            <div>
              <p className="text-sm font-semibold text-forest-900">
                Average {avgTimeSecs}s per question
              </p>
              <p className="text-xs text-forest-500 mt-0.5">
                {avgTimeSecs < 50
                  ? 'Below the ~70s target for SAT. Try spending more time reading each question carefully.'
                  : avgTimeSecs > 120
                    ? 'Some questions took significantly longer. Practice under timed conditions to build speed.'
                    : 'Good average pace. The SAT allows roughly 70s per question.'}
              </p>
            </div>
          </div>
        )}

        {/* Flagged question insight */}
        {flaggedCount > 0 && (
          <div className="flex items-start gap-3 px-6 py-4">
            <span className="text-lg shrink-0">🚩</span>
            <div>
              <p className="text-sm font-semibold text-forest-900">
                Flagged {flaggedCount} question{flaggedCount !== 1 ? 's' : ''}, got{' '}
                {flaggedCorrect}/{flaggedCount} right
              </p>
              <p className="text-xs text-forest-500 mt-0.5">
                {flaggedCorrect === flaggedCount
                  ? 'Perfect on flagged questions — your gut instinct is reliable. Trust your first read more.'
                  : flaggedCorrect >= Math.ceil(flaggedCount / 2)
                    ? 'You got most flagged questions right. Reviewing uncertain answers is working for you.'
                    : 'Flagged questions were your weak spots. When uncertain, focus on eliminating wrong answers first.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
