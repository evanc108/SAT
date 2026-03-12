'use client'

import React from 'react'
import Timer from '@/components/ui/Timer'

interface TestHeaderProps {
  sectionName: string
  questionNumber: number
  totalQuestions: number
  startedAt: string
  timeLimitSeconds: number
  onExpire: () => void
}

export default function TestHeader({
  sectionName,
  questionNumber,
  totalQuestions,
  startedAt,
  timeLimitSeconds,
  onExpire,
}: TestHeaderProps) {
  const progress = (questionNumber / totalQuestions) * 100

  return (
    <header className="test-header fixed top-0 left-0 right-0 z-50">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-6 py-3">
        {/* Section label */}
        <div className="w-44 shrink-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/40 mb-0.5">Section</p>
          <p className="text-sm font-semibold text-white leading-tight truncate">{sectionName}</p>
        </div>

        {/* Progress */}
        <div className="flex flex-1 flex-col items-center gap-1.5">
          <p className="text-xs text-white/60 tabular-nums">
            Question{' '}
            <span className="font-semibold text-white">{questionNumber}</span>
            {' '}of{' '}
            <span className="font-semibold text-white">{totalQuestions}</span>
          </p>
          <div className="w-full max-w-xs h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-lime-400 transition-all duration-500"
              style={{ width: `${progress}%` }}
              role="progressbar"
              aria-valuenow={questionNumber}
              aria-valuemin={1}
              aria-valuemax={totalQuestions}
              aria-label="Section progress"
            />
          </div>
        </div>

        {/* Timer */}
        <div className="w-44 flex justify-end shrink-0">
          <Timer
            startedAt={startedAt}
            timeLimitSeconds={timeLimitSeconds}
            onExpire={onExpire}
          />
        </div>
      </div>
    </header>
  )
}
