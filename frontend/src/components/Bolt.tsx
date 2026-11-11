import { useId } from 'react'

/** The Sweep mark: the same gold bolt glyph the desktop app uses. */
export function Bolt({ size = 24, className }: { size?: number | string; className?: string }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="6" y1="1" x2="18" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe04d" />
          <stop offset="1" stopColor="#f7a600" />
        </linearGradient>
      </defs>
      <path
        d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"
        fill={`url(#${id})`}
      />
    </svg>
  )
}
