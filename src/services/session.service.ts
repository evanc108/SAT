import { db } from '@/lib/db'
import { logger } from '@/lib/logger'
import { sectionTimeoutQueue } from '@/lib/queue'
import type { TestSession, Section, Question, Prisma } from '@/generated/prisma/client'
import type { SessionWithSections } from '@/types'

// R&W time limit: 32 minutes per official SAT module; Math: 35 minutes
const RW_TIME_LIMIT_SECONDS = 32 * 60
const MATH_TIME_LIMIT_SECONDS = 35 * 60

const RW_QUESTION_COUNT = 27
const MATH_QUESTION_COUNT = 22

export type SessionMode = 'FULL' | 'READING_WRITING' | 'MATH'

/**
 * Fisher-Yates in-place shuffle. Returns the same array, shuffled.
 */
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * Create a new test session for a user.
 * mode='FULL' creates both sections (default); 'READING_WRITING' or 'MATH' creates a single section.
 */
export async function createSession(clerkId: string, mode: SessionMode = 'FULL'): Promise<TestSession> {
  logger.info({ clerkId, mode }, 'Creating session')

  // Ensure the user record exists (upsert so first-time sign-in is handled)
  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user) {
    logger.error({ clerkId }, 'User not found when creating session')
    throw new Error('User not found. Complete sign-up before starting a session.')
  }

  const includeRw = mode === 'FULL' || mode === 'READING_WRITING'
  const includeMath = mode === 'FULL' || mode === 'MATH'

  // Fetch only the question pools we need
  const [allRwQuestions, allMathQuestions] = await Promise.all([
    includeRw ? db.question.findMany({ where: { rwSkill: { not: null } } }) : Promise.resolve([]),
    includeMath ? db.question.findMany({ where: { mathSkill: { not: null } } }) : Promise.resolve([]),
  ])

  if (includeRw && allRwQuestions.length < RW_QUESTION_COUNT) {
    logger.error(
      { available: allRwQuestions.length, required: RW_QUESTION_COUNT },
      'Not enough R&W questions in database'
    )
    throw new Error(
      `Not enough R&W questions. Need ${RW_QUESTION_COUNT}, found ${allRwQuestions.length}.`
    )
  }

  if (includeMath && allMathQuestions.length < MATH_QUESTION_COUNT) {
    logger.error(
      { available: allMathQuestions.length, required: MATH_QUESTION_COUNT },
      'Not enough Math questions in database'
    )
    throw new Error(
      `Not enough Math questions. Need ${MATH_QUESTION_COUNT}, found ${allMathQuestions.length}.`
    )
  }

  const rwQuestions = includeRw ? shuffle(allRwQuestions).slice(0, RW_QUESTION_COUNT) : []
  const mathQuestions = includeMath ? shuffle(allMathQuestions).slice(0, MATH_QUESTION_COUNT) : []

  // Build sections array dynamically based on mode
  type SectionCreateInput = Prisma.SectionCreateWithoutSessionInput
  const sectionsToCreate: SectionCreateInput[] = []
  let sectionIndex = 0

  if (includeRw) {
    sectionsToCreate.push({
      type: 'READING_WRITING',
      index: sectionIndex++,
      status: 'NOT_STARTED',
      timeLimitSeconds: RW_TIME_LIMIT_SECONDS,
      responses: {
        create: rwQuestions.map((q: Question, position: number) => ({
          questionId: q.id,
          position,
          flaggedForReview: false,
        })),
      },
    })
  }

  if (includeMath) {
    sectionsToCreate.push({
      type: 'MATH',
      index: sectionIndex++,
      status: 'NOT_STARTED',
      timeLimitSeconds: MATH_TIME_LIMIT_SECONDS,
      responses: {
        create: mathQuestions.map((q: Question, position: number) => ({
          questionId: q.id,
          position,
          flaggedForReview: false,
        })),
      },
    })
  }

  // Build the session + sections + responses in one transaction
  const session = await db.$transaction(async (tx: Prisma.TransactionClient) => {
    const newSession = await tx.testSession.create({
      data: {
        userId: user.id,
        status: 'IN_PROGRESS',
        currentSectionIndex: 0,
        sections: { create: sectionsToCreate },
      },
    })

    return newSession
  })

  logger.info({ sessionId: session.id, clerkId }, 'Session created')
  return session
}

/**
 * Load a session by ID, validating it belongs to the requesting user.
 * Returns the session with all sections and their responses (questions omit correctAnswer/explanation).
 */
export async function getSession(
  sessionId: string,
  clerkId: string
): Promise<SessionWithSections> {
  logger.info({ sessionId, clerkId }, 'Fetching session')

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: {
      result: true,
      sections: {
        orderBy: { index: 'asc' },
        include: {
          responses: {
            orderBy: { position: 'asc' },
            include: {
              question: {
                omit: {
                  correctAnswer: true,
                  explanation: true,
                },
              },
            },
          },
        },
      },
    },
  })

  if (!session) {
    logger.warn({ sessionId, clerkId }, 'Session not found')
    throw new Error('Session not found.')
  }

  // Validate ownership
  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user || session.userId !== user.id) {
    logger.warn({ sessionId, clerkId }, 'Unauthorized session access')
    throw new Error('Unauthorized.')
  }

  // The Prisma `omit` option removes correctAnswer and explanation at the query level,
  // so the returned type matches SessionWithSections (which includes full Question).
  // We cast here because the type system doesn't track field-level omissions through
  // nested includes, but the data is correct at runtime.
  return session as unknown as SessionWithSections
}

/**
 * Mark a section as started (status = IN_PROGRESS, startedAt = now).
 * Called when the student clicks "Begin Section".
 */
export async function startSection(
  sessionId: string,
  sectionIndex: number,
  clerkId: string
): Promise<Section> {
  logger.info({ sessionId, sectionIndex, clerkId }, 'Starting section')

  const user = await db.user.findUnique({ where: { clerkId } })
  if (!user) {
    logger.warn({ clerkId }, 'User not found when starting section')
    throw new Error('Unauthorized.')
  }

  const session = await db.testSession.findUnique({
    where: { id: sessionId },
    include: { sections: true },
  })

  if (!session) {
    logger.warn({ sessionId }, 'Session not found when starting section')
    throw new Error('Session not found.')
  }

  if (session.userId !== user.id) {
    logger.warn({ sessionId, clerkId }, 'Unauthorized section start attempt')
    throw new Error('Unauthorized.')
  }

  const section = session.sections.find((s: Section) => s.index === sectionIndex)
  if (!section) {
    logger.warn({ sessionId, sectionIndex }, 'Section not found')
    throw new Error(`Section ${sectionIndex} not found in session.`)
  }

  if (section.status !== 'NOT_STARTED') {
    logger.warn(
      { sessionId, sectionIndex, status: section.status },
      'Section already started or completed'
    )
    // Idempotent — return the section as-is if already started
    return section
  }

  const updated = await db.section.update({
    where: { id: section.id },
    data: {
      status: 'IN_PROGRESS',
      startedAt: new Date(),
    },
  })

  logger.info({ sessionId, sectionIndex, sectionId: updated.id }, 'Section started')

  // Enqueue a delayed job that auto-submits the section if still IN_PROGRESS at deadline
  if (sectionTimeoutQueue) {
    await sectionTimeoutQueue.add(
      'timeout',
      { sessionId, sectionIndex },
      { delay: section.timeLimitSeconds * 1000 }
    )
    logger.info({ sessionId, sectionIndex, delayMs: section.timeLimitSeconds * 1000 }, 'Section timeout job enqueued')
  }

  return updated
}
