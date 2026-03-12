import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { UserButton } from '@clerk/nextjs'
import Link from 'next/link'
import { db } from '@/lib/db'
import TestModeSelector from '@/components/dashboard/TestModeSelector'
import ScoreTrend from '@/components/dashboard/ScoreTrend'

export default async function DashboardPage() {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const user = await currentUser()

  const dbUser = await db.user.findUnique({
    where: { clerkId: userId },
    include: {
      sessions: {
        orderBy: { startedAt: 'desc' },
        take: 10,
        include: { result: true },
      },
    },
  })

  const previousSessions = dbUser?.sessions ?? ([] as NonNullable<typeof dbUser>['sessions'])

  const displayName =
    user?.firstName ??
    user?.emailAddresses[0]?.emailAddress?.split('@')[0] ??
    'Student'

  const email = user?.emailAddresses[0]?.emailAddress ?? ''

  // Stats
  const completedSessions = previousSessions.filter((s) => s.status === 'COMPLETED' && s.result)
  const testsCompleted = completedSessions.length
  const inProgressSession = previousSessions.find((s) => s.status === 'IN_PROGRESS') ?? null

  const bestRw = completedSessions.reduce(
    (best, s) => (s.result?.rwTotal ? Math.max(best ?? 0, s.result.rwScore) : best),
    null as number | null,
  )
  const bestMath = completedSessions.reduce(
    (best, s) => (s.result?.mathTotal ? Math.max(best ?? 0, s.result.mathScore) : best),
    null as number | null,
  )

  // Overall accuracy across all completed sessions
  const totalCorrect = completedSessions.reduce(
    (sum, s) => sum + (s.result ? s.result.rwCorrect + s.result.mathCorrect : 0), 0,
  )
  const totalAnswered = completedSessions.reduce(
    (sum, s) => sum + (s.result ? s.result.rwTotal + s.result.mathTotal : 0), 0,
  )
  const overallAccuracy = totalAnswered > 0
    ? Math.round((totalCorrect / totalAnswered) * 100)
    : null

  // Score trend: completed sessions with results, oldest→newest
  const trendPoints = [...completedSessions]
    .reverse()
    .map((s) => ({
      date: s.startedAt.toISOString(),
      totalScore: s.result!.totalScore,
      rwScore: s.result!.rwScore,
      mathScore: s.result!.mathScore,
    }))

  // Only show the 5 most recent for the history table
  const recentSessions = previousSessions.slice(0, 5)

  return (
    <div className="min-h-screen bg-cream-100">
      {/* Nav */}
      <nav className="nav-bar">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime-400">
              <span className="text-xs font-black text-forest-900">SAT</span>
            </div>
            <span className="font-semibold text-white">SAT Practice Portal</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-white">{displayName}</p>
              <p className="text-xs text-forest-400">{email}</p>
            </div>
            <UserButton />
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-forest-800">
        <div className="mx-auto max-w-5xl px-6 py-12 flex flex-col gap-8">
          {/* Resume banner */}
          {inProgressSession && (
            <div className="flex items-center justify-between rounded-xl border border-lime-400/30 bg-lime-400/10 px-5 py-3 gap-4">
              <div className="flex items-center gap-3">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-400 opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-lime-400" />
                </span>
                <p className="text-sm font-medium text-white">You have a test in progress</p>
              </div>
              <Link
                href={`/test/${inProgressSession.id}`}
                className="shrink-0 rounded-full bg-lime-400 px-4 py-1.5 text-xs font-bold text-forest-900 hover:bg-lime-300 transition-colors"
              >
                Resume →
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-forest-400">
              Welcome back, {displayName}
            </p>
            <h1 className="text-3xl font-black text-white leading-tight tracking-tight">
              What would you like to practice?
            </h1>
            <p className="text-forest-300 text-sm max-w-lg">
              Choose a section or run the full timed SAT. Progress saves automatically.
            </p>
          </div>

          <TestModeSelector />
        </div>
      </section>


      {/* Main content */}
      <main className="mx-auto max-w-5xl px-6 py-10 flex flex-col gap-8">
        {/* Score trend */}
        {trendPoints.length >= 2 && (
          <section>
            <h2 className="text-lg font-bold text-forest-900 mb-4 tracking-tight">Score Progress</h2>
            <div className="max-w-sm">
              <ScoreTrend points={trendPoints} />
            </div>
          </section>
        )}

        {/* Stats row — shown when 1+ completed test */}
        {testsCompleted > 0 && (
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-forest-400 mb-4">Your Stats</h2>
            <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
              <Stat label="Tests completed" value={String(testsCompleted)} />
              {bestRw !== null && (
                <Stat label="Best R&W score" value={String(bestRw)} color="text-rw-600" />
              )}
              {bestMath !== null && (
                <Stat label="Best Math score" value={String(bestMath)} color="text-math-600" />
              )}
              {overallAccuracy !== null && (
                <Stat label="Overall accuracy" value={`${overallAccuracy}%`} />
              )}
            </div>
          </section>
        )}

        {/* Previous attempts */}
        {recentSessions.length > 0 ? (
          <section>
            <h2 className="text-lg font-bold text-forest-900 mb-4 tracking-tight">Recent Attempts</h2>
            <div className="flex flex-col gap-3">
              {recentSessions.map((session) => {
                const date = new Date(session.startedAt).toLocaleDateString('en-US', {
                  month: 'short', day: 'numeric', year: 'numeric',
                })
                return (
                  <div key={session.id} className="card p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream-100">
                        <CalendarIcon className="h-5 w-5 text-forest-500" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-forest-900">{date}</p>
                        <StatusPill status={session.status} />
                      </div>
                    </div>

                    {session.result && (
                      <div className="hidden sm:flex items-center gap-5">
                        {session.result.rwTotal > 0 && session.result.mathTotal > 0 && (
                          <ScoreChip label="Total" value={session.result.totalScore} big />
                        )}
                        {session.result.rwTotal > 0 && (
                          <ScoreChip label="R&W" value={session.result.rwScore} color="text-rw-600" />
                        )}
                        {session.result.mathTotal > 0 && (
                          <ScoreChip label="Math" value={session.result.mathScore} color="text-math-600" />
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      {session.status === 'IN_PROGRESS' && (
                        <Link
                          href={`/test/${session.id}`}
                          className="rounded-full border border-forest-700 bg-forest-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-forest-700 transition-colors"
                        >
                          Resume
                        </Link>
                      )}
                      {session.result && (
                        <Link
                          href={`/test/${session.id}/results`}
                          className="rounded-full border border-cream-300 bg-white px-4 py-1.5 text-xs font-semibold text-forest-700 hover:bg-cream-100 transition-colors"
                        >
                          View Results
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ) : (
          <div className="card p-10 text-center max-w-md mx-auto">
            <div className="text-4xl mb-3">📝</div>
            <h3 className="font-semibold text-forest-900 text-lg">No attempts yet</h3>
            <p className="text-sm text-forest-500 mt-1">
              Start your first practice test above to see your results here.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function Stat({ label, value, sub, color = 'text-forest-900' }: {
  label: string
  value: string
  sub?: string
  color?: string
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-xs text-forest-400">{label}</p>
      <p className={['text-2xl font-black tabular-nums leading-none', color].join(' ')}>{value}</p>
      {sub && <p className="text-xs text-forest-400 mt-0.5">{sub}</p>}
    </div>
  )
}

function ScoreChip({ label, value, big = false, color = 'text-forest-900' }: {
  label: string
  value: number
  big?: boolean
  color?: string
}) {
  return (
    <div className="text-center">
      <p className="text-xs text-forest-400">{label}</p>
      <p className={['font-bold tabular-nums', big ? 'text-xl' : 'text-base', color].join(' ')}>{value}</p>
    </div>
  )
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    COMPLETED: 'bg-emerald-50 text-emerald-700',
    IN_PROGRESS: 'bg-lime-100 text-forest-700',
    ABANDONED: 'bg-red-50 text-red-700',
  }
  return (
    <span className={['mt-0.5 inline-block rounded-full px-2 py-0.5 text-xs font-semibold', map[status] ?? 'bg-cream-100 text-forest-500'].join(' ')}>
      {status.replace('_', ' ')}
    </span>
  )
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path fillRule="evenodd" d="M5.75 2a.75.75 0 01.75.75V4h7V2.75a.75.75 0 011.5 0V4h.25A2.75 2.75 0 0118 6.75v8.5A2.75 2.75 0 0115.25 18H4.75A2.75 2.75 0 012 15.25v-8.5A2.75 2.75 0 014.75 4H5V2.75A.75.75 0 015.75 2zm-1 5.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H4.75z" clipRule="evenodd" />
    </svg>
  )
}
