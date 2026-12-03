import { useState } from 'react'
import { motion } from 'motion/react'
import { FileText, MonitorDown, ShieldAlert, ShieldCheck } from 'lucide-react'
import { bridge, isDesktop } from '../lib/bridge'
import { formatBytes, formatDate } from '../lib/format'
import type { Cleaner } from '../lib/useCleaner'
import { AnimatedBytes, Bolt, Button, EASE, Glass, cn } from './ui'

export function AboutView({ cleaner, onOpenLog }: { cleaner: Cleaner; onOpenLog: (path: string) => void }) {
  const { state, busy } = cleaner
  const { info, history, logPath, layout } = state
  const [elevating, setElevating] = useState(false)
  const [shortcut, setShortcut] = useState<string | null>(null)

  const addShortcut = async () => {
    const res = await bridge.createShortcut()
    setShortcut(res.ok ? 'Shortcut added to your desktop.' : res.error ?? 'Could not create the shortcut.')
  }

  const elevate = async () => {
    setElevating(true)
    await bridge.elevate()
    setElevating(false)
  }

  return (
    <div className="h-full overflow-y-auto px-4 pt-12 pb-6 sm:px-10 sm:pb-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}
        className="mx-auto flex max-w-[720px] flex-col gap-5"
      >
        <header className="flex items-center gap-4">
          <span style={{ filter: 'drop-shadow(0 6px 14px rgb(245 168 0 / 0.5))' }}><Bolt size={52} /></span>
          <div>
            <h1 className="text-[clamp(24px,5vw,30px)] leading-tight font-semibold tracking-tight">Sweep</h1>
            <p className="text-sm text-soft">Version {info?.version ?? '1.0.0'} · One-click disk cleanup for Windows</p>
            <p className="text-[13px] text-dim">A product of Reverb Solution</p>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Glass className="p-5">
            <div className="text-xs font-semibold tracking-[0.1em] text-soft uppercase">Lifetime freed</div>
            <AnimatedBytes value={history.lifetime} className="mt-1 block text-[34px] leading-tight font-semibold tracking-tight" unitClassName="text-lg" />
            <div className="mt-1 text-[13px] text-soft">
              {history.lastAt ? `${history.runs} cleanup${history.runs === 1 ? '' : 's'} · last on ${formatDate(history.lastAt)}` : 'No cleanups yet'}
            </div>
          </Glass>

          <Glass className="flex flex-col p-5">
            <div className="text-xs font-semibold tracking-[0.1em] text-soft uppercase">Access</div>
            {info?.isAdmin ? (
              <>
                <div className="mt-2 flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={20} className="text-ok" aria-hidden="true" /> Administrator</div>
                <div className="mt-1 text-[13px] text-soft">Full access to system caches.</div>
              </>
            ) : (
              <>
                <div className="mt-2 flex items-center gap-2 text-lg font-semibold"><ShieldAlert size={20} className="text-amber" aria-hidden="true" /> Limited</div>
                <div className="mt-1 text-[13px] text-soft">Protected system folders are skipped.</div>
                <Button className="mt-3 self-start" onClick={elevate} disabled={busy || elevating || !isDesktop}>
                  {elevating ? 'Waiting for Windows…' : 'Restart as administrator'}
                </Button>
              </>
            )}
          </Glass>
        </div>

        <Glass className="p-5">
          <div className="mb-3 text-xs font-semibold tracking-[0.1em] text-soft uppercase">Drives</div>
          <ul className="flex flex-col gap-3.5">
            {(info?.drives ?? []).map((d, i) => {
              const used = d.size > 0 ? 1 - d.free / d.size : 0
              return (
                <li key={d.root} className="grid grid-cols-1 items-center gap-1.5 text-sm sm:grid-cols-[150px_1fr_190px] sm:gap-4">
                  <span className="truncate font-semibold">{d.root} <span className="font-normal text-soft">{d.label || 'Local Disk'}</span></span>
                  <span className="h-2 overflow-hidden rounded-full bg-ink/[0.08]">
                    <motion.span
                      className={cn('block h-full rounded-full', used > 0.9 ? 'bg-gradient-to-r from-[#ff9d4d] to-danger' : 'bg-gradient-to-r from-bolt-light to-bolt-deep')}
                      initial={{ width: 0 }} animate={{ width: `${Math.max(2, used * 100)}%` }}
                      transition={{ duration: 1, ease: EASE, delay: 0.15 + i * 0.08 }}
                    />
                  </span>
                  <span className="text-[13px] text-soft tabular-nums sm:text-right">{formatBytes(d.free)} free of {formatBytes(d.size)}</span>
                </li>
              )
            })}
            {info && info.drives.length === 0 && <li className="text-[13px] text-soft">No fixed drives found.</li>}
          </ul>
          {layout && (
            <p className="mt-4 border-t border-line pt-3 text-[13px] text-soft">
              Detected on this PC: Windows at <span className="font-mono text-xs text-ink">{layout.windows}</span>,{' '}
              {layout.profiles.length} user profile{layout.profiles.length === 1 ? '' : 's'} and {layout.drives.length} fixed drive{layout.drives.length === 1 ? '' : 's'}.
            </p>
          )}
        </Glass>

        <Glass className="p-5 text-[13px] leading-relaxed text-soft">
          <div className="mb-2 text-xs font-semibold tracking-[0.1em] uppercase">What Sweep never touches</div>
          System32, WinSxS, Program Files and your Documents, Pictures, Videos and Music folders are hard-blocked.
          Browser bookmarks, passwords, cookies and history are kept, along with editor settings, sign-ins and extensions.
          Network and removable drives are ignored, and files that are in use are skipped.
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={addShortcut}><MonitorDown size={15} aria-hidden="true" /> Add desktop shortcut</Button>
            <Button onClick={() => logPath && onOpenLog(logPath)} disabled={!logPath}>
              <FileText size={15} aria-hidden="true" /> {logPath ? 'View last log' : 'No log yet'}
            </Button>
            {shortcut && <span role="status" className="text-[13px] text-ink">{shortcut}</span>}
          </div>
        </Glass>

        <p className="pb-1 text-center text-xs text-soft">© {new Date().getFullYear()} Reverb Solution. Open source under the MIT License.</p>
      </motion.div>
    </div>
  )
}
