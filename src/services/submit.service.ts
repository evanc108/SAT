import { db } from '@/lib/db'
import { logger } from '@/lib/logger'
import { resultsQueue } from '@/lib/queue'
import { computeResults } from '@/services/results.service'
import type { Section, Prisma } from '@/generated/prisma/client'

export interface SubmitSectionParams {
  sessionId: string
  sectionIndex: number
  timedOut: boolean
  clerkId: string
}

export interface SubmitSectionResult {
  sessionComplete: boolean
}

/**
 * Finalize a section and, if it was the last one, complete the session
 * and kick off async result computation.
 *
 * 1. Validate ownership
 * 2. Mark section COMPLETED or TIMED_OUT
 * 3a. If last section → mark session COMPLETED + enqueue results job
 * 3b. If not last section → advance currentSectionIndex
 */
export async function submitSection(
  params: SubmitSectionParams
): Promise<SubmitSectionResult> {
  const { sessionId, sectionIndex, timedOut, clerkId } = params

  logger.info({ sessionId, sectionIndex, timedOut, clerkId }, 'Submitting section')

  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user) {
    logger.warn({ clerkId }, 'User not found when submitting section')
    throw new Error('Unauthorized.')
  }

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: { sections: { orderBy: { index: 'asc' } } },
  })

  if (!session) {
    logger.warn({ sessionId }, 'Session not found when submitting section')
    throw new Error('Session not found.')
  }

  if (session.userId !== user.id) {
    logger.warn({ sessionId, clerkId }, 'Unauthorized section submit attempt')
    throw new Error('Unauthorized.')
  }

  const section = session.sections.find((s: Section) => s.index === sectionIndex)
  if (!section) {
    logger.warn({ sessionId, sectionIndex }, 'Section not found when submitting')
    throw new Error(`Section ${sectionIndex} not found in session.`)
  }

  // Guard against double-submission
  if (section.status === 'COMPLETED' || section.status === 'TIMED_OUT') {
    logger.warn(
      { sessionId, sectionIndex, status: section.status },
      'Section already finalized — ignoring duplicate submit'
    )
    const isLast = sectionIndex === session.sections.length - 1
    return { sessionComplete: isLast && session.status === 'COMPLETED' }
  }

  const newSectionStatus = timedOut ? 'TIMED_OUT' : 'COMPLETED'
  const isLastSection = sectionIndex === session.sections.length - 1

  await db.$transaction(async (tx: Prisma.TransactionClient) => {
    // Finalize the section
    await tx.section.update({
      where: { id: section.id },
      data: {
        status: newSectionStatus,
        submittedAt: new Date(),
      },
    })

    if (isLastSection) {
      // Complete the whole session
      await tx.testSession.update({
        where: { id: sessionId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      })
    } else {
      // Advance to the next section
      await tx.testSession.update({
        where: { id: sessionId },
        data: {
          currentSectionIndex: sectionIndex + 1,
        },
      })
    }
  })

  logger.info(
    { sessionId, sectionIndex, newSectionStatus, isLastSection },
    'Section finalized'
  )

  if (isLastSection) {
    if (resultsQueue) {
      await resultsQueue.add('compute', { sessionId })
      logger.info({ sessionId }, 'Results job enqueued')
    } else {
      // Redis not configured — compute synchronously (dev-only fallback)
      logger.warn(
        { sessionId },
        'Redis unavailable — computing results synchronously (dev-only behavior)'
      )
      await computeResults(sessionId)
    }
  }

  return { sessionComplete: isLastSection }
}

/**
 * Worker-internal variant — skips auth, called by the section-timeout job.
 * Safe because the worker is a trusted server-side process.
 */
export async function submitSectionInternal(params: {
  sessionId: string
  sectionIndex: number
  timedOut: boolean
}): Promise<SubmitSectionResult> {
  const { sessionId, sectionIndex, timedOut } = params

  logger.info({ sessionId, sectionIndex, timedOut }, 'Worker submitting section')

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: { sections: { orderBy: { index: 'asc' } } },
  })

  if (!session) {
    logger.warn({ sessionId }, 'Session not found in worker submit')
    throw new Error('Session not found.')
  }

  const section = session.sections.find((s: Section) => s.index === sectionIndex)
  if (!section) {
    logger.warn({ sessionId, sectionIndex }, 'Section not found in worker submit')
    throw new Error(`Section ${sectionIndex} not found in session.`)
  }

  // No-op if already finalized (student submitted manually before deadline)
  if (section.status === 'COMPLETED' || section.status === 'TIMED_OUT') {
    logger.info({ sessionId, sectionIndex, status: section.status }, 'Section already finalized — timeout job no-op')
    const isLast = sectionIndex === session.sections.length - 1
    return { sessionComplete: isLast && session.status === 'COMPLETED' }
  }

  const newSectionStatus = timedOut ? 'TIMED_OUT' : 'COMPLETED'
  const isLastSection = sectionIndex === session.sections.length - 1

  await db.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.section.update({
      where: { id: section.id },
      data: { status: newSectionStatus, submittedAt: new Date() },
    })

    if (isLastSection) {
      await tx.testSession.update({
        where: { id: sessionId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      })
    } else {
      await tx.testSession.update({
        where: { id: sessionId },
        data: { currentSectionIndex: sectionIndex + 1 },
      })
    }
  })

  logger.info({ sessionId, sectionIndex, newSectionStatus, isLastSection }, 'Section finalized by worker')

  if (isLastSection) {
    if (resultsQueue) {
      await resultsQueue.add('compute', { sessionId })
      logger.info({ sessionId }, 'Results job enqueued by worker')
    } else {
      logger.warn({ sessionId }, 'Redis unavailable — computing results synchronously (dev-only behavior)')
      await computeResults(sessionId)
    }
  }

  return { sessionComplete: isLastSection }
}
