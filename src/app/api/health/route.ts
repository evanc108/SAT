import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { logger } from '@/lib/logger'

interface HealthOk {
  status: 'ok'
}

interface HealthDegraded {
  status: 'degraded'
  error: string
}

export async function GET(): Promise<NextResponse<HealthOk | HealthDegraded>> {
  try {
    await db.$queryRaw`SELECT 1`
    return NextResponse.json({ status: 'ok' }, { status: 200 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown database error'
    logger.error({ err }, 'Health check failed')
    return NextResponse.json({ status: 'degraded', error: message }, { status: 503 })
  }
}
