import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { animate, stagger } from 'motion/react'
import { sfx } from '../lib/sound'

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Shared curves: a long, soft landing, and a quicker one. */
export const OUT_EXPO = [0.16, 1, 0.3, 1] as const
export const OUT_QUAD = [0.25, 1, 0.5, 1] as const
/** A springy overshoot that settles in about `duration` seconds. */
export const bounce = (duration: number, amount = 0.55) => ({ type: 'spring', duration, bounce: amount }) as const

export type Word = readonly [string, boolean?] | 'br'

/**
 * Headline whose words rise out of a mask, one after another, every time
 * `id` changes. Words are [text, gold?] tuples; 'br' starts a new line.
 */
export function Headline({ id, words }: { id: string; words: Word[] }) {
  const ref = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || reduceMotion()) return
    const rise = animate(
      el.querySelectorAll('.hw'),
      { y: ['120%', '0%'], rotate: [5, 0], opacity: [0, 1] },
      { duration: 0.85, ease: OUT_EXPO, delay: stagger(0.07) },
    )
    const gold = el.querySelectorAll('.hw-gold')
    const flash = gold.length
      ? animate(
          gold,
          { filter: ['brightness(2.2) drop-shadow(0 0 18px #ffc61a)', 'brightness(1) drop-shadow(0 0 0px #ffc61a)'] },
          { duration: 1.1, delay: 0.35, ease: OUT_QUAD },
        )
      : null
    return () => { rise.stop(); flash?.stop() }
  }, [id])

  return (
    <h1 ref={ref} className="text-[clamp(24px,5.6vw,40px)] leading-[1.18] font-semibold tracking-[-0.025em] text-ink" aria-live="polite">
      {words.map((w, i) =>
        w === 'br' ? <br key={i} /> : (
          <span key={i} className="mr-[0.26em] inline-block overflow-hidden pb-[0.12em] align-bottom last:mr-0">
            <span className={`hw inline-block will-change-transform ${w[1] ? 'hw-gold bg-gradient-to-b from-[#ffc928] to-[#f2a300] bg-clip-text text-transparent' : ''}`}>
              {w[0]}
            </span>
          </span>
        ),
      )}
    </h1>
  )
}

const FOLLOW = { type: 'spring', stiffness: 170, damping: 20 } as const

/**
 * The primary call to action: a glossy gold capsule that leans toward the
 * cursor, breathes a glow, sweeps a shine and squashes when pressed.
 */
export function BoltButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const inner = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    const label = inner.current
    if (!el || !label) return
    const still = reduceMotion()
    // Scale only, never opacity: if frames stall (window covered, machine
    // busy) the button is still there to be seen and pressed.
    const entrance = still ? null : animate(el, { scale: [0.8, 1] }, bounce(0.9))

    const lean = (x: number, y: number) => {
      animate(el, { x: x * 0.22, y: y * 0.32 }, FOLLOW)
      animate(label, { x: x * 0.1, y: y * 0.14 }, FOLLOW)
    }
    const move = (e: PointerEvent) => {
      if (still) return
      const r = el.getBoundingClientRect()
      lean(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2))
    }
    const enter = () => {
      const icon = el.querySelector('.cta-icon')
      if (!still && icon) animate(icon, { rotate: [-18, 0], scale: [1.35, 1] }, bounce(0.7, 0.65))
    }
    const leave = () => { if (!still) lean(0, 0) }
    let pressed = false
    const down = () => {
      sfx.tap()
      pressed = true
      animate(el, { scaleX: 0.95, scaleY: 0.9 }, { duration: 0.12, ease: OUT_QUAD })
    }
    const up = () => {
      if (!pressed) return
      pressed = false
      animate(el, { scaleX: 1, scaleY: 1 }, bounce(0.7, 0.7))
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      entrance?.stop()
    }
  }, [])

  return (
    <button ref={ref} className="bolt-btn" onClick={onClick} disabled={disabled}>
      <span className="shine" aria-hidden="true" />
      <span ref={inner} className="relative inline-flex items-center gap-3">{children}</span>
    </button>
  )
}
