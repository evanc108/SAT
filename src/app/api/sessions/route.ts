import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import { db } from '@/lib/db'
import { createSession, SessionMode } from '@/services/session.service'
import { logger } from '@/lib/logger'
import type { ApiResponse } from '@/types'

export async function POST(req: Request): Promise<NextResponse<ApiResponse<{ sessionId: string }>>> {
  try {
    const { userId: clerkId } = await auth()

    if (!clerkId) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({})) as { mode?: SessionMode }
    const VALID_MODES: SessionMode[] = ['FULL', 'READING_WRITING', 'MATH']
    const mode: SessionMode = VALID_MODES.includes(body?.mode as SessionMode)
      ? (body.mode as SessionMode)
      : 'FULL'

    // Sync Clerk user into our DB on first access — idempotent upsert
    const clerkUser = await currentUser()
    const email = clerkUser?.emailAddresses[0]?.emailAddress ?? ''
    const name = [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(' ') || null

    await db.user.upsert({
      where: { clerkId },
      update: { email, name },
      create: { clerkId, email, name },
    })

    const session = await createSession(clerkId, mode)

    logger.info({ clerkId, sessionId: session.id }, 'Session created via API')

    return NextResponse.json({ data: { sessionId: session.id } }, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected error'
    logger.error({ err }, 'POST /api/sessions failed')

    if (message === 'Unauthorized.' || message.startsWith('User not found')) {
      return NextResponse.json({ error: message }, { status: 401 })
    }

    return NextResponse.json({ error: 'Failed to create session.' }, { status: 500 })
  }
}
