'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Button from '@/components/ui/Button'
import type { ApiResponse } from '@/types'

export default function StartTestButton() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleStart() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      const json = (await res.json()) as ApiResponse<{ sessionId: string }>

      if (!res.ok || 'error' in json) {
        throw new Error('error' in json ? json.error : 'Failed to create session')
      }

      router.push(`/test/${json.data.sessionId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button size="lg" loading={loading} onClick={handleStart}>
        {loading ? 'Starting…' : 'Start Practice Test →'}
      </Button>
      {error && (
        <p className="text-sm text-red-400" role="alert">{error}</p>
      )}
    </div>
  )
}
