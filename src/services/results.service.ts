import { db } from '@/lib/db'
import { logger } from '@/lib/logger'
import type { Result, Section, QuestionResponse } from '@/generated/prisma/client'
import type { ResultSkillBreakdown, TimeAnalysis } from '@/types'

/**
 * Clamp a number to an inclusive [min, max] range.
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Compute and store the Result for a completed session.
 * Called synchronously from submit.service after the last section is finalized.
 *
 * Steps:
 * 1. Load all sections, responses, and questions (including correctAnswer)
 * 2. Mark each QuestionResponse with isCorrect via a single batch SQL UPDATE
 * 3. Tally section scores
 * 4. Approximate SAT scaled scores
 * 5. Build skill breakdown and time analysis
 * 6. Upsert the Result row
 */
export async function computeResults(sessionId: string): Promise<Result> {
  logger.info({ sessionId }, 'Computing results')

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: {
      sections: {
        orderBy: { index: 'asc' },
        include: {
          responses: {
            include: {
              question: true,
            },
          },
        },
      },
    },
  })

  if (!session) {
    logger.error({ sessionId }, 'Session not found when computing results')
    throw new Error(`Session ${sessionId} not found.`)
  }

  // --- Evaluate correctness in-memory ---
  const correctIds: string[] = []
  const incorrectIds: string[] = []

  for (const section of session.sections) {
    for (const response of section.responses) {
      const isCorrect =
        response.selectedAnswer != null
          ? response.selectedAnswer === response.question.correctAnswer
          : false

      if (isCorrect) {
        correctIds.push(response.id)
      } else {
        incorrectIds.push(response.id)
      }
      // Mutate in-memory so we can use the value below without another DB round-trip
      ;(response as { isCorrect: boolean | null }).isCorrect = isCorrect
    }
  }

  // 2 queries instead of N — run in parallel, no transaction needed (independent updates)
  await Promise.all([
    correctIds.length > 0
      ? db.questionResponse.updateMany({ where: { id: { in: correctIds } }, data: { isCorrect: true } })
      : Promise.resolve(),
    incorrectIds.length > 0
      ? db.questionResponse.updateMany({ where: { id: { in: incorrectIds } }, data: { isCorrect: false } })
      : Promise.resolve(),
  ])

  // --- Tally section-level counts ---
  const rwSection = session.sections.find((s: Section) => s.type === 'READING_WRITING')
  const mathSection = session.sections.find((s: Section) => s.type === 'MATH')

  const rwResponses = rwSection?.responses ?? []
  const mathResponses = mathSection?.responses ?? []

  const rwTotal = rwResponses.length
  const mathTotal = mathResponses.length
  const rwCorrect = rwResponses.filter((r: QuestionResponse) => r.isCorrect === true).length
  const mathCorrect = mathResponses.filter((r: QuestionResponse) => r.isCorrect === true).length

  // --- Scaled score approximation (200–800 per section) ---
  const rwScore = rwTotal > 0
    ? clamp(Math.round(200 + (rwCorrect / rwTotal) * 600), 200, 800)
    : 200

  const mathScore = mathTotal > 0
    ? clamp(Math.round(200 + (mathCorrect / mathTotal) * 600), 200, 800)
    : 200

  const totalScore = rwScore + mathScore

  // --- Skill breakdown ---
  const skillBreakdown: ResultSkillBreakdown = {}

  const allResponses = [...rwResponses, ...mathResponses]

  for (const response of allResponses) {
    const { question } = response
    const skillKey = question.rwSkill ?? question.mathSkill ?? question.domain

    if (!skillBreakdown[skillKey]) {
      skillBreakdown[skillKey] = { correct: 0, total: 0, avgTimeMs: 0 }
    }

    skillBreakdown[skillKey].total += 1
    if (response.isCorrect === true) {
      skillBreakdown[skillKey].correct += 1
    }
  }

  // Compute avgTimeMs per skill using only answered questions
  const skillTimeSums: Record<string, { sum: number; count: number }> = {}

  for (const response of allResponses) {
    if (response.timeSpentMs == null) continue
    const { question } = response
    const skillKey = question.rwSkill ?? question.mathSkill ?? question.domain

    if (!skillTimeSums[skillKey]) {
      skillTimeSums[skillKey] = { sum: 0, count: 0 }
    }
    skillTimeSums[skillKey].sum += response.timeSpentMs
    skillTimeSums[skillKey].count += 1
  }

  for (const [skill, { sum, count }] of Object.entries(skillTimeSums)) {
    if (count > 0 && skillBreakdown[skill]) {
      skillBreakdown[skill].avgTimeMs = Math.round(sum / count)
    }
  }

  // --- Time analysis ---
  const answeredResponses = allResponses.filter((r) => r.timeSpentMs != null)
  const totalTimeMs = answeredResponses.reduce((acc, r) => acc + (r.timeSpentMs ?? 0), 0)
  const avgTimePerQuestion =
    answeredResponses.length > 0 ? Math.round(totalTimeMs / answeredResponses.length) : 0

  let fastestQuestion: { questionId: string; timeMs: number } | null = null
  let slowestQuestion: { questionId: string; timeMs: number } | null = null

  for (const response of answeredResponses) {
    const timeMs = response.timeSpentMs!

    if (fastestQuestion === null || timeMs < fastestQuestion.timeMs) {
      fastestQuestion = { questionId: response.questionId, timeMs }
    }
    if (slowestQuestion === null || timeMs > slowestQuestion.timeMs) {
      slowestQuestion = { questionId: response.questionId, timeMs }
    }
  }

  const unansweredCount = allResponses.filter(
    (r) => r.selectedAnswer === null || r.selectedAnswer === undefined
  ).length

  const timeAnalysis: TimeAnalysis = {
    avgTimePerQuestion,
    fastestQuestion,
    slowestQuestion,
    unansweredCount,
  }

  // --- Upsert Result row ---
  const result = await db.result.upsert({
    where: { sessionId },
    create: {
      sessionId,
      totalScore,
      rwScore,
      mathScore,
      rwCorrect,
      rwTotal,
      mathCorrect,
      mathTotal,
      skillBreakdown: skillBreakdown as object,
      timeAnalysis: timeAnalysis as object,
      computedAt: new Date(),
    },
    update: {
      totalScore,
      rwScore,
      mathScore,
      rwCorrect,
      rwTotal,
      mathCorrect,
      mathTotal,
      skillBreakdown: skillBreakdown as object,
      timeAnalysis: timeAnalysis as object,
      computedAt: new Date(),
    },
  })

  logger.info(
    { sessionId, totalScore, rwScore, mathScore },
    'Results computed and stored'
  )

  return result
}

/**
 * Fetch the computed Result for a session.
 * Returns null if scoring has not yet completed.
 */
export async function getResult(sessionId: string, clerkId: string): Promise<Result | null> {
  logger.info({ sessionId, clerkId }, 'Fetching result')

  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user) {
    logger.warn({ clerkId }, 'User not found when fetching result')
    throw new Error('Unauthorized.')
  }

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    select: { userId: true },
  })

  if (!session) {
    logger.warn({ sessionId }, 'Session not found when fetching result')
    throw new Error('Session not found.')
  }

  if (session.userId !== user.id) {
    logger.warn({ sessionId, clerkId }, 'Unauthorized result access')
    throw new Error('Unauthorized.')
  }

  const result = await db.result.findUnique({ where: { sessionId } })

  logger.info({ sessionId, found: result !== null }, 'Result fetch complete')
  return result
}
