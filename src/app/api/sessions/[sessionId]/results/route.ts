import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getResult } from '@/services/results.service'
import { logger } from '@/lib/logger'
import type { Result } from '@/generated/prisma/client'
import type { ApiResponse } from '@/types'

interface RouteParams {
  params: Promise<{ sessionId: string }>
}

export async function GET(
  _req: Request,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<Result | null>>> {
  try {
    const { userId: clerkId } = await auth()

    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { sessionId } = await params
    const result = await getResult(sessionId, clerkId)

    // result is null when the worker hasn't finished yet — this is expected
    return NextResponse.json({ data: result })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    logger.error({ err }, 'GET /api/sessions/[sessionId]/results failed')

    if (message === 'Unauthorized.') {
      return NextResponse.json({ error: message }, { status: 401 })
    }
    if (message === 'Session not found.') {
      return NextResponse.json({ error: message }, { status: 404 })
    }

    return NextResponse.json({ error: 'Failed to fetch results.' }, { status: 500 })
  }
}
