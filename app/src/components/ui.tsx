import { useEffect } from 'react'
import { motion, useSpring, useTransform, type HTMLMotionProps } from 'motion/react'
import { splitBytes } from '../lib/format'
import { sfx } from '../lib/sound'

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

export const SPRING = { type: 'spring', stiffness: 420, damping: 32 } as const
export const EASE = [0.16, 1, 0.3, 1] as const

/** Byte count that springs toward its target. Renders "18.3" + a smaller unit. */
export function AnimatedBytes({ value, className, unitClassName }: { value: number; className?: string; unitClassName?: string }) {
  const spring = useSpring(value, { stiffness: 70, damping: 22, mass: 0.9 })
  useEffect(() => { spring.set(value) }, [spring, value])
  const num = useTransform(spring, (v) => splitBytes(v).value)
  const unit = useTransform(spring, (v) => splitBytes(v).unit)
  return (
    <span className={cn('tabular-nums', className)}>
      <motion.span>{num}</motion.span>
      <motion.span className={cn('ml-[0.22em]', unitClassName)}>{unit}</motion.span>
    </span>
  )
}

/** Filled lightning bolt, the app's mark. */
export function Bolt({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bolt-fill" x1="6" y1="1" x2="18" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe04d" />
          <stop offset="1" stopColor="#f7a600" />
        </linearGradient>
      </defs>
      <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" fill="url(#bolt-fill)" />
    </svg>
  )
}

type ButtonProps = HTMLMotionProps<'button'> & { variant?: 'primary' | 'ghost' | 'danger'; size?: 'md' | 'lg' }

export function Button({ variant = 'ghost', size = 'md', className, children, disabled, onPointerDown, ...rest }: ButtonProps) {
  return (
    <motion.button
      whileHover={disabled ? undefined : { y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.97, y: 0 }}
      transition={SPRING}
      disabled={disabled}
      onPointerDown={(e) => { sfx.tap(); onPointerDown?.(e) }}
      className={cn(
        'relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-full font-semibold whitespace-nowrap transition-[background,box-shadow,opacity] duration-200',
        size === 'lg' ? 'h-[58px] px-9 text-[17px]' : 'h-10 px-5 text-sm',
        variant === 'primary' && 'sheen bg-gradient-to-b from-bolt-light via-bolt to-bolt-deep text-on-bolt shadow-bolt',
        variant === 'ghost' && 'glass-soft text-ink hover:brightness-105',
        variant === 'danger' && 'border border-danger/25 bg-danger/10 text-danger hover:bg-danger/15',
        disabled && 'opacity-50 saturate-50',
        className,
      )}
      {...rest}
    >
      {children}
    </motion.button>
  )
}

export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => { e.stopPropagation(); sfx.tap(); onChange() }}
      className={cn(
        'relative flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200',
        checked ? 'justify-end bg-gradient-to-b from-bolt to-bolt-deep' : 'justify-start bg-ink/15',
        disabled && 'opacity-50',
      )}
    >
      <motion.span layout transition={SPRING} className="size-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]" />
    </button>
  )
}

/** Frosted glass surface. */
export function Glass({ className, children, ...rest }: HTMLMotionProps<'div'>) {
  return (
    <motion.div className={cn('glass relative rounded-3xl', className)} {...rest}>
      {children}
    </motion.div>
  )
}
