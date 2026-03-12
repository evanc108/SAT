import React from 'react'
import type { ResultSkillBreakdown } from '@/types'

interface SkillBreakdownProps {
  skillBreakdown: ResultSkillBreakdown
  section: 'rw' | 'math'
}

export default function SkillBreakdown({ skillBreakdown, section }: SkillBreakdownProps) {
  const sectionLabel = section === 'rw' ? 'Reading & Writing' : 'Math'
  const accentColor = section === 'rw' ? '#7c3aed' : '#2563eb'

  const sorted = Object.entries(skillBreakdown)
    .filter(([, d]) => d.total > 0)
    .sort(([, a], [, b]) => a.correct / a.total - b.correct / b.total)

  if (sorted.length === 0) {
    return (
      <div className="card p-6">
        <p className="text-sm text-forest-400">No skill data available for {sectionLabel}.</p>
      </div>
    )
  }

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cream-200 px-6 py-4">
        <div>
          <h3 className="font-semibold text-forest-900">{sectionLabel}</h3>
          <p className="text-xs text-forest-400 mt-0.5">Weakest skills first</p>
        </div>
        <span className={section === 'rw' ? 'badge-rw' : 'badge-math'}>{sorted.length} skills</span>
      </div>

      <ul className="divide-y divide-cream-100">
        {sorted.map(([skill, data]) => {
          const pct = Math.round((data.correct / data.total) * 100)
          const avgSecs = data.avgTimeMs > 0 ? Math.round(data.avgTimeMs / 1000) : null
          const barColor = pct < 50 ? '#ef4444' : pct < 75 ? '#f59e0b' : accentColor

          return (
            <li key={skill} className="px-6 py-4">
              <div className="flex items-center justify-between gap-4 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  {/* Mastery dot */}
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: barColor }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-forest-800 truncate">{skill}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {avgSecs !== null && (
                    <span className="text-xs text-forest-400 tabular-nums hidden sm:inline">
                      {avgSecs}s avg
                    </span>
                  )}
                  <span className="text-xs font-semibold text-forest-600 tabular-nums">
                    {data.correct}/{data.total}
                  </span>
                  <span
                    className="w-10 text-right text-sm font-bold tabular-nums"
                    style={{ color: barColor }}
                  >
                    {pct}%
                  </span>
                </div>
              </div>
              {/* Progress bar */}
              <div className="progress-track h-1.5">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: barColor }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
