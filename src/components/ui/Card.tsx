import React from 'react'

interface CardProps {
  children: React.ReactNode
  padding?: 'none' | 'sm' | 'md' | 'lg'
  className?: string
  variant?: 'default' | 'raised'
}

const paddingClasses: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm:   'p-4',
  md:   'p-6',
  lg:   'p-8',
}

export default function Card({ children, padding = 'md', className = '', variant = 'default' }: CardProps) {
  return (
    <div
      className={[
        variant === 'raised' ? 'card-raised' : 'card',
        paddingClasses[padding],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}
