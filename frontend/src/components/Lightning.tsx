import styles from './Lightning.module.css'

/** Jagged bolt between two points. Seeded, so it is identical on every render. */
function boltPath(seed: number, x1: number, y1: number, x2: number, y2: number, jitter: number, steps = 14): string {
  let s = seed
  const rnd = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647 - 0.5
  }
  const nx = -(y2 - y1)
  const ny = x2 - x1
  const len = Math.hypot(nx, ny) || 1
  let d = `M${x1} ${y1}`
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const off = i === steps ? 0 : rnd() * jitter
    d += ` L${(x1 + (x2 - x1) * t + (nx / len) * off).toFixed(1)} ${(y1 + (y2 - y1) * t + (ny / len) * off).toFixed(1)}`
  }
  return d
}

type BoltSet = { viewBox: string; bolts: { d: string; w: number }[] }

/** The storm inside the app's main pane (850 x 576), clear of the gauge and headline. */
const pane: BoltSet = {
  viewBox: '0 0 850 576',
  bolts: [
    { d: boltPath(11, 870, 30, 500, 96, 26, 16), w: 2.2 },
    { d: boltPath(97, 640, -10, 800, 120, 18, 8), w: 1.4 },
    { d: boltPath(29, 870, 300, 650, 452, 26), w: 1.9 },
    { d: boltPath(47, 720, 404, 560, 590, 20, 9), w: 1.3 },
    { d: boltPath(131, 870, 520, 430, 560, 18, 14), w: 1.5 },
    { d: boltPath(83, -10, 478, 300, 560, 22, 12), w: 1.9 },
    { d: boltPath(151, 110, 506, 60, 590, 12, 5), w: 1.2 },
    { d: boltPath(61, -10, 110, 150, -10, 16, 7), w: 1.5 },
  ],
}

/** A wide band: bolts entering from both sides, leaving the middle clear for copy. */
const band: BoltSet = {
  viewBox: '0 0 1200 420',
  bolts: [
    { d: boltPath(17, -10, 60, 300, 10, 22, 12), w: 2 },
    { d: boltPath(71, 150, 34, 210, 130, 12, 6), w: 1.2 },
    { d: boltPath(23, -10, 330, 260, 430, 22, 10), w: 1.7 },
    { d: boltPath(41, 1210, 90, 900, -10, 24, 12), w: 2.1 },
    { d: boltPath(113, 1040, 44, 1110, 150, 14, 6), w: 1.2 },
    { d: boltPath(59, 1210, 300, 880, 430, 24, 13), w: 1.8 },
  ],
}

/** Tall bolts for the two edges of the hero, outside the copy column. */
const hero: BoltSet = {
  viewBox: '0 0 1600 900',
  bolts: [
    { d: boltPath(19, -10, 180, 330, 60, 30, 14), w: 2.2 },
    { d: boltPath(77, 140, 132, 60, 330, 20, 9), w: 1.4 },
    { d: boltPath(37, -10, 560, 250, 700, 26, 12), w: 1.7 },
    { d: boltPath(53, 1610, 140, 1260, 40, 30, 14), w: 2.2 },
    { d: boltPath(101, 1450, 96, 1540, 300, 20, 9), w: 1.4 },
    { d: boltPath(89, 1610, 520, 1350, 690, 26, 12), w: 1.8 },
  ],
}

const SETS = { pane, band, hero }

/**
 * Gold lightning etched over a surface. The glow is a wider, fainter stroke
 * rather than a blur filter, and the only motion is an opacity flicker on the
 * layer as a whole, so it never repaints.
 */
export function Lightning({ variant = 'pane', className }: { variant?: keyof typeof SETS; className?: string }) {
  const set = SETS[variant]
  return (
    <div aria-hidden="true" className={`${styles.root} ${className ?? ''}`}>
      <svg className={styles.storm} viewBox={set.viewBox} preserveAspectRatio="xMidYMid slice" focusable="false">
        {set.bolts.map((b, i) => (
          <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={b.d} stroke="#ffc61a" strokeOpacity="0.16" strokeWidth={b.w * 7} />
            <path d={b.d} stroke="#ffc61a" strokeOpacity="0.3" strokeWidth={b.w * 3.2} />
            <path d={b.d} stroke="#ffe27a" strokeWidth={b.w * 1.15} />
          </g>
        ))}
      </svg>
    </div>
  )
}
