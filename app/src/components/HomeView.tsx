import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, Info, RotateCw, ScanSearch, Square, TriangleAlert, X, Zap } from 'lucide-react'
import { CATEGORIES, categoryOf } from '../lib/categories'
import { formatBytes, formatDuration } from '../lib/format'
import { sfx } from '../lib/sound'
import type { Cleaner, Stage } from '../lib/useCleaner'
import { BoltButton, Headline, type Word } from './fx'
import { Ring } from './Ring'
import { Button, EASE, Toggle, cn } from './ui'


const RING = 340

/**
 * Fits the home screen to whatever size the window is: side by side when
 * the pane is wide, stacked when it is narrow, with the gauge scaled to the
 * room that is left.
 */
function useFit() {
  const ref = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ row: true, scale: 1 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const row = w >= 760 && h >= 400
      const raw = row
        ? Math.min(1, (w - 484) / RING, (h - 40) / RING)
        // stacked: leave room for the headline (which scales with the window), text and button
        : Math.min(1, (w - 40) / RING, (h - 250 - Math.min(40, Math.max(24, window.innerWidth * 0.056)) * 3.6) / RING)
      const next = { row, scale: Math.max(0.36, Math.round(raw * 50) / 50) }
      setFit((prev) => (prev.row === next.row && prev.scale === next.scale ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, fit] as const
}

export function HomeView({ cleaner, onAskClean, onOpenLog }: { cleaner: Cleaner; onAskClean: () => void; onOpenLog: (path: string) => void }) {
  const { state, busy, running, reclaimable, unsized, liveTotal, skipped, enabledCount, runProgress } = cleaner
  const { stage, result, notice, info } = state
  const [details, setDetails] = useState(false)
  const [fitRef, fit] = useFit()

  const freeTotal = (info?.drives ?? []).reduce((a, d) => a + d.free, 0)
  const bytes =
    stage === 'idle' ? freeTotal
    : stage === 'scanned' ? reclaimable
    : stage === 'done' ? result?.freed ?? 0
    : liveTotal
  const ringProgress =
    stage === 'idle' ? 0
    : stage === 'scanned' ? 0.4
    : stage === 'done' ? 1
    : 0.04 + 0.96 * runProgress

  const checked = Object.values(state.sections).reduce((a, s) => a + s.items, 0)
  const where = running ? categoryOf(running).title.toLowerCase() : 'your PC'
  const empty = stage === 'scanned' && reclaimable <= 0 && !unsized

  const copy: Record<Stage, { title: Word[]; body: string }> = {
    idle: { title: [['Free'], ['up'], ['space,'], 'br', ['boost', true], ['performance']], body: 'Clean junk files, caches and more.' },
    scanning: { title: [['Looking'], ['for'], 'br', ['junk', true], ['files']], body: `Checking ${where}. Nothing is deleted yet.` },
    scanned: empty
      ? { title: [['Already'], 'br', ['spotless', true]], body: 'Nothing worth cleaning right now.' }
      : { title: [['Free'], ['up'], ['space,'], 'br', ['boost', true], ['performance']], body: reclaimable > 0 ? 'Clean junk files, caches and more.' : 'Old Windows update files can be cleaned. Their size is only known afterwards.' },
    cleaning: { title: [['Clearing'], ['out'], 'br', ['the'], ['clutter', true]], body: `Cleaning ${where}. Files in use are skipped.` },
    done: {
      title: [['All'], ['clean,'], 'br', ['lightning', true], ['fast']],
      body: `Done in ${formatDuration(result?.seconds ?? 0)}.${skipped > 0 ? ` ${skipped} item${skipped === 1 ? '' : 's'} in use ${skipped === 1 ? 'was' : 'were'} skipped.` : ''}`,
    },
  }
  const c = copy[stage]

  return (
    <div
      ref={fitRef}
      className={cn(
        'relative flex h-full items-center justify-center overflow-x-hidden overflow-y-auto',
        fit.row ? 'gap-9 px-8 pt-4' : 'flex-col gap-3 px-5 pt-11 pb-3 text-center',
      )}
    >
      <div className="shrink-0" style={{ zoom: fit.scale }}>
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, ease: EASE }}>
          <Ring stage={stage} progress={ringProgress} bytes={bytes} />
        </motion.div>
      </div>

      <div className={cn('shrink-0', fit.row ? 'w-[384px]' : 'w-full max-w-[420px]')}>
        <AnimatePresence mode="wait">
          <motion.div
            key={stage + (empty ? '-empty' : '')}
            initial={{ opacity: 0, x: 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14, transition: { duration: 0.14 } }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <Headline id={stage + (empty ? '-empty' : '')} words={c.title} />
            <p className={cn('text-[clamp(14px,2.7vw,19px)] text-soft', fit.row ? 'mt-4' : 'mt-2')}>{c.body}</p>
          </motion.div>
        </AnimatePresence>

        <div className={cn('flex items-center gap-3', fit.row ? 'mt-9' : 'mt-4 justify-center')}>
          {stage === 'idle' && (
            <BoltButton onClick={cleaner.scan} disabled={enabledCount === 0}>
              <ScanSearch size={22} className="cta-icon" aria-hidden="true" /> Scan Now <ArrowRight size={20} strokeWidth={1.75} className="cta-arrow opacity-70" aria-hidden="true" />
            </BoltButton>
          )}
          {busy && (
            <Button size="lg" onClick={cleaner.cancel}>
              <Square size={15} fill="currentColor" aria-hidden="true" /> {stage === 'cleaning' ? 'Stop' : 'Cancel'}
            </Button>
          )}
          {stage === 'scanned' && !empty && (
            <BoltButton onClick={onAskClean}>
              <Zap size={23} fill="currentColor" strokeWidth={0} className="cta-icon" aria-hidden="true" /> Clean Now <ArrowRight size={20} strokeWidth={1.75} className="cta-arrow opacity-70" aria-hidden="true" />
            </BoltButton>
          )}
          {(stage === 'done' || empty) && (
            <BoltButton onClick={cleaner.scan}>
              <RotateCw size={20} className="cta-icon" aria-hidden="true" /> Scan Again
            </BoltButton>
          )}
        </div>

        <div className={cn('flex min-h-6 flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-soft', fit.row ? 'mt-5' : 'mt-3 justify-center')}>
          {(stage === 'scanned' || stage === 'done') && (
            <LinkButton onClick={() => setDetails(true)}>{stage === 'done' ? 'See what was removed' : 'Review what was found'}</LinkButton>
          )}
          {stage === 'scanned' && !empty && <LinkButton onClick={cleaner.scan}>Rescan</LinkButton>}
          {stage === 'done' && result?.logPath && <LinkButton onClick={() => onOpenLog(result.logPath)}>View log</LinkButton>}
          {stage === 'idle' && enabledCount === 0 && <span className="text-amber">Turn on at least one category in Settings.</span>}
          {busy && (
            <div className={cn('flex min-w-0 max-w-full flex-col gap-1', !fit.row && 'items-center')}>
              <Activity files={checked} since={state.startedAt} />
              {fit.row && <span className="max-w-full truncate font-mono text-xs text-dim">{state.currentLine}</span>}
            </div>
          )}
        </div>

        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
              role={notice.kind === 'error' ? 'alert' : 'status'}
              className={cn(
                'mt-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-[13px]',
                notice.kind === 'error' ? 'border-danger/25 bg-danger/10 text-danger' : 'border-white/80 bg-white/60 text-soft',
              )}
            >
              {notice.kind === 'error' ? <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
              <span className="selectable min-w-0 flex-1 break-words">{notice.text}</span>
              <button aria-label="Dismiss" onClick={cleaner.dismissNotice} className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"><X size={14} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {details && <Details key="details" cleaner={cleaner} onClose={() => setDetails(false)} onAskClean={() => { setDetails(false); onAskClean() }} />}
      </AnimatePresence>
    </div>
  )
}

/** Files seen and time spent: proof of life while one big folder is worked through. */
function Activity({ files, since }: { files: number; since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <span className="text-xs font-medium tabular-nums text-soft">
      {files.toLocaleString()} {files === 1 ? 'file' : 'files'} · {formatDuration(seconds)}
    </span>
  )
}

function LinkButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={() => { sfx.tap(); onClick() }}
      className="rounded underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink hover:decoration-bolt-deep"
    >
      {children}
    </button>
  )
}

/* -------------------------------------------------- details side sheet */

function Details({ cleaner, onClose, onAskClean }: { cleaner: Cleaner; onClose: () => void; onAskClean: () => void }) {
  const { state, reclaimable, unsized } = cleaner
  const done = state.stage === 'done'
  const amount = (key: (typeof CATEGORIES)[number]['key']) => (done ? cleaner.live[key] : state.scanTotals[key])
  const max = Math.max(1, ...CATEGORIES.map((c) => amount(c.key) ?? 0))

  return (
    <>
      <motion.div
        className="absolute inset-0 z-30 bg-ink/20"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog" aria-label={done ? 'What was removed' : 'What was found'}
        className="glass absolute top-12 right-3 bottom-3 z-40 flex w-[min(400px,calc(100%-24px))] flex-col rounded-[28px] text-left"
        style={{ background: 'linear-gradient(140deg, rgb(255 255 255 / 0.95), rgb(249 249 253 / 0.9))' }}
        initial={{ x: 430, opacity: 0.6 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 430, opacity: 0, transition: { duration: 0.2 } }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      >
        <header className="flex items-center justify-between px-6 pt-6 pb-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{done ? 'What was removed' : 'What was found'}</h2>
            <p className="mt-0.5 text-sm text-soft">{done ? `${formatBytes(state.result?.freed ?? 0)} freed in total` : 'Switch off anything you want to keep.'}</p>
          </div>
          <button aria-label="Close" onClick={onClose} className="flex size-9 items-center justify-center rounded-full text-soft transition-colors hover:bg-ink/10 hover:text-ink"><X size={18} /></button>
        </header>

        <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          {CATEGORIES.map(({ key, title, icon: Icon, caution }, i) => {
            const on = state.enabled[key]
            const value = amount(key)
            return (
              <motion.li
                key={key}
                initial={{ opacity: 0, x: 16 }} animate={{ opacity: on ? 1 : 0.5, x: 0 }}
                transition={{ delay: 0.05 + i * 0.035, duration: 0.35, ease: EASE }}
                className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-white/70"
              >
                <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', on ? 'bg-[#fff1bd] text-[#a86e00]' : 'bg-ink/[0.06] text-dim')}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{title}</span>
                    <span className="shrink-0 font-mono text-xs text-soft">{on && value !== undefined ? formatBytes(value) : on ? 'not scanned' : 'off'}</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/[0.07]">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-bolt-light to-bolt-deep"
                      initial={{ width: 0 }}
                      animate={{ width: on && value ? `${Math.max(2, (value / max) * 100)}%` : 0 }}
                      transition={{ duration: 0.8, ease: EASE, delay: 0.1 + i * 0.035 }}
                    />
                  </div>
                  {caution && on && <div className="mt-1 text-[11px] font-medium text-amber">{caution}</div>}
                </div>
                {!done && <Toggle checked={on} onChange={() => cleaner.toggle(key)} label={`Include ${title}`} />}
                {done && on && <Check size={16} strokeWidth={3} className="shrink-0 text-ok" aria-hidden="true" />}
              </motion.li>
            )
          })}
        </ul>

        {!done && (
          <footer className="flex items-center justify-between border-t border-line px-6 py-4">
            <div>
              <div className="text-xs text-soft">Selected</div>
              <div className="text-lg font-semibold tabular-nums">{formatBytes(reclaimable)}</div>
            </div>
            <Button variant="primary" onClick={onAskClean} disabled={(reclaimable <= 0 && !unsized) || state.stage !== 'scanned'} className="h-11 px-6">
              <Zap size={16} fill="currentColor" strokeWidth={0} aria-hidden="true" /> Clean Now
            </Button>
          </footer>
        )}
      </motion.aside>
    </>
  )
}
