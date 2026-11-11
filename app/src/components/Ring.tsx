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

/**
 * The gauge: a soft raised disc, a gold arc, and the number that matters.
 *
 * Everything that moves continuously here is a CSS transform/opacity
 * animation on its own layer, so the GPU compositor runs it and nothing is
 * repainted per frame. No blur filters, no backdrop filters.
 */
export function Ring({ stage, progress, bytes }: { stage: Stage; progress: number; bytes: number }) {
  const busy = stage === 'scanning' || stage === 'cleaning'
  const p = Math.min(1, Math.max(0, progress))
  const root = useRef<HTMLDivElement>(null)

  // A little jolt every time the gauge changes state (one-shot).
  useLayoutEffect(() => {
    if (!root.current) return
    const tween = gsap.fromTo(root.current, { scale: 0.94 }, { scale: 1, duration: 1.1, ease: 'elastic.out(1, 0.45)' })
    return () => { tween.kill() }
  }, [stage])

  return (
    <div ref={root} className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      {/* warm halo: a plain gradient, pulsing only while working */}
      <div
        aria-hidden="true"
        className={`absolute -inset-3 rounded-full transition-opacity duration-700 ${busy ? 'fx-pulse' : ''}`}
        style={{
          background: 'radial-gradient(circle, rgb(255 205 60 / 0.42) 30%, rgb(255 214 90 / 0.2) 48%, rgb(255 214 90 / 0.06) 60%, transparent 70%)',
          opacity: busy ? 1 : stage === 'idle' ? 0.45 : 0.85,
        }}
      />

      {/* hairline orbits: still at rest, spinning (on their own layers) while working */}
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className={`absolute inset-0 ${busy ? "fx-spin" : ""}`} aria-hidden="true">
        <circle cx={C} cy={C} r={164} fill="none" stroke="#f5b000" strokeOpacity="0.6" strokeWidth="1.4" strokeDasharray="2 14" strokeLinecap="round" />
      </svg>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className={`absolute inset-0 ${busy ? "fx-spin-rev" : ""}`} aria-hidden="true">
        <circle cx={C} cy={C} r={154} fill="none" stroke="#ffffff" strokeOpacity="0.95" strokeWidth="1.5" strokeDasharray="60 22 8 22" strokeLinecap="round" />
      </svg>

      {/* track + progress arc (repaints only when the progress changes) */}
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0" aria-hidden="true">
        <defs>
          <linearGradient id="ring-g" x1="0.2" y1="0" x2="0.9" y2="1">
            <stop offset="0" stopColor="#ffe45a" />
            <stop offset="0.55" stopColor="#ffc61a" />
            <stop offset="1" stopColor="#f5a300" />
          </linearGradient>
        </defs>
        <circle cx={C} cy={C} r={R} fill="none" stroke="#d5d7e0" strokeWidth={STROKE} />
        <circle cx={C} cy={C} r={R} fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth={STROKE - 9} />
        {/* glow = a wider, fainter copy of the arc; far cheaper than a blur filter */}
        <motion.circle
          cx={C} cy={C} r={R}
          fill="none" stroke="#ffc61a" strokeOpacity="0.22" strokeWidth={STROKE + 12} strokeLinecap="round"
          transform={`rotate(-90 ${C} ${C})`}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: p, opacity: p > 0.004 ? 1 : 0 }}
          transition={{ pathLength: { duration: 1.1, ease: EASE }, opacity: { duration: 0.3 } }}
        />
        <motion.circle
          cx={C} cy={C} r={R}
          fill="none" stroke="url(#ring-g)" strokeWidth={STROKE} strokeLinecap="round"
          transform={`rotate(-90 ${C} ${C})`}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: p, opacity: p > 0.004 ? 1 : 0 }}
          transition={{ pathLength: { duration: 1.1, ease: EASE }, opacity: { duration: 0.3 } }}
        />
      </svg>

      {/* while working: a spark circling the arc and motes rising off it */}
      {busy && (
        <>
          <div aria-hidden="true" className="fx-spin-fast absolute inset-0">
            <span
              className="absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-white shadow-[0_0_14px_5px_rgb(255_198_26/0.95)]"
              style={{ top: C - R - 6 }}
            />
          </div>
          {[22, 50, 78].map((left, i) => (
            <span
              key={left} aria-hidden="true"
              className="fx-mote absolute size-1.5 rounded-full bg-[#ffd23d] shadow-[0_0_8px_2px_rgb(255_198_26/0.8)]"
              style={{ left: `${left}%`, top: '22%', animationDelay: `${i * 0.7}s` }}
            />
          ))}
        </>
      )}

      {/* raised disc */}
      <div
        className="absolute flex flex-col items-center justify-center rounded-full"
        style={{
          inset: C - R + STROKE / 2 + 4,
          background: 'linear-gradient(160deg, #ffffff 0%, #f5f6fb 55%, #e8eaf3 100%)',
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
                initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 16 }}
                className={busy ? 'fx-pulse' : ''}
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
