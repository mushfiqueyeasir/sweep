import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { motion } from 'motion/react'
import { Copy, Minus, Square, X } from 'lucide-react'
import { bridge } from '../lib/bridge'
import { cn } from './ui'

/** Caption buttons, top-right, Windows-style. The strip around them drags the window. */
export function WindowControls() {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => bridge.onWindowState((s) => setMaximized(s.maximized)), [])
  return (
    <div className="drag absolute inset-x-3 top-3 z-50 flex h-12 justify-end max-md:inset-x-2 max-md:top-2">
      <div className="no-drag flex h-9 pt-1 pr-1.5">
        <Caption label="Minimize" onClick={() => bridge.minimize()}><Minus size={17} strokeWidth={1.75} /></Caption>
        <Caption label={maximized ? 'Restore' : 'Maximize'} onClick={() => bridge.toggleMaximize()}>
          {maximized ? <Copy size={13} strokeWidth={1.75} className="-scale-x-100" /> : <Square size={13} strokeWidth={1.75} />}
        </Caption>
        <Caption label="Close" danger onClick={() => bridge.close()}><X size={18} strokeWidth={1.75} /></Caption>
      </div>
    </div>
  )
}

function Caption({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex h-full w-[44px] items-center justify-center rounded-xl text-ink/80 transition-[background,color,transform] duration-150 active:scale-90',
        danger ? 'hover:bg-[#e81123] hover:text-white' : 'hover:bg-ink/10',
      )}
    >
      {children}
    </button>
  )
}

/* -------------------------------------------------------- resize grips */

const GRIPS = [
  ['n', 'inset-x-7 top-0 h-3 cursor-ns-resize'],
  ['s', 'inset-x-7 bottom-0 h-3 cursor-ns-resize'],
  ['w', 'inset-y-7 left-0 w-3 cursor-ew-resize'],
  ['e', 'inset-y-7 right-0 w-3 cursor-ew-resize'],
  ['nw', 'top-0 left-0 size-7 cursor-nwse-resize'],
  ['se', 'right-0 bottom-0 size-7 cursor-nwse-resize'],
  ['ne', 'top-0 right-0 size-7 cursor-nesw-resize'],
  ['sw', 'bottom-0 left-0 size-7 cursor-nesw-resize'],
] as const

/**
 * Invisible edges and corners that resize the window. The window is
 * transparent (so it can have real rounded corners), which means Windows
 * provides no resize border of its own.
 */
export function ResizeGrips() {
  return (
    <>
      {GRIPS.map(([edge, cls]) => (
        <div
          key={edge}
          className={`no-drag absolute z-[80] ${cls}`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); bridge.resizeStart(edge) }}
          onPointerUp={() => bridge.resizeEnd()}
          onPointerCancel={() => bridge.resizeEnd()}
          onLostPointerCapture={() => bridge.resizeEnd()}
        />
      ))}
    </>
  )
}

/* ------------------------------------------------------------- backdrop */

/** Drifting colour fields behind the glass, so the frosting has something to refract. */
export function Backdrop() {
  const root = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.gs-orb').forEach((orb, i) => {
        gsap.to(orb, {
          x: () => gsap.utils.random(-110, 110), y: () => gsap.utils.random(-70, 70), scale: () => gsap.utils.random(0.85, 1.3),
          duration: () => gsap.utils.random(7, 12), ease: 'sine.inOut', repeat: -1, yoyo: true, repeatRefresh: true, delay: i * 0.4,
        })
      })
    }, root)
    return () => ctx.revert()
  }, [])

  return (
    <div ref={root} aria-hidden="true" className="backdrop pointer-events-none absolute inset-0 overflow-hidden">
      <div className="gs-orb absolute top-[-14%] left-[2%] size-[340px] rounded-full bg-[#ffd75e]/40 blur-[70px]" />
      <div className="gs-orb absolute top-[26%] left-[34%] size-[340px] rounded-full bg-[#c5c0ff]/55 blur-[80px]" />
      <div className="gs-orb absolute right-[-8%] bottom-[-22%] size-[400px] rounded-full bg-[#ffcf4a]/35 blur-[80px]" />
      <div className="gs-orb absolute top-[-14%] right-[10%] size-[320px] rounded-full bg-[#b9dcff]/60 blur-[70px]" />
      <div className="gs-orb absolute bottom-[-14%] left-[20%] size-[300px] rounded-full bg-[#d9d6ff]/55 blur-[70px]" />
    </div>
  )
}

/* ------------------------------------------------------------ lightning */

// Jagged bolt between two points. Seeded so it is identical on every render.
function boltPath(seed: number, x1: number, y1: number, x2: number, y2: number, jitter: number, steps = 14): string {
  let s = seed
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
  const nx = -(y2 - y1), ny = x2 - x1
  const len = Math.hypot(nx, ny) || 1
  let d = `M${x1} ${y1}`
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const off = i === steps ? 0 : rnd() * jitter
    d += ` L${(x1 + (x2 - x1) * t + (nx / len) * off).toFixed(1)} ${(y1 + (y2 - y1) * t + (ny / len) * off).toFixed(1)}`
  }
  return d
}

// Drawn in an 850x576 box (the main pane), sweeping in from the corners like
// the storm in the artwork while staying clear of the gauge and the headline.
const BOLTS = [
  { d: boltPath(11, 870, 30, 500, 96, 26, 16), w: 2.2 },
  { d: boltPath(97, 640, -10, 800, 120, 18, 8), w: 1.4 },
  { d: boltPath(29, 870, 300, 650, 452, 26), w: 1.9 },
  { d: boltPath(47, 720, 404, 560, 590, 20, 9), w: 1.3 },
  { d: boltPath(131, 870, 520, 430, 560, 18, 14), w: 1.5 },
  { d: boltPath(83, -10, 478, 300, 560, 22, 12), w: 1.9 },
  { d: boltPath(151, 110, 506, 60, 590, 12, 5), w: 1.2 },
  { d: boltPath(61, -10, 110, 150, -10, 16, 7), w: 1.5 },
]

/**
 * Gold lightning etched over the glass pane.
 *  - every bolt carries a pulse of light that travels along it
 *  - GSAP fires whole bolts at random: now and then when idle, constantly while working
 *  - when `strike` changes (a clean just finished) all of them redraw at
 *    full power and the pane flashes.
 */
export function Lightning({ busy, strike }: { busy: boolean; strike: number }) {
  const root = useRef<HTMLDivElement>(null)
  const busyRef = useRef(busy)
  busyRef.current = busy

  useLayoutEffect(() => {
    if (!root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let alive = true
    const ctx = gsap.context(() => {
      // travelling pulses
      gsap.utils.toArray<SVGPathElement>('.gs-pulse').forEach((p, i) => {
        const len = p.getTotalLength()
        gsap.set(p, { strokeDasharray: `${len * 0.16} ${len * 1.2}`, strokeDashoffset: len * 0.16 })
        const run = () => {
          if (!alive) return
          gsap.fromTo(p, { strokeDashoffset: len * 0.16, opacity: 1 }, {
            strokeDashoffset: -len, duration: busyRef.current ? gsap.utils.random(0.5, 0.9) : gsap.utils.random(1.1, 1.9), ease: 'power2.in',
            onComplete: () => { gsap.set(p, { opacity: 0 }); gsap.delayedCall(busyRef.current ? gsap.utils.random(0.1, 0.8) : gsap.utils.random(1.2, 4.5), run) },
          })
        }
        gsap.delayedCall(0.8 + i * 0.35, run)
      })

      // whole-bolt flickers
      const bolts = gsap.utils.toArray<SVGGElement>('.gs-bolt')
      const fire = () => {
        if (!alive) return
        const bolt = gsap.utils.random(bolts)
        gsap.timeline({ onComplete: () => { gsap.delayedCall(busyRef.current ? gsap.utils.random(0.12, 0.55) : gsap.utils.random(1.4, 4), fire) } })
          .to(bolt, { opacity: 1, duration: 0.05 })
          .to(bolt, { opacity: 0.35, duration: 0.07 })
          .to(bolt, { opacity: 1, duration: 0.05 })
          .to(bolt, { opacity: 0.62, duration: 1.1, ease: 'power2.out' })
      }
      gsap.delayedCall(1.4, fire)

      // the storm draws itself in on launch
      gsap.from('.gs-bolt-core', { strokeDashoffset: 1, duration: 1.3, ease: 'power2.out', stagger: 0.12, delay: 0.5 })
    }, root)
    return () => { alive = false; ctx.revert() }
  }, [])

  return (
    <div ref={root} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <svg className="absolute inset-0 size-full" viewBox="0 0 850 576" preserveAspectRatio="xMidYMid slice">
        <defs>
          <filter id="bolt-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        {BOLTS.map((b, i) => (
          <g key={i} className="gs-bolt" opacity="0.62">
            <path d={b.d} fill="none" stroke="#ffc61a" strokeWidth={b.w * 3.2} strokeLinecap="round" strokeLinejoin="round" filter="url(#bolt-glow)" opacity="0.9" />
            <path className="gs-bolt-core" d={b.d} pathLength={1} strokeDasharray="1 1" fill="none" stroke="#ffe27a" strokeWidth={b.w * 1.15} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
        {BOLTS.map((b, i) => (
          <path
            key={`p${i}`} className="gs-pulse" d={b.d} fill="none" stroke="#ffffff" strokeWidth={b.w * 1.9} strokeLinecap="round" strokeLinejoin="round" opacity="0"
            style={{ filter: 'drop-shadow(0 0 6px #ffc61a) drop-shadow(0 0 14px #ffb300)' }}
          />
        ))}

        {strike > 0 && BOLTS.map((b, i) => (
          <motion.path
            key={`${strike}-${i}`}
            d={b.d} fill="none" stroke="#fff3b0" strokeWidth={b.w * 2.4} strokeLinecap="round" strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 0 10px #ffc61a) drop-shadow(0 0 26px #ffb300)' }}
            initial={{ pathLength: 0, opacity: 1 }}
            animate={{ pathLength: 1, opacity: [1, 1, 0.2, 0.9, 0] }}
            transition={{ pathLength: { duration: 0.22, delay: i * 0.04, ease: 'easeOut' }, opacity: { duration: 1.2, delay: i * 0.04, times: [0, 0.3, 0.42, 0.55, 1] } }}
          />
        ))}
      </svg>

      {strike > 0 && (
        <motion.div
          key={strike}
          className="absolute inset-0 bg-[#fff7d6]"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.8, 0.1, 0.45, 0] }}
          transition={{ duration: 0.9, times: [0, 0.08, 0.2, 0.3, 1] }}
        />
      )}
    </div>
  )
}
