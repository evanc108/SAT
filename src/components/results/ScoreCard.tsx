import React from 'react'
import ScoreRing from './ScoreRing'

interface ScoreCardProps {
  totalScore: number
  rwScore: number
  mathScore: number
  rwCorrect: number
  rwTotal: number
  mathCorrect: number
  mathTotal: number
}

// Rough SAT percentile bands
function getPercentile(total: number): string {
  if (total >= 1500) return '~99th percentile'
  if (total >= 1400) return '~95th percentile'
  if (total >= 1300) return '~88th percentile'
  if (total >= 1200) return '~74th percentile'
  if (total >= 1100) return '~58th percentile'
  if (total >= 1000) return '~40th percentile'
  if (total >= 900)  return '~27th percentile'
  return '~15th percentile'
}

export default function ScoreCard({
  totalScore, rwScore, mathScore,
  rwCorrect, rwTotal, mathCorrect, mathTotal,
}: ScoreCardProps) {
  const rwPct = rwTotal > 0 ? Math.round((rwCorrect / rwTotal) * 100) : 0
  const mathPct = mathTotal > 0 ? Math.round((mathCorrect / mathTotal) * 100) : 0

  return (
    <div className="flex flex-col gap-5">
      {/* Total score hero */}
      <div className="card-raised bg-forest-900 border-0 p-8 flex flex-col items-center gap-4">
        <ScoreRing
          score={totalScore}
          min={400}
          max={1600}
          size={200}
          strokeWidth={12}
          color="#c2e242"
          trackColor="rgba(255,255,255,0.12)"
        >
          <div className="flex flex-col items-center">
            <span className="text-5xl font-black text-white tabular-nums tracking-tight">{totalScore}</span>
            <span className="text-xs font-semibold uppercase tracking-widest text-forest-400 mt-0.5">/ 1600</span>
          </div>
        </ScoreRing>
        <div className="text-center">
          <p className="text-sm font-semibold text-white">Total Score</p>
          <p className="text-xs text-forest-400 mt-0.5">{getPercentile(totalScore)}</p>
        </div>
      </div>

      {/* Section scores */}
      <div className="grid grid-cols-2 gap-4">
        <SectionScoreCard
          label="Reading & Writing"
          score={rwScore}
          correct={rwCorrect}
          total={rwTotal}
          pct={rwPct}
          color="#7c3aed"
          ringTrack="#ede9fe"
        />
        <SectionScoreCard
          label="Math"
          score={mathScore}
          correct={mathCorrect}
          total={mathTotal}
          pct={mathPct}
          color="#2563eb"
          ringTrack="#dbeafe"
        />
      </div>
    </div>
  )
}

function SectionScoreCard({
  label, score, correct, total, pct, color, ringTrack,
}: {
  label: string
  score: number
  correct: number
  total: number
  pct: number
  color: string
  ringTrack: string
}) {
  return (
    <div className="card p-5 flex flex-col items-center gap-3">
      <ScoreRing score={score} min={200} max={800} size={120} strokeWidth={8} color={color} trackColor={ringTrack}>
        <div className="flex flex-col items-center">
          <span className="text-3xl font-black tabular-nums tracking-tight" style={{ color }}>{score}</span>
          <span className="text-xs text-forest-400">/ 800</span>
        </div>
      </ScoreRing>
      <div className="text-center">
        <p className="text-sm font-semibold text-forest-900">{label}</p>
        <p className="text-xs text-forest-500 mt-0.5">{correct}/{total} correct · {pct}%</p>
      </div>
    </div>
  )
}
