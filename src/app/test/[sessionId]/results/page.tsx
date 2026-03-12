import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { db } from '@/lib/db'
import ScoreCard from '@/components/results/ScoreCard'
import SkillBreakdown from '@/components/results/SkillBreakdown'
import QuestionReview from '@/components/results/QuestionReview'
import type { ResultSkillBreakdown, TimeAnalysis } from '@/types'

interface ResultsPageProps {
  params: Promise<{ sessionId: string }>
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface FullResponse {
  id: string
  questionId: string
  selectedAnswer: string | null
  isCorrect: boolean | null
  timeSpentMs: number | null
  flaggedForReview: boolean
  position: number
  question: {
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
}

// ── Computation helpers ───────────────────────────────────────────────────────

function buildSkillBreakdown(responses: FullResponse[]): ResultSkillBreakdown {
  const breakdown: ResultSkillBreakdown = {}
  const timeSums: Record<string, { sum: number; count: number }> = {}

  for (const r of responses) {
    const key = r.question.rwSkill ?? r.question.mathSkill ?? r.question.domain
    if (!breakdown[key]) breakdown[key] = { correct: 0, total: 0, avgTimeMs: 0 }
    breakdown[key].total += 1
    if (r.isCorrect === true) breakdown[key].correct += 1
    if (r.timeSpentMs != null) {
      if (!timeSums[key]) timeSums[key] = { sum: 0, count: 0 }
      timeSums[key].sum += r.timeSpentMs
      timeSums[key].count += 1
    }
  }
  for (const [key, { sum, count }] of Object.entries(timeSums)) {
    if (count > 0 && breakdown[key]) breakdown[key].avgTimeMs = Math.round(sum / count)
  }
  return breakdown
}



// ── Page ──────────────────────────────────────────────────────────────────────

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { sessionId } = await params
  const { userId: clerkId } = await auth()
  if (!clerkId) redirect('/sign-in')

  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user) redirect('/sign-in')

  const result = await db.result.findUnique({
    where: { sessionId },
    include: { session: { select: { userId: true } } },
  })

  if (!result) redirect(`/test/${sessionId}`)
  if (result.session.userId !== user.id) redirect('/')

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: {
      sections: {
        orderBy: { index: 'asc' },
        include: {
          responses: {
            orderBy: { position: 'asc' },
            include: {
              question: {
                select: {
                  id: true, stem: true, passage: true, options: true,
                  correctAnswer: true, explanation: true,
                  domain: true, rwSkill: true, mathSkill: true, difficulty: true,
                },
              },
            },
          },
        },
      },
    },
  })

  if (!session) redirect('/')

  const rwSection   = session.sections.find((s: typeof session.sections[number]) => s.type === 'READING_WRITING')
  const mathSection = session.sections.find((s: typeof session.sections[number]) => s.type === 'MATH')

  const rwResponses   = (rwSection?.responses ?? []) as FullResponse[]
  const mathResponses = (mathSection?.responses ?? []) as FullResponse[]
  const allResponses  = [...rwResponses, ...mathResponses]

  const rwBreakdown   = buildSkillBreakdown(rwResponses)
  const mathBreakdown = buildSkillBreakdown(mathResponses)


  const flaggedResponses = allResponses.filter((r) => r.flaggedForReview)
  const flaggedCorrect   = flaggedResponses.filter((r) => r.isCorrect === true).length

  const timeAnalysis = result.timeAnalysis as TimeAnalysis
  const avgTimeSecs  = timeAnalysis.avgTimePerQuestion
    ? Math.round(timeAnalysis.avgTimePerQuestion / 1000)
    : null

  const totalAnswered  = result.rwTotal + result.mathTotal - (timeAnalysis.unansweredCount ?? 0)
  const totalQuestions = result.rwTotal + result.mathTotal
  const overallPct     = Math.round(((result.rwCorrect + result.mathCorrect) / totalQuestions) * 100)

  return (
    <div className="min-h-screen bg-cream-100">
      {/* Nav */}
      <nav className="nav-bar">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime-400">
              <span className="text-xs font-black text-forest-900">SAT</span>
            </div>
            <span className="font-semibold text-white">SAT Practice Portal</span>
          </div>
          <Link
            href="/"
            className="rounded-full border border-white/20 px-4 py-1.5 text-sm font-medium text-white/80 hover:bg-white/10 transition-colors"
          >
            ← Dashboard
          </Link>
        </div>
      </nav>

      <main className="mx-auto max-w-4xl px-6 py-10 flex flex-col gap-10">

        {/* ── Score hero ── */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-widest text-forest-500 mb-1">Practice Test Results</p>
          <h1 className="text-3xl font-bold text-forest-900 tracking-tight mb-5">Your Score</h1>
          <ScoreCard
            totalScore={result.totalScore}
            rwScore={result.rwScore}
            mathScore={result.mathScore}
            rwCorrect={result.rwCorrect}
            rwTotal={result.rwTotal}
            mathCorrect={result.mathCorrect}
            mathTotal={result.mathTotal}
          />
        </section>

        {/* ── Quick stats ── */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard icon="🎯" label="Accuracy" value={`${overallPct}%`} sub={`${result.rwCorrect + result.mathCorrect} correct`} />
          <StatCard icon="⏱"  label="Avg / Question" value={avgTimeSecs != null ? `${avgTimeSecs}s` : '—'} sub="SAT target is ~70s" />
          <StatCard icon="📝" label="Answered" value={`${totalAnswered}/${totalQuestions}`} sub={timeAnalysis.unansweredCount > 0 ? `${timeAnalysis.unansweredCount} skipped` : 'All completed'} highlight={timeAnalysis.unansweredCount > 0} />
          <StatCard icon="🚩" label="Flagged" value={String(flaggedResponses.length)} sub={flaggedResponses.length > 0 ? `${flaggedCorrect} correct` : 'None flagged'} />
        </section>



        {/* ── Skill breakdowns ── */}
        <section>
          <h2 className="text-xl font-bold text-forest-900 tracking-tight mb-4">Skill Breakdown</h2>
          <div className="flex flex-col gap-5">
            <SkillBreakdown skillBreakdown={rwBreakdown} section="rw" />
            <SkillBreakdown skillBreakdown={mathBreakdown} section="math" />
          </div>
        </section>

        {/* ── Question review ── */}
        <section>
          <h2 className="text-xl font-bold text-forest-900 tracking-tight mb-4">Review Your Answers</h2>
          <div className="flex flex-col gap-5">
            {session.sections.map((section: typeof session.sections[number]) => (
              <QuestionReview
                key={section.id}
                sectionLabel={section.type === 'READING_WRITING' ? 'Reading & Writing' : 'Math'}
                responses={section.responses as FullResponse[]}
              />
            ))}
          </div>
        </section>

        {/* ── CTA ── */}
        <div className="pb-8 text-center">
          <Link href="/" className="btn-lime inline-flex items-center gap-2 px-8 py-3.5 text-base rounded-full shadow-sm">
            Take Another Practice Test →
          </Link>
          <p className="mt-3 text-sm text-forest-400">Your scores are saved in your dashboard.</p>
        </div>
      </main>
    </div>
  )
}

function StatCard({ icon, label, value, sub, highlight = false }: {
  icon: string; label: string; value: string; sub: string; highlight?: boolean
}) {
  return (
    <div className={['card p-4', highlight ? 'border-amber-300' : ''].join(' ')}>
      <span className="text-xl">{icon}</span>
      <p className="text-xs font-semibold uppercase tracking-widest text-forest-400 mt-2 mb-1">{label}</p>
      <p className={['text-2xl font-bold tabular-nums', highlight ? 'text-amber-600' : 'text-forest-900'].join(' ')}>
        {value}
      </p>
      <p className="text-xs text-forest-400 mt-0.5">{sub}</p>
    </div>
  )
}
