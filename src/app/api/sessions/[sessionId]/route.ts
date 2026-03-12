import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSession } from '@/services/session.service'
import { logger } from '@/lib/logger'
import type { ApiResponse, SessionWithSections } from '@/types'

interface RouteParams {
  params: Promise<{ sessionId: string }>
}

export async function GET(
  _req: Request,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<SessionWithSections>>> {
  try {
    const { userId: clerkId } = await auth()

    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { sessionId } = await params
    const session = await getSession(sessionId, clerkId)

    return NextResponse.json({ data: session })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    logger.error({ err }, 'GET /api/sessions/[sessionId] failed')

    if (message === 'Unauthorized.') {
      return NextResponse.json({ error: message }, { status: 401 })
    }
    if (message === 'Session not found.') {
      return NextResponse.json({ error: message }, { status: 404 })
    }

    return NextResponse.json({ error: 'Failed to load session.' }, { status: 500 })
  }
}
