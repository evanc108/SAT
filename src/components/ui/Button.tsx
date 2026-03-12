import React from 'react'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  children: React.ReactNode
}

const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'btn-lime shadow-sm disabled:opacity-60',
  secondary: 'bg-white text-forest-800 hover:bg-cream-100 border border-cream-300 shadow-sm rounded-full disabled:opacity-50',
  ghost: 'btn-ghost rounded-lg disabled:opacity-50',
  outline: 'btn-forest-outline disabled:opacity-50',
  danger: 'bg-red-600 text-white hover:bg-red-700 rounded-full font-semibold shadow-sm disabled:opacity-60',
}

const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'px-3.5 py-1.5 text-sm',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-base',
}

// Variants that don't already set border-radius in their class string need it here
const variantRounding: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'rounded-full',
  secondary: '',
  ghost: '',
  outline: '',
  danger: '',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  className = '',
  ...rest
}: ButtonProps) {
  const isDisabled = disabled ?? loading

  return (
    <button
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center gap-2 font-semibold cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed transition-colors duration-100',
        variantClasses[variant],
        sizeClasses[size],
        variantRounding[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  )
}
