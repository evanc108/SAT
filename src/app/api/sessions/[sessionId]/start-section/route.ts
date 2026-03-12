import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { startSection } from '@/services/session.service'
import { logger } from '@/lib/logger'
import type { ApiResponse } from '@/types'

const startSectionSchema = z.object({
  sectionIndex: z.number().int().nonnegative(),
})

interface RouteParams {
  params: Promise<{ sessionId: string }>
}

export async function POST(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ startedAt: Date | null }>>> {
  try {
    const { userId: clerkId } = await auth()

    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body: unknown = await req.json()
    const parsed = startSectionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(', ') },
        { status: 400 }
      )
    }

    const { sessionId } = await params
    const { sectionIndex } = parsed.data

    const section = await startSection(sessionId, sectionIndex, clerkId)

    return NextResponse.json({ data: { startedAt: section.startedAt } })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    logger.error({ err }, 'POST /api/sessions/[sessionId]/start-section failed')

    if (message === 'Unauthorized.') {
      return NextResponse.json({ error: message }, { status: 401 })
    }
    if (message === 'Session not found.') {
      return NextResponse.json({ error: message }, { status: 404 })
    }
    if (message.includes('not found in session')) {
      return NextResponse.json({ error: message }, { status: 400 })
    }

    return NextResponse.json({ error: 'Failed to start section.' }, { status: 500 })
  }
}
