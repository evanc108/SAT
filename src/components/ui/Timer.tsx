'use client'

import { useEffect, useRef, useState } from 'react'

interface TimerProps {
  startedAt: string // ISO timestamp
  timeLimitSeconds: number
  onExpire: () => void
}

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds)
  const minutes = Math.floor(s / 60)
  const seconds = s % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export default function Timer({ startedAt, timeLimitSeconds, onExpire }: TimerProps) {
  const [remaining, setRemaining] = useState<number>(() => {
    const endMs = new Date(startedAt).getTime() + timeLimitSeconds * 1000
    return Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
  })

  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire
  const firedRef = useRef(false)

  useEffect(() => {
    firedRef.current = false
    const tick = () => {
      const endMs = new Date(startedAt).getTime() + timeLimitSeconds * 1000
      const secs = Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
      setRemaining(secs)
      if (secs === 0 && !firedRef.current) {
        firedRef.current = true
        onExpireRef.current()
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startedAt, timeLimitSeconds])

  const isWarning = remaining <= 300
  const isCritical = remaining <= 60

  return (
    <div
      className={[
        'flex items-center gap-1.5 rounded-full px-3 py-1.5 tabular-nums font-mono text-sm font-semibold transition-colors duration-300',
        isCritical
          ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/40'
          : isWarning
            ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/30'
            : 'bg-white/10 text-white/90',
      ].join(' ')}
      aria-label={`Time remaining: ${formatTime(remaining)}`}
      aria-live="off"
    >
      <ClockIcon className="h-3.5 w-3.5 shrink-0" />
      {formatTime(remaining)}
    </div>
  )
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.75-13a.75.75 0 00-1.5 0v5c0 .414.336.75.75.75h4a.75.75 0 000-1.5h-3.25V5z" clipRule="evenodd" />
    </svg>
  )
}
