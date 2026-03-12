'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { ApiResponse } from '@/types'

type Mode = 'FULL' | 'READING_WRITING' | 'MATH'

const MODES: {
  id: Mode
  label: string
  sublabel: string
  duration: string
  questions: number
  skills: string[]
  accent: string
  badge: string
  badgeClass: string
}[] = [
  {
    id: 'READING_WRITING',
    label: 'Reading & Writing',
    sublabel: 'Section 1',
    duration: '32 min',
    questions: 27,
    skills: ['Information & Ideas', 'Craft & Structure', 'Expression of Ideas', 'Standard English'],
    accent: 'border-rw-600/40 hover:border-rw-600',
    badge: 'R&W',
    badgeClass: 'badge-rw',
  },
  {
    id: 'FULL',
    label: 'Full SAT Practice',
    sublabel: 'Both sections',
    duration: '67 min',
    questions: 49,
    skills: ['Reading & Writing', 'Math', 'Full scaled score', 'Complete skill breakdown'],
    accent: 'border-lime-400/50 hover:border-lime-400',
    badge: 'Full',
    badgeClass: 'bg-lime-400/20 text-lime-400 border border-lime-400/30',
  },
  {
    id: 'MATH',
    label: 'Math',
    sublabel: 'Section 2',
    duration: '35 min',
    questions: 22,
    skills: ['Algebra', 'Advanced Math', 'Problem-Solving & Data', 'Geometry & Trig'],
    accent: 'border-math-600/40 hover:border-math-600',
    badge: 'Math',
    badgeClass: 'badge-math',
  },
]

export default function TestModeSelector() {
  const [selected, setSelected] = useState<Mode>('FULL')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleStart() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: selected }),
      })

      const json = (await res.json()) as ApiResponse<{ sessionId: string }>

      if (!res.ok || 'error' in json) {
        throw new Error('error' in json ? json.error : 'Failed to create session')
      }

      router.push(`/test/${json.data.sessionId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  const selectedMode = MODES.find((m) => m.id === selected)!

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Mode cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {MODES.map((mode) => {
          const isSelected = selected === mode.id
          return (
            <button
              key={mode.id}
              onClick={() => setSelected(mode.id)}
              className={[
                'relative rounded-xl border bg-white/6 p-4 text-left transition-all duration-150 cursor-pointer',
                isSelected
                  ? 'border-lime-400 bg-white/10 ring-1 ring-lime-400/40'
                  : `border-white/10 ${mode.accent}`,
              ].join(' ')}
            >
              {/* Selected indicator */}
              {isSelected && (
                <span className="absolute top-3 right-3 flex h-4 w-4 items-center justify-center rounded-full bg-lime-400">
                  <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-forest-900" fill="currentColor">
                    <path d="M10 3L5 8.5 2 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </svg>
                </span>
              )}
              <div className="flex items-center gap-2 mb-2">
                <span className={['text-xs font-semibold px-2 py-0.5 rounded-full', mode.badgeClass].join(' ')}>
                  {mode.badge}
                </span>
                <span className="text-xs text-forest-400">{mode.duration}</span>
              </div>
              <p className="font-semibold text-white text-sm leading-tight">{mode.label}</p>
              <p className="text-xs text-forest-400 mb-2">{mode.questions} questions</p>
              <ul className="space-y-0.5">
                {mode.skills.map((s) => (
                  <li key={s} className="flex items-center gap-1.5 text-xs text-forest-300">
                    <span className="h-1 w-1 rounded-full bg-lime-400/70 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </button>
          )
        })}
      </div>

      {/* Start button */}
      <div className="flex flex-col items-start gap-2">
        <button
          onClick={handleStart}
          disabled={loading}
          className="btn-lime px-6 py-3 text-sm font-bold rounded-full disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading
            ? 'Starting…'
            : `Start ${selectedMode.label} →`}
        </button>
        {error && (
          <p className="text-sm text-red-400" role="alert">{error}</p>
        )}
      </div>
    </div>
  )
}
