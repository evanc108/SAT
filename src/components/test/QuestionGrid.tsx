'use client'

import React from 'react'
import type { ResponseForDisplay } from '@/types'

interface QuestionGridProps {
  responses: ResponseForDisplay[]
  currentIndex: number
  onNavigate: (index: number) => void
}

export default function QuestionGrid({ responses, currentIndex, onNavigate }: QuestionGridProps) {
  return (
    <div className="flex flex-col gap-5">
      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-forest-600">
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-4 rounded-md bg-forest-800 inline-block" />
          Answered
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-4 rounded-md border-2 border-amber-400 bg-amber-50 inline-block" />
          Flagged
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-4 rounded-md border-2 border-cream-300 bg-white inline-block" />
          Unanswered
        </span>
      </div>

      <div className="grid grid-cols-6 gap-2">
        {responses.map((response, index) => {
          const isCurrent = index === currentIndex
          const isAnswered = response.selectedAnswer !== null && response.selectedAnswer !== undefined
          const isFlagged = response.flaggedForReview

          let cls =
            'relative flex h-9 w-full items-center justify-center rounded-lg text-sm font-semibold transition-all duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500'

          if (isCurrent) {
            cls += ' border-2 border-forest-800 bg-white text-forest-800 ring-2 ring-forest-200'
          } else if (isFlagged) {
            cls += ' border-2 border-amber-400 bg-amber-50 text-amber-700 hover:bg-amber-100'
          } else if (isAnswered) {
            cls += ' bg-forest-800 text-white hover:bg-forest-700'
          } else {
            cls += ' border-2 border-cream-300 bg-white text-forest-500 hover:border-forest-400 hover:bg-forest-50'
          }

          return (
            <button
              key={response.questionId}
              onClick={() => onNavigate(index)}
              className={cls}
              aria-label={`Question ${index + 1}${isAnswered ? ', answered' : ', unanswered'}${isFlagged ? ', flagged' : ''}${isCurrent ? ', current' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
            >
              {index + 1}
              {isFlagged && (
                <span className="absolute -top-1 -right-1">
                  <span className="block h-2.5 w-2.5 rounded-full bg-amber-500 border-2 border-white" aria-hidden="true" />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
