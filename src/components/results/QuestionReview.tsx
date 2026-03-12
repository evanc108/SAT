'use client'

import { useState } from 'react'

interface Option {
  label: string
  text: string
}

interface ReviewQuestion {
  id: string
  stem: string
  passage: string | null
  options: unknown
  correctAnswer: string
  explanation: string | null
  domain: string
  rwSkill: string | null
  mathSkill: string | null
  difficulty: string
}

interface ReviewResponse {
  id: string
  questionId: string
  selectedAnswer: string | null
  isCorrect: boolean | null
  position: number
  question: ReviewQuestion
}

interface QuestionReviewProps {
  sectionLabel: string
  responses: ReviewResponse[]
}

function parseOptions(raw: unknown): Option[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (o): o is Option =>
      typeof o === 'object' && o !== null &&
      typeof (o as Record<string, unknown>).label === 'string' &&
      typeof (o as Record<string, unknown>).text === 'string',
  )
}

export default function QuestionReview({ sectionLabel, responses }: QuestionReviewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'wrong' | 'skipped'>('all')

  const filtered = responses.filter((r) => {
    const wasAnswered = r.selectedAnswer !== null
    const isCorrect = r.selectedAnswer === r.question.correctAnswer
    if (filter === 'wrong') return wasAnswered && !isCorrect
    if (filter === 'skipped') return !wasAnswered
    return true
  })

  const wrongCount = responses.filter(r => r.selectedAnswer !== null && r.selectedAnswer !== r.question.correctAnswer).length
  const skippedCount = responses.filter(r => r.selectedAnswer === null).length

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="border-b border-cream-200 px-6 py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-semibold text-forest-900">{sectionLabel} — Question Review</h3>
            <p className="text-xs text-forest-400 mt-0.5">Click any question to see details &amp; explanation</p>
          </div>
          <div className="flex gap-1.5">
            {(['all', 'wrong', 'skipped'] as const).map((f) => {
              const label = f === 'all' ? `All (${responses.length})` :
                            f === 'wrong' ? `Wrong (${wrongCount})` :
                            `Skipped (${skippedCount})`
              return (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={[
                    'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    filter === f
                      ? 'bg-forest-800 text-white'
                      : 'bg-cream-100 text-forest-600 hover:bg-cream-200',
                  ].join(' ')}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="px-6 py-10 text-center text-sm text-forest-400">
          No questions in this category.
        </div>
      )}

      <div className="divide-y divide-cream-100">
        {filtered.map((response, i) => {
          const { question } = response
          const wasAnswered = response.selectedAnswer !== null
          const isCorrect = response.selectedAnswer === question.correctAnswer
          const isExpanded = expandedId === response.id
          const options = parseOptions(question.options)
          const skill = question.rwSkill ?? question.mathSkill ?? question.domain

          return (
            <div key={response.id}>
              {/* Row (always visible) */}
              <button
                className="w-full flex items-center gap-4 px-6 py-4 text-left hover:bg-cream-50 transition-colors cursor-pointer"
                onClick={() => setExpandedId(isExpanded ? null : response.id)}
                aria-expanded={isExpanded}
              >
                {/* Status indicator */}
                <div className={[
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  isCorrect
                    ? 'bg-emerald-100 text-emerald-700'
                    : !wasAnswered
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-red-100 text-red-700',
                ].join(' ')}>
                  {isCorrect ? '✓' : !wasAnswered ? '—' : '✗'}
                </div>

                {/* Question number + skill */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-forest-700">Q{responses.indexOf(response) + 1}</span>
                    <span className="rounded-full bg-cream-100 px-2 py-0.5 text-xs text-forest-500 truncate max-w-[140px]">
                      {skill}
                    </span>
                    <DifficultyPip difficulty={question.difficulty} />
                  </div>
                  <p className="text-sm text-forest-700 truncate mt-0.5">{question.stem}</p>
                </div>

                {/* Your answer / correct */}
                <div className="hidden sm:flex items-center gap-3 shrink-0 text-xs">
                  {wasAnswered && (
                    <span className={[
                      'rounded-full px-2 py-0.5 font-semibold',
                      isCorrect ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700',
                    ].join(' ')}>
                      You: {response.selectedAnswer}
                    </span>
                  )}
                  {!isCorrect && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                      Ans: {question.correctAnswer}
                    </span>
                  )}
                </div>

                {/* Chevron */}
                <ChevronIcon className={[
                  'h-4 w-4 text-forest-400 shrink-0 transition-transform duration-200',
                  isExpanded ? 'rotate-180' : '',
                ].join(' ')} />
              </button>

              {/* Expanded detail */}
              {isExpanded && (
                <div className="border-t border-cream-100 bg-cream-50 px-6 py-5 flex flex-col gap-5">
                  {/* Passage */}
                  {question.passage && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-forest-400 mb-2">Passage</p>
                      <div className="rounded-lg border border-cream-200 bg-white p-4 text-sm text-forest-700 leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                        {question.passage}
                      </div>
                    </div>
                  )}

                  {/* Stem */}
                  <p className="text-sm font-medium text-forest-900 leading-relaxed">{question.stem}</p>

                  {/* Options */}
                  <div className="flex flex-col gap-2">
                    {options.map((opt) => {
                      const isStudentChoice = response.selectedAnswer === opt.label
                      const isCorrectAnswer = question.correctAnswer === opt.label

                      return (
                        <div
                          key={opt.label}
                          className={[
                            'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
                            isCorrectAnswer
                              ? 'border-emerald-300 bg-emerald-50'
                              : isStudentChoice && !isCorrectAnswer
                                ? 'border-red-300 bg-red-50'
                                : 'border-cream-200 bg-white text-forest-400',
                          ].join(' ')}
                        >
                          <span className={[
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                            isCorrectAnswer
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : isStudentChoice
                                ? 'border-red-500 bg-red-500 text-white'
                                : 'border-cream-300 text-forest-400',
                          ].join(' ')}>
                            {opt.label}
                          </span>
                          <span className={[
                            'flex-1',
                            isCorrectAnswer ? 'text-emerald-800 font-medium' :
                            isStudentChoice ? 'text-red-800 font-medium' : 'text-forest-400',
                          ].join(' ')}>
                            {opt.text}
                          </span>
                          {isCorrectAnswer && (
                            <span className="text-xs font-semibold text-emerald-600 shrink-0">Correct</span>
                          )}
                          {isStudentChoice && !isCorrectAnswer && (
                            <span className="text-xs font-semibold text-red-500 shrink-0">Your answer</span>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* Explanation */}
                  {question.explanation && (
                    <div className="rounded-xl border border-forest-200 bg-forest-50 px-5 py-4">
                      <p className="text-xs font-semibold uppercase tracking-widest text-forest-500 mb-1.5">Explanation</p>
                      <p className="text-sm text-forest-800 leading-relaxed">{question.explanation}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function DifficultyPip({ difficulty }: { difficulty: string }) {
  const map: Record<string, string> = {
    EASY: 'bg-emerald-400',
    MEDIUM: 'bg-amber-400',
    HARD: 'bg-red-400',
  }
  return (
    <span
      className={[
        'inline-block h-2 w-2 rounded-full',
        map[difficulty] ?? 'bg-cream-300',
      ].join(' ')}
      title={difficulty.charAt(0) + difficulty.slice(1).toLowerCase()}
    />
  )
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
    </svg>
  )
}
