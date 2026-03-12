'use client'

import { use, useReducer, useEffect, useCallback, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import TestHeader from '@/components/test/TestHeader'
import QuestionDisplay from '@/components/test/QuestionDisplay'
import QuestionGrid from '@/components/test/QuestionGrid'
import SubmitSectionModal from '@/components/test/SubmitSectionModal'
import Button from '@/components/ui/Button'
import type { SessionWithSections, SectionWithResponses, QuestionWithoutAnswer, ApiResponse } from '@/types'

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

type TestPhase = 'LOADING' | 'INSTRUCTIONS' | 'SECTION_ACTIVE' | 'SECTION_BREAK' | 'SUBMITTED' | 'ERROR'

interface TestState {
  phase: TestPhase
  session: SessionWithSections | null
  currentSectionIndex: number
  currentQuestionIndex: number
  answers: Record<string, string | null>
  flagged: Record<string, boolean>
  showQuestionGrid: boolean
  error: string | null
}

type TestAction =
  | { type: 'SESSION_LOADED'; session: SessionWithSections }
  | { type: 'START_SECTION'; startedAt: string }
  | { type: 'SELECT_ANSWER'; questionId: string; answer: string | null }
  | { type: 'TOGGLE_FLAG'; questionId: string }
  | { type: 'NAVIGATE'; index: number }
  | { type: 'NEXT_QUESTION' }
  | { type: 'PREV_QUESTION' }
  | { type: 'TOGGLE_GRID' }
  | { type: 'SECTION_SUBMITTED'; sessionComplete: boolean }
  | { type: 'BEGIN_NEXT_SECTION' }
  | { type: 'SET_ERROR'; error: string }

function buildInitialAnswersAndFlags(session: SessionWithSections) {
  const answers: Record<string, string | null> = {}
  const flagged: Record<string, boolean> = {}
  for (const section of session.sections) {
    for (const response of section.responses) {
      answers[response.questionId] = response.selectedAnswer ?? null
      flagged[response.questionId] = response.flaggedForReview
    }
  }
  return { answers, flagged }
}

function resolvePhaseFromSession(session: SessionWithSections): {
  phase: TestPhase
  currentSectionIndex: number
} {
  if (session.status === 'COMPLETED') {
    return { phase: 'SUBMITTED', currentSectionIndex: session.currentSectionIndex }
  }
  const idx = session.currentSectionIndex
  const section = session.sections[idx]
  if (!section) return { phase: 'SUBMITTED', currentSectionIndex: idx }
  if (section.status === 'IN_PROGRESS') return { phase: 'SECTION_ACTIVE', currentSectionIndex: idx }
  if (section.status === 'COMPLETED' || section.status === 'TIMED_OUT') {
    return { phase: 'SECTION_BREAK', currentSectionIndex: idx }
  }
  return { phase: 'INSTRUCTIONS', currentSectionIndex: idx }
}

function testReducer(state: TestState, action: TestAction): TestState {
  switch (action.type) {
    case 'SESSION_LOADED': {
      const { answers, flagged } = buildInitialAnswersAndFlags(action.session)
      const { phase, currentSectionIndex } = resolvePhaseFromSession(action.session)
      return { ...state, phase, session: action.session, currentSectionIndex, currentQuestionIndex: 0, answers, flagged }
    }
    case 'START_SECTION': {
      if (!state.session) return state
      const sections = state.session.sections.map((sec: SectionWithResponses, i: number) =>
        i === state.currentSectionIndex
          ? { ...sec, status: 'IN_PROGRESS' as const, startedAt: new Date(action.startedAt) }
          : sec
      )
      return { ...state, phase: 'SECTION_ACTIVE', session: { ...state.session, sections }, currentQuestionIndex: 0 }
    }
    case 'SELECT_ANSWER':
      return { ...state, answers: { ...state.answers, [action.questionId]: action.answer } }
    case 'TOGGLE_FLAG':
      return { ...state, flagged: { ...state.flagged, [action.questionId]: !state.flagged[action.questionId] } }
    case 'NAVIGATE': {
      const section = state.session?.sections[state.currentSectionIndex]
      const max = (section?.responses.length ?? 1) - 1
      return { ...state, currentQuestionIndex: Math.max(0, Math.min(action.index, max)), showQuestionGrid: false }
    }
    case 'NEXT_QUESTION': {
      const section = state.session?.sections[state.currentSectionIndex]
      const max = (section?.responses.length ?? 1) - 1
      return { ...state, currentQuestionIndex: Math.min(state.currentQuestionIndex + 1, max) }
    }
    case 'PREV_QUESTION':
      return { ...state, currentQuestionIndex: Math.max(state.currentQuestionIndex - 1, 0) }
    case 'TOGGLE_GRID':
      return { ...state, showQuestionGrid: !state.showQuestionGrid }
    case 'SECTION_SUBMITTED':
      return { ...state, phase: action.sessionComplete ? 'SUBMITTED' : 'SECTION_BREAK', showQuestionGrid: false }
    case 'BEGIN_NEXT_SECTION':
      return { ...state, currentSectionIndex: state.currentSectionIndex + 1, currentQuestionIndex: 0, phase: 'INSTRUCTIONS' }
    case 'SET_ERROR':
      return { ...state, phase: 'ERROR', error: action.error }
    default:
      return state
  }
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function TestPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params)
  const router = useRouter()

  const [state, dispatch] = useReducer(testReducer, {
    phase: 'LOADING',
    session: null,
    currentSectionIndex: 0,
    currentQuestionIndex: 0,
    answers: {},
    flagged: {},
    showQuestionGrid: false,
    error: null,
  })

  const timeSpentRef = useRef<Record<string, number>>({})
  const questionStartRef = useRef<number>(Date.now())
  const pendingSaveRef = useRef<{ questionId: string; answer: string | null; isFlagged: boolean } | null>(null)
  const saveStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [showSubmitModal, setShowSubmitModal] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')

  // Load session
  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/sessions/${sessionId}`)
        const json = (await res.json()) as ApiResponse<SessionWithSections>
        if (!res.ok || 'error' in json) {
          dispatch({ type: 'SET_ERROR', error: 'error' in json ? json.error : 'Failed to load session' })
          return
        }
        dispatch({ type: 'SESSION_LOADED', session: json.data })
      } catch {
        dispatch({ type: 'SET_ERROR', error: 'Network error. Please refresh.' })
      }
    }
    void load()
  }, [sessionId])

  // Poll for results when submitted — bounded to 30s to avoid infinite loop
  useEffect(() => {
    if (state.phase !== 'SUBMITTED') return
    let attempts = 0
    const MAX_ATTEMPTS = 30
    const poll = setInterval(async () => {
      attempts++
      try {
        const res = await fetch(`/api/sessions/${sessionId}/results`)
        const json = (await res.json()) as ApiResponse<unknown>
        if (!('error' in json) && json.data !== null) {
          clearInterval(poll)
          router.push(`/test/${sessionId}/results`)
          return
        }
      } catch { /* keep polling */ }
      if (attempts >= MAX_ATTEMPTS) {
        clearInterval(poll)
        dispatch({ type: 'SET_ERROR', error: 'Scoring is taking longer than expected. Please refresh the page.' })
      }
    }, 1000)
    return () => clearInterval(poll)
  }, [state.phase, sessionId, router])

  const markSaved = useCallback(() => {
    setSaveStatus('saved')
    if (saveStatusTimerRef.current) clearTimeout(saveStatusTimerRef.current)
    saveStatusTimerRef.current = setTimeout(() => setSaveStatus('idle'), 1500)
  }, [])

  // Flush the pending save for the current question (called on navigation and submit)
  const flushSave = useCallback(async () => {
    const pending = pendingSaveRef.current
    if (!pending) return
    pendingSaveRef.current = null
    const timeSpentMs = timeSpentRef.current[pending.questionId] ?? 0
    setSaveStatus('saving')
    try {
      await fetch(`/api/sessions/${sessionId}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: pending.questionId,
          selectedAnswer: pending.answer,
          flaggedForReview: pending.isFlagged,
          timeSpentMs,
        }),
      })
      markSaved()
    } catch {
      setSaveStatus('idle')
    }
  }, [sessionId, markSaved])

  // Immediate save — used for flag toggles
  const saveAnswer = useCallback(
    (questionId: string, answer: string | null, isFlagged: boolean) => {
      const timeSpentMs = timeSpentRef.current[questionId] ?? 0
      setSaveStatus('saving')
      fetch(`/api/sessions/${sessionId}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId, selectedAnswer: answer, flaggedForReview: isFlagged, timeSpentMs }),
      })
        .then(markSaved)
        .catch(() => setSaveStatus('idle'))
    },
    [sessionId, markSaved]
  )

  const recordTimeAndNavigate = useCallback(
    (nextIndex: number, currentResponse: SectionWithResponses['responses'][number] | undefined) => {
      if (currentResponse) {
        const elapsed = Date.now() - questionStartRef.current
        timeSpentRef.current[currentResponse.questionId] =
          (timeSpentRef.current[currentResponse.questionId] ?? 0) + elapsed
      }
      questionStartRef.current = Date.now()
      void flushSave() // save current question's answer before leaving
      dispatch({ type: 'NAVIGATE', index: nextIndex })
    },
    [flushSave]
  )

  const handleSelectAnswer = useCallback(
    (questionId: string, label: string) => {
      dispatch({ type: 'SELECT_ANSWER', questionId, answer: label })
      // Mark dirty — will be flushed on navigation or submit
      pendingSaveRef.current = { questionId, answer: label, isFlagged: state.flagged[questionId] ?? false }
    },
    [state.flagged]
  )

  const handleToggleFlag = useCallback(
    (questionId: string, currentAnswer: string | null) => {
      const nextFlagged = !(state.flagged[questionId] ?? false)
      dispatch({ type: 'TOGGLE_FLAG', questionId })
      pendingSaveRef.current = null // immediate save below supersedes pending
      saveAnswer(questionId, currentAnswer, nextFlagged)
    },
    [saveAnswer, state.flagged]
  )

  const handleStartSection = useCallback(async () => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/start-section`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sectionIndex: state.currentSectionIndex }),
      })
      const json = (await res.json()) as ApiResponse<{ startedAt: string }>
      if (!res.ok || 'error' in json) {
        dispatch({ type: 'SET_ERROR', error: 'error' in json ? json.error : 'Failed to start section' })
        return
      }
      questionStartRef.current = Date.now()
      dispatch({ type: 'START_SECTION', startedAt: json.data.startedAt })
    } catch {
      dispatch({ type: 'SET_ERROR', error: 'Network error. Please try again.' })
    }
  }, [sessionId, state.currentSectionIndex])

  const handleSubmitSection = useCallback(
    async (timedOut = false) => {
      if (submitting) return
      setSubmitting(true)
      setShowSubmitModal(false)

      // Ensure the last answer is persisted before the section is finalized
      await flushSave()

      try {
        const res = await fetch(`/api/sessions/${sessionId}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sectionIndex: state.currentSectionIndex, timedOut }),
        })
        const json = (await res.json()) as ApiResponse<{ sessionComplete: boolean }>
        if (!res.ok || 'error' in json) {
          dispatch({ type: 'SET_ERROR', error: 'error' in json ? json.error : 'Submission failed' })
          return
        }
        dispatch({ type: 'SECTION_SUBMITTED', sessionComplete: json.data.sessionComplete })
      } catch {
        dispatch({ type: 'SET_ERROR', error: 'Network error during submission. Please try again.' })
      } finally {
        setSubmitting(false)
      }
    },
    [sessionId, state.currentSectionIndex, submitting, flushSave]
  )

  const handleTimerExpire = useCallback(() => {
    void handleSubmitSection(true)
  }, [handleSubmitSection])

  // ---------------------------------------------------------------------------
  // Derived values
  // ---------------------------------------------------------------------------
  const currentSection = state.session?.sections[state.currentSectionIndex] as SectionWithResponses | undefined
  const currentResponse = currentSection?.responses[state.currentQuestionIndex]
  const currentQuestion = currentResponse?.question as QuestionWithoutAnswer | undefined
  const totalQuestions = currentSection?.responses.length ?? 0
  const answeredCount = currentSection?.responses.filter(
    (r: SectionWithResponses['responses'][number]) =>
      state.answers[r.questionId] !== null && state.answers[r.questionId] !== undefined
  ).length ?? 0
  const flaggedCount = currentSection?.responses.filter(
    (r: SectionWithResponses['responses'][number]) => state.flagged[r.questionId]
  ).length ?? 0
  const sectionName = currentSection?.type === 'READING_WRITING' ? 'Reading & Writing' : 'Math'
  const isFirstQuestion = state.currentQuestionIndex === 0
  const isLastQuestion = state.currentQuestionIndex === totalQuestions - 1

  // ---------------------------------------------------------------------------
  // LOADING
  // ---------------------------------------------------------------------------
  if (state.phase === 'LOADING') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-forest-200 border-t-forest-700" />
          <p className="text-sm font-medium text-forest-500">Loading your test…</p>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // ERROR
  // ---------------------------------------------------------------------------
  if (state.phase === 'ERROR') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100 px-6">
        <div className="card p-10 max-w-md text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
            <span className="text-2xl">⚠️</span>
          </div>
          <h1 className="text-xl font-bold text-forest-900">Something went wrong</h1>
          <p className="mt-2 text-sm text-forest-500">{state.error}</p>
          <Button className="mt-6" onClick={() => router.push('/')}>
            Return to Dashboard
          </Button>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // SUBMITTED
  // ---------------------------------------------------------------------------
  if (state.phase === 'SUBMITTED') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-forest-900 px-6">
        {/* Animated check */}
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-lime-400">
          <CheckIcon className="h-10 w-10 text-forest-900" />
        </div>
        <div className="text-center">
          <h1 className="text-3xl font-bold text-white">Test Submitted!</h1>
          <p className="mt-2 text-forest-300">We&apos;re scoring your responses…</p>
        </div>
        <div className="card px-6 py-4 flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-forest-200 border-t-forest-700" />
          <span className="text-sm font-medium text-forest-700">Calculating your score</span>
        </div>
        <p className="text-xs text-forest-500">You&apos;ll be redirected automatically.</p>
      </div>
    )
  }

  if (!state.session || !currentSection) return null

  // ---------------------------------------------------------------------------
  // INSTRUCTIONS
  // ---------------------------------------------------------------------------
  if (state.phase === 'INSTRUCTIONS') {
    const isFirstSection = state.currentSectionIndex === 0
    const timeMinutes = Math.round(currentSection.timeLimitSeconds / 60)
    const isMath = currentSection.type === 'MATH'

    return (
      <div className="min-h-screen bg-cream-100">
        {/* Nav */}
        <nav className="nav-bar">
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-6 py-4">
            <SatLogo />
            <span className="font-semibold text-white">SAT Practice Portal</span>
          </div>
        </nav>

        <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-14">
          {/* Hero */}
          <div>
            <span className={isMath ? 'badge-math' : 'badge-rw'}>
              {isFirstSection ? 'Section 1 of 2' : 'Section 2 of 2'}
            </span>
            <h1 className="mt-3 text-4xl font-bold text-forest-900 tracking-tight">{sectionName}</h1>
            <p className="mt-1.5 text-forest-500">
              {totalQuestions} questions · {timeMinutes} minutes
            </p>
          </div>

          {/* Instructions card */}
          <div className="card p-7">
            <h2 className="font-semibold text-forest-900 mb-5 text-base">Before you begin</h2>
            <ul className="space-y-4">
              {[
                'Read each question carefully. Some questions include a reading passage.',
                'Select the best answer from the four choices provided.',
                'Flag questions for review and come back before submitting.',
                'Your answers save automatically — a refresh won\'t lose your work.',
                'The timer starts when you click Begin. The section auto-submits at time\'s end.',
                ...(isMath ? ['A calculator is permitted for all Math questions.'] : []),
              ].map((text, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-100 text-xs font-bold text-forest-700">
                    {i + 1}
                  </span>
                  <span className="text-sm text-forest-700 leading-relaxed">{text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Time callout */}
          <div className="flex items-center gap-4 rounded-xl border border-lime-300 bg-lime-100 px-5 py-4">
            <ClockIconSolid className="h-5 w-5 text-forest-700 shrink-0" />
            <p className="text-sm font-medium text-forest-800">
              You have <strong>{timeMinutes} minutes</strong> to complete this section once you begin.
              The timer begins immediately.
            </p>
          </div>

          <Button size="lg" onClick={handleStartSection} className="self-start">
            Begin {sectionName} →
          </Button>
        </main>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // SECTION BREAK
  // ---------------------------------------------------------------------------
  if (state.phase === 'SECTION_BREAK') {
    const nextSection = state.session.sections[state.currentSectionIndex + 1]
    const nextName = nextSection?.type === 'MATH' ? 'Math' : 'Reading & Writing'
    const nextTime = nextSection ? Math.round(nextSection.timeLimitSeconds / 60) : 35
    const nextCount = nextSection?.responses.length ?? 22

    return (
      <div className="min-h-screen bg-forest-900 flex flex-col items-center justify-center gap-8 px-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-lime-400">
          <CheckIcon className="h-10 w-10 text-forest-900" />
        </div>

        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-forest-400 mb-2">Section 1 Complete</p>
          <h1 className="text-3xl font-bold text-white">Reading &amp; Writing done!</h1>
          <p className="mt-2 text-forest-300 max-w-sm">
            Take a short break before continuing. Your answers are saved.
          </p>
        </div>

        <div className="card w-full max-w-sm p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-forest-400 mb-3">Up next</p>
          <p className="text-lg font-bold text-forest-900">{nextName}</p>
          <p className="text-sm text-forest-500 mt-0.5">{nextCount} questions · {nextTime} minutes</p>
        </div>

        <Button size="lg" onClick={() => dispatch({ type: 'BEGIN_NEXT_SECTION' })}>
          Continue to Section 2 →
        </Button>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // SECTION ACTIVE
  // ---------------------------------------------------------------------------
  if (!currentQuestion || !currentResponse) return null

  const responsesForGrid = currentSection.responses.map((r: SectionWithResponses['responses'][number]) => ({
    ...r,
    selectedAnswer: state.answers[r.questionId] ?? null,
    flaggedForReview: state.flagged[r.questionId] ?? false,
    question: r.question as QuestionWithoutAnswer,
  }))

  return (
    <div className="min-h-screen bg-cream-50">
      <TestHeader
        sectionName={sectionName}
        questionNumber={state.currentQuestionIndex + 1}
        totalQuestions={totalQuestions}
        startedAt={
          currentSection.startedAt instanceof Date
            ? currentSection.startedAt.toISOString()
            : (currentSection.startedAt as unknown as string)
        }
        timeLimitSeconds={currentSection.timeLimitSeconds}
        onExpire={handleTimerExpire}
      />

      {/* Content */}
      <main className="mx-auto max-w-5xl px-6 pb-32 pt-24">
        <QuestionDisplay
          question={currentQuestion}
          selectedAnswer={state.answers[currentResponse.questionId] ?? null}
          flagged={state.flagged[currentResponse.questionId] ?? false}
          onSelectAnswer={(label) => handleSelectAnswer(currentResponse.questionId, label)}
          onToggleFlag={() =>
            handleToggleFlag(currentResponse.questionId, state.answers[currentResponse.questionId] ?? null)
          }
        />
      </main>

      {/* Bottom nav */}
      <div className="fixed bottom-0 left-0 right-0 border-t border-cream-200 bg-white/95 backdrop-blur-md">
        <div className="relative mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
          {/* Save status — centered, unobtrusive */}
          <div className={`pointer-events-none absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 text-xs transition-opacity duration-300 ${saveStatus === 'idle' ? 'opacity-0' : 'opacity-100'}`}>
            {saveStatus === 'saving' ? (
              <>
                <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-forest-400" />
                <span className="text-forest-400">Saving…</span>
              </>
            ) : (
              <>
                <div className="h-1.5 w-1.5 rounded-full bg-lime-500" />
                <span className="text-forest-500">Saved</span>
              </>
            )}
          </div>
          {/* Left */}
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={isFirstQuestion}
              onClick={() => recordTimeAndNavigate(state.currentQuestionIndex - 1, currentResponse)}
            >
              ← Prev
            </Button>
            <button
              onClick={() => dispatch({ type: 'TOGGLE_GRID' })}
              className="flex items-center gap-1.5 rounded-full border border-cream-300 bg-white px-3.5 py-1.5 text-sm font-medium text-forest-600 hover:bg-cream-100 transition-colors cursor-pointer"
              aria-expanded={state.showQuestionGrid}
            >
              <span className="font-semibold">{answeredCount}/{totalQuestions}</span>
              <span className="text-forest-400 hidden sm:inline">answered</span>
              {flaggedCount > 0 && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-xs font-bold text-white">
                  {flaggedCount}
                </span>
              )}
            </button>
          </div>

          {/* Right */}
          <div className="flex items-center gap-2">
            {!isLastQuestion ? (
              <Button
                size="sm"
                onClick={() => recordTimeAndNavigate(state.currentQuestionIndex + 1, currentResponse)}
              >
                Next →
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setShowSubmitModal(true)}
              >
                Submit Section
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Question grid overlay */}
      {state.showQuestionGrid && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-forest-950/40 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) dispatch({ type: 'TOGGLE_GRID' }) }}
        >
          <div className="w-full max-w-3xl rounded-t-2xl border-t border-cream-200 bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-forest-900">Question Navigator</h2>
                <p className="text-xs text-forest-400 mt-0.5">{answeredCount} of {totalQuestions} answered</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => setShowSubmitModal(true)}
                >
                  Submit Section
                </Button>
                <button
                  onClick={() => dispatch({ type: 'TOGGLE_GRID' })}
                  className="rounded-lg p-1.5 text-forest-400 hover:bg-cream-100 hover:text-forest-700 transition-colors cursor-pointer"
                  aria-label="Close navigator"
                >
                  <XIcon className="h-5 w-5" />
                </button>
              </div>
            </div>
            <QuestionGrid
              responses={responsesForGrid}
              currentIndex={state.currentQuestionIndex}
              onNavigate={(index) => recordTimeAndNavigate(index, currentResponse)}
            />
          </div>
        </div>
      )}

      {/* Submit confirmation modal */}
      <SubmitSectionModal
        open={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        onConfirm={() => void handleSubmitSection(false)}
        answeredCount={answeredCount}
        totalQuestions={totalQuestions}
        flaggedCount={flaggedCount}
        sectionName={sectionName}
        submitting={submitting}
      />
    </div>
  )
}

// ── Icons ────────────────────────────────────────────────────────────────────

function SatLogo() {
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime-400">
      <span className="text-xs font-black text-forest-900">SAT</span>
    </div>
  )
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  )
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
    </svg>
  )
}

function ClockIconSolid({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-13a.75.75 0 00-1.5 0v5c0 .414.336.75.75.75h4a.75.75 0 000-1.5h-3.25V5z" clipRule="evenodd" />
    </svg>
  )
}
