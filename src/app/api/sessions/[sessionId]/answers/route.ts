import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { upsertAnswer } from '@/services/answer.service'
import { logger } from '@/lib/logger'
import type { ApiResponse } from '@/types'

const answerSchema = z.object({
  questionId: z.string().min(1),
  selectedAnswer: z.string().nullable(),
  flaggedForReview: z.boolean(),
  timeSpentMs: z.number().int().nonnegative(),
})

interface RouteParams {
  params: Promise<{ sessionId: string }>
}

export async function POST(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ ok: true }>>> {
  try {
    const { userId: clerkId } = await auth()

    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body: unknown = await req.json()
    const parsed = answerSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(', ') },
        { status: 400 }
      )
    }

    const { sessionId } = await params
    const { questionId, selectedAnswer, flaggedForReview, timeSpentMs } = parsed.data

    await upsertAnswer({
      sessionId,
      questionId,
      selectedAnswer,
      flaggedForReview,
      timeSpentMs,
      clerkId,
    })

    return NextResponse.json({ data: { ok: true } })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    logger.error({ err }, 'POST /api/sessions/[sessionId]/answers failed')

    if (message === 'Unauthorized.') {
      return NextResponse.json({ error: message }, { status: 401 })
    }
    if (message === 'Session not found.' || message === 'Question does not belong to the active section.') {
      return NextResponse.json({ error: message }, { status: 400 })
    }
    if (message === 'No active section. Cannot submit answer.') {
      return NextResponse.json({ error: message }, { status: 409 })
    }

    return NextResponse.json({ error: 'Failed to save answer.' }, { status: 500 })
  }
}
