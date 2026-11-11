import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { AnimatePresence, motion } from 'motion/react'
import { Check } from 'lucide-react'
import type { Stage } from '../lib/useCleaner'
import { AnimatedBytes, Bolt, EASE } from './ui'

const SIZE = 340
const C = SIZE / 2
const R = 132
const STROKE = 15

const CAPTION: Record<Stage, string> = {
  idle: 'Free on your drives',
  scanning: 'Found so far',
  scanned: 'Ready to reclaim',
  cleaning: 'Freed so far',
  done: 'Freed',
}

/** The gauge: a soft raised disc, a gold arc, and the number that matters. */
export function Ring({ stage, progress, bytes }: { stage: Stage; progress: number; bytes: number }) {
  const busy = stage === 'scanning' || stage === 'cleaning'
  const p = Math.min(1, Math.max(0, progress))
  const root = useRef<HTMLDivElement>(null)

  // Ambient life: counter-rotating orbits, a floating disc, motes rising off the arc.
  useLayoutEffect(() => {
    if (!root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      gsap.to('.gs-orbit-a', { rotation: 360, duration: 26, ease: 'none', repeat: -1, svgOrigin: `${C} ${C}` })
      gsap.to('.gs-orbit-b', { rotation: -360, duration: 38, ease: 'none', repeat: -1, svgOrigin: `${C} ${C}` })
      gsap.to('.gs-disc', { y: -5, duration: 2.6, ease: 'sine.inOut', repeat: -1, yoyo: true })
      gsap.utils.toArray<HTMLElement>('.gs-mote').forEach((m, i) => {
        gsap.timeline({ repeat: -1, repeatRefresh: true, delay: i * 0.5 })
          .fromTo(m, { x: 0, y: 0, opacity: 0, scale: 0.4 }, {
            x: () => gsap.utils.random(-40, 40), y: () => gsap.utils.random(-80, -30), scale: 1,
            duration: () => gsap.utils.random(1.8, 3), ease: 'power1.out',
          })
          .to(m, { opacity: 0.95, duration: 0.4 }, 0)
          .to(m, { opacity: 0, duration: 0.8 }, '>0.5')
      })
    }, root)
    return () => ctx.revert()
  }, [])

  // A little jolt every time the gauge changes state.
  useLayoutEffect(() => {
    if (!root.current) return
    gsap.fromTo(root.current, { scale: 0.94 }, { scale: 1, duration: 1.1, ease: 'elastic.out(1, 0.45)' })
  }, [stage])

  return (
    <div ref={root} className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      {/* warm halo */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 rounded-full"
        style={{ background: 'radial-gradient(circle, rgb(255 205 60 / 0.5) 38%, rgb(255 214 90 / 0.18) 56%, transparent 70%)', filter: 'blur(18px)' }}
        animate={busy ? { opacity: [0.5, 1, 0.5], scale: [0.98, 1.05, 0.98] } : { opacity: stage === 'idle' ? 0.35 : 0.75, scale: 1 }}
        transition={busy ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.8 }}
      />

      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0" aria-hidden="true">
        <defs>
          <linearGradient id="ring-g" x1="0.2" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor="#ffe45a" />
            <stop offset="0.55" stopColor="#ffc61a" />
            <stop offset="1" stopColor="#f5a300" />
          </linearGradient>
          <filter id="ring-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* hairline orbits */}
        <circle className="gs-orbit-a" cx={C} cy={C} r={164} fill="none" stroke="#f5b000" strokeOpacity="0.6" strokeWidth="1.4" strokeDasharray="2 14" strokeLinecap="round" />
        <circle className="gs-orbit-b" cx={C} cy={C} r={154} fill="none" stroke="#ffffff" strokeOpacity="0.95" strokeWidth="1.5" strokeDasharray="60 22 8 22" strokeLinecap="round" />

        {/* track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="#d5d7e0" strokeWidth={STROKE} />
        <circle cx={C} cy={C} r={R} fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth={STROKE - 9} />

        {/* progress arc */}
        <motion.circle
          cx={C} cy={C} r={R}
          fill="none" stroke="url(#ring-g)" strokeWidth={STROKE} strokeLinecap="round"
          transform={`rotate(-90 ${C} ${C})`}
          filter="url(#ring-glow)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: p, opacity: p > 0.004 ? 1 : 0 }}
          transition={{ pathLength: { duration: 1.1, ease: EASE }, opacity: { duration: 0.3 } }}
        />
      </svg>

      {/* travelling spark while working */}
      <AnimatePresence>
        {busy && (
          <motion.div
            aria-hidden="true"
            className="absolute inset-0"
            initial={{ opacity: 0, rotate: 0 }}
            animate={{ opacity: 1, rotate: 360 }}
            exit={{ opacity: 0 }}
            transition={{ rotate: { duration: 1.6, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.3 } }}
          >
            <span
              className="absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-white shadow-[0_0_14px_5px_rgb(255_198_26/0.95)]"
              style={{ top: C - R - 6 }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* motes of charge rising off the gauge */}
      {[18, 34, 52, 68, 84].map((left) => (
        <span key={left} aria-hidden="true" className="gs-mote absolute size-1.5 rounded-full bg-[#ffd23d] opacity-0 shadow-[0_0_8px_2px_rgb(255_198_26/0.8)]" style={{ left: `${left}%`, top: '22%' }} />
      ))}

      {/* raised disc */}
      <div
        className="gs-disc absolute flex flex-col items-center justify-center rounded-full"
        style={{
          inset: C - R + STROKE / 2 + 4,
          background: 'linear-gradient(160deg, rgb(255 255 255 / 0.95) 0%, rgb(246 247 252 / 0.7) 55%, rgb(232 234 244 / 0.58) 100%)',
          backdropFilter: 'blur(22px) saturate(1.6)',
          border: '1px solid rgb(255 255 255 / 0.9)',
          boxShadow: '0 18px 40px -14px rgb(70 76 110 / 0.35), inset 0 2px 0 #fff, inset 0 -10px 24px rgb(120 126 160 / 0.12)',
        }}
      >
        <div className="mb-1 flex h-9 items-center justify-center">
          <AnimatePresence mode="wait" initial={false}>
            {stage === 'done' ? (
              <motion.span
                key="check"
                initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 16 }}
                className="flex size-8 items-center justify-center rounded-full bg-gradient-to-b from-bolt-light to-bolt-deep text-ink shadow-[0_4px_12px_rgb(245_168_0/0.6)]"
              >
                <Check size={18} strokeWidth={3} aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="bolt"
                initial={{ scale: 0 }}
                animate={busy ? { scale: [1, 1.18, 1], opacity: [1, 0.6, 1] } : { scale: 1, opacity: 1 }}
                exit={{ scale: 0 }}
                transition={busy ? { duration: 0.9, repeat: Infinity } : { type: 'spring', stiffness: 380, damping: 16 }}
                style={{ filter: 'drop-shadow(0 3px 8px rgb(245 168 0 / 0.55))' }}
              >
                <Bolt size={32} />
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <AnimatedBytes
          value={bytes}
          className="text-[60px] leading-[1.05] font-semibold tracking-[-0.03em] text-ink"
          unitClassName="text-[26px] font-semibold tracking-normal"
        />
        <AnimatePresence mode="wait">
          <motion.span
            key={stage}
            initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}
            transition={{ duration: 0.22 }}
            className="mt-1.5 text-[17px] text-soft"
          >
            {CAPTION[stage]}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  )
}
