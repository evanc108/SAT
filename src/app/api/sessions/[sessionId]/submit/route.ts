import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { submitSection } from '@/services/submit.service'
import { logger } from '@/lib/logger'
import type { ApiResponse } from '@/types'

const submitSchema = z.object({
  sectionIndex: z.number().int().nonnegative(),
  timedOut: z.boolean(),
})

interface RouteParams {
  params: Promise<{ sessionId: string }>
}

export async function POST(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ sessionComplete: boolean }>>> {
  try {
    const { userId: clerkId } = await auth()

    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body: unknown = await req.json()
    const parsed = submitSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(', ') },
        { status: 400 }
      )
    }

    const { sessionId } = await params
    const { sectionIndex, timedOut } = parsed.data

    const result = await submitSection({ sessionId, sectionIndex, timedOut, clerkId })

    return NextResponse.json({ data: { sessionComplete: result.sessionComplete } })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    logger.error({ err }, 'POST /api/sessions/[sessionId]/submit failed')

    if (message === 'Unauthorized.') {
      return NextResponse.json({ error: message }, { status: 401 })
    }
    if (message === 'Session not found.') {
      return NextResponse.json({ error: message }, { status: 404 })
    }
    if (message.includes('not found in session')) {
      return NextResponse.json({ error: message }, { status: 400 })
    }

    return NextResponse.json({ error: 'Failed to submit section.' }, { status: 500 })
  }
}
