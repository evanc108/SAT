'use client'

import Modal from '@/components/ui/Modal'
import Button from '@/components/ui/Button'

interface SubmitSectionModalProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  answeredCount: number
  totalQuestions: number
  flaggedCount: number
  sectionName: string
  submitting: boolean
}

export default function SubmitSectionModal({
  open,
  onClose,
  onConfirm,
  answeredCount,
  totalQuestions,
  flaggedCount,
  sectionName,
  submitting,
}: SubmitSectionModalProps) {
  const unansweredCount = totalQuestions - answeredCount
  const allAnswered = unansweredCount === 0
  const hasFlagged = flaggedCount > 0

  return (
    <Modal open={open} onClose={submitting ? () => {} : onClose} title={`Submit ${sectionName}`} size="sm">
      <div className="flex flex-col gap-4">
        {/* Stats row */}
        <div className="grid grid-cols-3 gap-2">
          <StatBox
            label="Answered"
            value={answeredCount}
            total={totalQuestions}
            variant="success"
          />
          <StatBox
            label="Flagged"
            value={flaggedCount}
            total={totalQuestions}
            variant={hasFlagged ? 'warning' : 'neutral'}
          />
          <StatBox
            label="Skipped"
            value={unansweredCount}
            total={totalQuestions}
            variant={unansweredCount > 0 ? 'error' : 'neutral'}
          />
        </div>

        {/* Status message */}
        {unansweredCount > 0 && (
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
            <WarningIcon className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              You have <strong>{unansweredCount}</strong> unanswered question{unansweredCount > 1 ? 's' : ''}.
              Unanswered questions count as incorrect.
            </p>
          </div>
        )}

        {hasFlagged && allAnswered && (
          <div className="flex items-start gap-3 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3">
            <FlagIcon className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-sm text-blue-700">
              You have <strong>{flaggedCount}</strong> flagged question{flaggedCount > 1 ? 's' : ''}.
              Make sure you&apos;ve reviewed them.
            </p>
          </div>
        )}

        {allAnswered && !hasFlagged && (
          <div className="rounded-xl bg-forest-50 border border-forest-200 px-4 py-3">
            <p className="text-sm text-forest-700 font-medium">
              All {totalQuestions} questions answered — great work!
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2 pt-1">
          <Button
            variant="primary"
            size="md"
            loading={submitting}
            onClick={onConfirm}
            className="w-full"
          >
            {submitting ? 'Submitting…' : `Submit ${sectionName}`}
          </Button>
          <Button
            variant="ghost"
            size="md"
            disabled={submitting}
            onClick={onClose}
            className="w-full"
          >
            Keep Reviewing
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function StatBox({
  label,
  value,
  total,
  variant,
}: {
  label: string
  value: number
  total: number
  variant: 'success' | 'warning' | 'error' | 'neutral'
}) {
  const colorMap = {
    success: 'text-emerald-600',
    warning: 'text-amber-600',
    error: 'text-red-600',
    neutral: 'text-forest-300',
  }
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl bg-cream-50 border border-cream-200 py-3">
      <span className={`text-2xl font-bold tabular-nums ${colorMap[variant]}`}>{value}</span>
      <span className="text-xs text-forest-500 font-medium">{label}</span>
      <span className="text-xs text-forest-300 tabular-nums">of {total}</span>
    </div>
  )
}

function WarningIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path fillRule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
    </svg>
  )
}

function FlagIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path d="M3.5 2.75a.75.75 0 00-1.5 0v14.5a.75.75 0 001.5 0v-4.392l1.657-.348a6.449 6.449 0 014.271.572 7.948 7.948 0 005.965.524l2.078-.64A.75.75 0 0018 12.25v-8.5a.75.75 0 00-.904-.734l-2.38.501a7.25 7.25 0 01-4.186-.363l-.502-.2a8.75 8.75 0 00-5.053-.439L3.5 2.75z" />
    </svg>
  )
}
