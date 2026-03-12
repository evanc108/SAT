import { db } from '@/lib/db'
import { logger } from '@/lib/logger'
import type { QuestionResponse, Section } from '@/generated/prisma/client'

export interface UpsertAnswerParams {
  sessionId: string
  questionId: string
  selectedAnswer: string | null
  flaggedForReview: boolean
  timeSpentMs: number
  clerkId: string
}

/**
 * Upsert a student's answer for a question within an active session.
 *
 * Idempotent — calling this multiple times with the same data is safe.
 * isCorrect is intentionally NOT set here; the results worker computes it
 * after section submission.
 */
export async function upsertAnswer(params: UpsertAnswerParams): Promise<QuestionResponse> {
  const { sessionId, questionId, selectedAnswer, flaggedForReview, timeSpentMs, clerkId } = params

  logger.info({ sessionId, questionId, clerkId }, 'Upserting answer')

  // Resolve the user
  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user) {
    logger.warn({ clerkId }, 'User not found when upserting answer')
    throw new Error('Unauthorized.')
  }

  // Find the session and verify ownership
  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: {
      sections: {
        where: { status: 'IN_PROGRESS' },
      },
    },
  })

  if (!session) {
    logger.warn({ sessionId }, 'Session not found when upserting answer')
    throw new Error('Session not found.')
  }

  if (session.userId !== user.id) {
    logger.warn({ sessionId, clerkId }, 'Unauthorized answer upsert attempt')
    throw new Error('Unauthorized.')
  }

  // Only accept answers for the currently active (IN_PROGRESS) section
  const activeSection = session.sections.find((s: Section) => s.status === 'IN_PROGRESS')
  if (!activeSection) {
    logger.warn({ sessionId }, 'No active section found when upserting answer')
    throw new Error('No active section. Cannot submit answer.')
  }

  // Verify the question exists in this section
  const existingResponse = await db.questionResponse.findUnique({
    where: {
      sectionId_questionId: {
        sectionId: activeSection.id,
        questionId,
      },
    },
  })

  if (!existingResponse) {
    logger.warn(
      { sessionId, sectionId: activeSection.id, questionId },
      'Question not found in active section'
    )
    throw new Error('Question does not belong to the active section.')
  }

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

  logger.info(
    { sessionId, sectionId: activeSection.id, questionId, responseId: response.id },
    'Answer upserted'
  )

  return response
}
