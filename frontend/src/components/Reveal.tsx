'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Scroll reveal. The content is server-rendered fully visible; only after
 * hydration, and only if it is still below the fold, is it tucked away and
 * then played in when it scrolls into view. So there is no hidden content
 * without JavaScript, no flash for what is already on screen, and nothing
 * moves when the visitor prefers reduced motion.
 *
 * It drives the element directly (inline style + one Web Animation), so it
 * is safe under React's dev double-mount: cleanup just restores the element.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  as = 'div',
}: {
  children: ReactNode
  className?: string
  /** Seconds, for staggering siblings. */
  delay?: number
  as?: 'div' | 'li'
}) {
  const ref = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return

    let animation: Animation | undefined
    const show = () => {
      el.style.opacity = ''
      el.style.transform = ''
    }
    el.style.opacity = '0'
    el.style.transform = 'translateY(28px)'

    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        io.disconnect()
        animation = el.animate(
          [{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'none' }],
          { duration: 800, delay: delay * 1000, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
        )
        show()
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    io.observe(el)

    return () => {
      io.disconnect()
      animation?.cancel()
      show()
    }
  }, [delay])

  const Tag = as
  return (
    <Tag ref={ref as never} className={className}>
      {children}
    </Tag>
  )
}
