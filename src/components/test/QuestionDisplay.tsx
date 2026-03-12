'use client'

import React from 'react'
import type { QuestionWithoutAnswer } from '@/types'

interface QuestionDisplayProps {
  question: QuestionWithoutAnswer
  selectedAnswer: string | null
  flagged: boolean
  onSelectAnswer: (label: string) => void
  onToggleFlag: () => void
}

interface Option {
  label: string
  text: string
}

function parseOptions(raw: unknown): Option[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (o): o is Option =>
      typeof o === 'object' &&
      o !== null &&
      typeof (o as Record<string, unknown>).label === 'string' &&
      typeof (o as Record<string, unknown>).text === 'string',
  )
}

export default function QuestionDisplay({
  question,
  selectedAnswer,
  flagged,
  onSelectAnswer,
  onToggleFlag,
}: QuestionDisplayProps) {
  const options = parseOptions(question.options)
  const hasPassage = Boolean(question.passage)

  return (
    <div className={hasPassage ? 'flex gap-6 items-start' : 'flex flex-col gap-6'}>
      {/* Passage (left column on wide screens for RW questions) */}
      {hasPassage && (
        <div className="w-full md:w-1/2 shrink-0">
          <div className="rounded-xl border border-cream-200 bg-cream-50 p-5 sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
            <p className="text-xs font-semibold uppercase tracking-widest text-forest-400 mb-3">
              Reading Passage
            </p>
            <div className="text-sm text-forest-800 leading-relaxed whitespace-pre-wrap">
              {question.passage}
            </div>
          </div>
        </div>
      )}

      {/* Question + options (right column) */}
      <div className="flex-1 flex flex-col gap-5">
        {/* Stem + flag button */}
        <div className="flex items-start justify-between gap-4">
          <p className="text-base font-medium text-forest-900 leading-relaxed flex-1">
            {question.stem}
          </p>
          <button
            onClick={onToggleFlag}
            aria-label={flagged ? 'Remove flag' : 'Flag for review'}
            className={[
              'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-100 cursor-pointer',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2',
              flagged
                ? 'border-amber-400 bg-amber-50 text-amber-700 hover:bg-amber-100'
                : 'border-cream-300 bg-white text-forest-500 hover:bg-cream-100',
            ].join(' ')}
          >
            <FlagIcon className="h-3.5 w-3.5" />
            {flagged ? 'Flagged' : 'Flag'}
          </button>
        </div>

        {/* Answer options */}
        <div role="radiogroup" aria-label="Answer choices" className="flex flex-col gap-3">
          {options.map((option) => {
            const isSelected = selectedAnswer === option.label
            return (
              <button
                key={option.label}
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectAnswer(option.label)}
                className={[
                  'answer-option flex items-start gap-4 p-4',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2',
                  isSelected ? 'answer-selected' : '',
                ].join(' ')}
              >
                <span
                  className={[
                    'answer-label',
                    isSelected ? 'answer-label-selected' : '',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  {option.label}
                </span>
                <span className={[
                  'text-sm leading-relaxed pt-0.5',
                  isSelected ? 'text-forest-900 font-medium' : 'text-forest-700',
                ].join(' ')}>
                  {option.text}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function FlagIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path d="M3.5 2.75a.75.75 0 00-1.5 0v14.5a.75.75 0 001.5 0v-4.392l1.657-.348a6.449 6.449 0 014.271.572 7.948 7.948 0 005.965.524l2.078-.64A.75.75 0 0018 12.25v-8.5a.75.75 0 00-.904-.734l-2.38.501a7.25 7.25 0 01-4.186-.363l-.502-.2a8.75 8.75 0 00-5.053-.439L3.5 2.75z" />
    </svg>
  )
}
