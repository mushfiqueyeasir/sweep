import { useLayoutEffect, useRef, type ReactNode } from 'react'
import gsap from 'gsap'
import { sfx } from '../lib/sound'

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
    const ctx = gsap.context(() => {
      gsap.fromTo('.hw', { yPercent: 120, rotate: 5, opacity: 0 }, {
        yPercent: 0, rotate: 0, opacity: 1, duration: 0.85, ease: 'power4.out', stagger: 0.07,
      })
      gsap.fromTo('.hw-gold', { filter: 'brightness(2.2) drop-shadow(0 0 18px #ffc61a)' }, {
        filter: 'brightness(1) drop-shadow(0 0 0px #ffc61a)', duration: 1.1, delay: 0.35, ease: 'power2.out',
      })
    }, el)
    return () => ctx.revert()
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
    const ctx = gsap.context(() => {
      gsap.from(el, { scale: 0.6, opacity: 0, duration: 0.9, ease: 'elastic.out(1, 0.55)', delay: 0.25 })
      if (still) return
      gsap.to(el, { '--glow': 0.95, duration: 1.4, repeat: -1, yoyo: true, ease: 'sine.inOut' })
      gsap.fromTo('.shine', { xPercent: -160 }, { xPercent: 460, duration: 1.1, ease: 'power2.inOut', repeat: -1, repeatDelay: 2.6, delay: 1.2 })
      gsap.to('.cta-arrow', { x: 5, duration: 0.7, repeat: -1, yoyo: true, ease: 'sine.inOut' })
    }, el)

    const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3.out' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3.out' })
    const lx = gsap.quickTo(label, 'x', { duration: 0.4, ease: 'power3.out' })
    const ly = gsap.quickTo(label, 'y', { duration: 0.4, ease: 'power3.out' })
    const move = (e: PointerEvent) => {
      if (still) return
      const r = el.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      xTo(dx * 0.22); yTo(dy * 0.32); lx(dx * 0.1); ly(dy * 0.14)
    }
    const enter = () => {
      if (!still) gsap.fromTo(el.querySelector('.cta-icon'), { rotate: -18, scale: 1.35 }, { rotate: 0, scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.4)' })
    }
    const leave = () => { xTo(0); yTo(0); lx(0); ly(0) }
    const down = () => { sfx.tap(); gsap.to(el, { scaleX: 0.95, scaleY: 0.9, duration: 0.12, ease: 'power2.out' }) }
    const up = () => { gsap.to(el, { scaleX: 1, scaleY: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.35)' }) }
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
      ctx.revert()
    }
  }, [])

  return (
    <button ref={ref} className="bolt-btn" onClick={onClick} disabled={disabled}>
      <span className="shine" aria-hidden="true" />
      <span ref={inner} className="relative inline-flex items-center gap-3">{children}</span>
    </button>
  )
}
