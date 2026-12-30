import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { animate, motion } from 'motion/react'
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

/** Colour fields behind the panes: one static, painted-once background. */
export function Backdrop() {
  return <div aria-hidden="true" className="backdrop pointer-events-none absolute inset-0" />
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
 *  - the glow is a wider, fainter stroke rather than a blur filter
 *  - one pulse of light at a time travels along a random bolt
 *  - the storm flickers as a whole on its own layer (opacity only)
 *  - when `strike` changes (a clean just finished) every bolt redraws at
 *    full power and the pane flashes.
 * It idles quietly and picks up while the app is working.
 */
export function Lightning({ busy, strike }: { busy: boolean; strike: number }) {
  const root = useRef<HTMLDivElement>(null)
  const busyRef = useRef(busy)
  busyRef.current = busy

  useLayoutEffect(() => {
    if (!root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let alive = true
    const layer = root.current.querySelector<SVGElement>('.gs-storm')
    const pulses = Array.from(root.current.querySelectorAll<SVGPathElement>('.gs-pulse'))
    if (!layer || pulses.length === 0) return
    const lengths = pulses.map((p) => p.getTotalLength())
    pulses.forEach((p, i) => {
      p.style.strokeDasharray = `${lengths[i] * 0.16} ${lengths[i] * 1.2}`
      p.style.opacity = '0'
    })

    const timers = new Set<number>()
    const running = new Set<{ stop: () => void }>()
    const rand = (min: number, max: number) => min + Math.random() * (max - min)
    const later = (seconds: number, fn: () => void) => {
      const id = window.setTimeout(() => { timers.delete(id); if (alive) fn() }, seconds * 1000)
      timers.add(id)
    }

    const pulse = () => {
      // Nothing to show while minimised: look again shortly.
      if (document.hidden) return later(2, pulse)
      const i = Math.floor(Math.random() * pulses.length)
      const p = pulses[i]
      p.style.opacity = '1'
      const run = animate(lengths[i] * 0.16, -lengths[i], {
        duration: busyRef.current ? 0.7 : 1.3,
        ease: [0.55, 0.085, 0.68, 0.53],
        onUpdate: (v) => { p.style.strokeDashoffset = String(v) },
        onComplete: () => {
          running.delete(run)
          p.style.opacity = '0'
          later(busyRef.current ? rand(0.4, 1.1) : rand(3, 7), pulse)
        },
      })
      running.add(run)
    }
    const flicker = () => {
      if (document.hidden) return later(2, flicker)
      const run = animate(0, 1, {
        duration: 1.07,
        ease: 'linear',
        // Two quick flashes, then a slow settle back to the resting glow.
        onUpdate: (t) => {
          const o = t < 0.047 ? 0.7 + (t / 0.047) * 0.3
            : t < 0.112 ? 1 - ((t - 0.047) / 0.065) * 0.55
            : t < 0.159 ? 0.45 + ((t - 0.112) / 0.047) * 0.55
            : 1 - (1 - (1 - (t - 0.159) / 0.841) ** 2) * 0.3
          layer.style.opacity = String(o)
        },
        onComplete: () => {
          running.delete(run)
          layer.style.opacity = '0.7'
          later(busyRef.current ? rand(0.8, 2) : rand(5, 11), flicker)
        },
      })
      running.add(run)
    }
    later(1.6, pulse)
    later(3, flicker)
    return () => {
      alive = false
      timers.forEach((id) => window.clearTimeout(id))
      running.forEach((a) => a.stop())
      layer.style.opacity = '0.7'
      pulses.forEach((p) => { p.style.opacity = '0' })
    }
  }, [])

  return (
    <div ref={root} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" style={{ opacity: 'var(--storm)' }}>
      <svg className="gs-storm absolute inset-0 size-full" style={{ opacity: 0.7, willChange: 'opacity' }} viewBox="0 0 850 576" preserveAspectRatio="xMidYMid slice">
        {BOLTS.map((b, i) => (
          <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={b.d} stroke="#ffc61a" strokeOpacity="0.16" strokeWidth={b.w * 7} />
            <path d={b.d} stroke="#ffc61a" strokeOpacity="0.3" strokeWidth={b.w * 3.2} />
            <path d={b.d} stroke="#ffe27a" strokeWidth={b.w * 1.15} />
          </g>
        ))}
        {BOLTS.map((b, i) => (
          <path key={`p${i}`} className="gs-pulse" d={b.d} fill="none" stroke="#ffffff" strokeWidth={b.w * 2} strokeLinecap="round" strokeLinejoin="round" opacity="0" />
        ))}

        {strike > 0 && BOLTS.map((b, i) => (
          <motion.path
            key={`${strike}-${i}`}
            d={b.d} fill="none" stroke="#fff3b0" strokeWidth={b.w * 2.6} strokeLinecap="round" strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 1 }}
            animate={{ pathLength: 1, opacity: [1, 1, 0.2, 0.9, 0] }}
            transition={{ pathLength: { duration: 0.22, delay: i * 0.04, ease: 'easeOut' }, opacity: { duration: 1.2, delay: i * 0.04, times: [0, 0.3, 0.42, 0.55, 1] } }}
          />
        ))}
      </svg>

      {strike > 0 && (
        <motion.div
          key={strike}
          className="absolute inset-0"
          style={{ background: 'var(--flash)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.8, 0.1, 0.45, 0] }}
          transition={{ duration: 0.9, times: [0, 0.08, 0.2, 0.3, 1] }}
        />
      )}
    </div>
  )
}
