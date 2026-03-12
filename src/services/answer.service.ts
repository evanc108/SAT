import { db } from '@/lib/db'
import { logger } from '@/lib/logger'
import { Prisma } from '@/generated/prisma/client'
import type { QuestionResponse } from '@/generated/prisma/client'

export interface UpsertAnswerParams {
  sessionId: string
  questionId: string
  selectedAnswer: string | null
  flaggedForReview: boolean
  timeSpentMs: number
  clerkId: string
}

/**
 * Save a student's answer for a question within an active session.
 *
 * Idempotent — calling this multiple times with the same data is safe.
 * isCorrect is intentionally NOT set here; computed after section submission.
 *
 * Optimized to 2 DB queries:
 *   1. findFirst session + verify ownership via user relation
 *   2. update QuestionResponse directly (skip redundant existence check)
 */
export async function upsertAnswer(params: UpsertAnswerParams): Promise<QuestionResponse> {
  const { sessionId, questionId, selectedAnswer, flaggedForReview, timeSpentMs, clerkId } = params

  // Single query: verify session ownership + find active section
  const session = await db.testSession.findFirst({
    where: {
      id: sessionId,
      user: { clerkId },
    },
    select: {
      sections: {
        where: { status: 'IN_PROGRESS' },
        select: { id: true },
      },
    },
  })

  if (!session) {
    logger.warn({ sessionId, clerkId }, 'Session not found or unauthorized when saving answer')
    throw new Error('Session not found.')
  }

  const activeSection = session.sections[0]
  if (!activeSection) {
    logger.warn({ sessionId }, 'No active section when saving answer')
    throw new Error('No active section. Cannot submit answer.')
  }

  try {
    const response = await db.questionResponse.update({
      where: {
        sectionId_questionId: {
          sectionId: activeSection.id,
          questionId,
        },
      },
      data: {
        selectedAnswer,
        flaggedForReview,
        timeSpentMs,
        answeredAt: new Date(),
      },
    })

    logger.info({ sessionId, sectionId: activeSection.id, questionId }, 'Answer saved')
    return response
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw new Error('Question does not belong to the active section.')
    }
    throw err
  }
}
