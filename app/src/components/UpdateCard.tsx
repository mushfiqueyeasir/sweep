import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownToLine, CircleAlert, CircleCheck, ExternalLink, RefreshCw, RotateCw, Sparkles, type LucideIcon } from 'lucide-react'
import type { UpdateStatus } from '../lib/types'
import type { Updater } from '../lib/useUpdater'
import { Button, EASE, cn } from './ui'

function checkedLabel(ts: number | null): string {
  if (!ts) return ''
  const mins = Math.round((Date.now() - ts) / 60000)
  if (mins < 1) return 'Checked just now.'
  if (mins < 60) return `Checked ${mins} minute${mins === 1 ? '' : 's'} ago.`
  return `Checked at ${new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`
}

const ICON: Record<UpdateStatus, LucideIcon> = {
  idle: RefreshCw,
  checking: RefreshCw,
  current: CircleCheck,
  available: Sparkles,
  downloading: ArrowDownToLine,
  ready: RotateCw,
  error: CircleAlert,
}

/**
 * The update row in Settings: says where things stand (up to date, new
 * version found, downloading, ready) and offers the one action that fits.
 */
export function UpdateCard({ updater, busy }: { updater: Updater; busy: boolean }) {
  const { state, installError } = updater
  const { status, mode, version, current, percent, notes } = state
  const portable = mode !== 'installed'
  const Icon = ICON[status]

  const title =
    status === 'checking' ? 'Checking for updates…'
    : status === 'current' ? 'Sweep is up to date'
    : status === 'available' ? `Version ${version} is available`
    : status === 'downloading' ? `Downloading version ${version}… ${percent}%`
    : status === 'ready' ? `Version ${version} is ready to install`
    : status === 'error' ? 'Could not check for updates'
    : 'Updates'

  const desc =
    status === 'checking' ? `You have version ${current}.`
    : status === 'current' ? `You have the latest version, ${current}. ${checkedLabel(state.checkedAt)}`
    : status === 'available'
      ? portable
        ? `You have ${current}. This is the portable build, so the new file opens in your browser: replace the old one with it.`
        : `You have ${current}. The update downloads in the background; your settings are kept.`
    : status === 'downloading' ? 'You can keep using Sweep while it downloads.'
    : status === 'ready'
      ? busy ? 'It will install as soon as the current scan or cleanup is finished.' : 'Sweep closes, updates and opens again. It takes a few seconds.'
    : status === 'error' ? state.error ?? 'Something went wrong.'
    : `You have version ${current || '…'}.`

  return (
    <div className="p-4" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <span className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          status === 'error' ? 'bg-danger/10 text-danger' : status === 'current' ? 'bg-ok/15 text-[#15803d]' : 'bg-[#fff1bd] text-[#a86e00]',
        )}>
          <Icon size={18} aria-hidden="true" className={status === 'checking' ? 'animate-spin' : undefined} />
        </span>
        <div className="min-w-[180px] flex-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="mt-0.5 text-[13px] leading-relaxed text-soft">{desc}</p>
        </div>

        {(status === 'idle' || status === 'current' || status === 'error') && (
          <Button onClick={updater.check}><RefreshCw size={15} aria-hidden="true" /> {status === 'error' ? 'Try again' : 'Check for updates'}</Button>
        )}
        {status === 'checking' && <Button disabled>Checking…</Button>}
        {status === 'available' && (
          <Button variant="primary" onClick={updater.download}>
            {portable ? <ExternalLink size={15} aria-hidden="true" /> : <ArrowDownToLine size={15} aria-hidden="true" />}
            {portable ? 'Get the new version' : 'Download update'}
          </Button>
        )}
        {status === 'ready' && (
          <Button variant="primary" onClick={updater.install} disabled={busy}><RotateCw size={15} aria-hidden="true" /> Restart and update</Button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {status === 'downloading' && (
          <motion.div
            key="bar" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div
              role="progressbar" aria-label="Update download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
              className="mt-4 h-2 overflow-hidden rounded-full bg-ink/[0.08]"
            >
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-bolt-light to-bolt-deep"
                animate={{ width: `${Math.max(3, percent)}%` }} transition={{ duration: 0.4, ease: EASE }}
              />
            </div>
          </motion.div>
        )}
        {(status === 'available' || status === 'ready') && notes && (
          <motion.div
            key="notes" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-4 rounded-2xl bg-ink/[0.04] p-3.5">
              <div className="mb-1 text-xs font-semibold tracking-[0.1em] text-soft uppercase">What's new</div>
              <p className="max-h-32 overflow-y-auto text-[13px] leading-relaxed whitespace-pre-line text-soft">{notes}</p>
              <button onClick={updater.openReleases} className="mt-2 inline-flex items-center gap-1.5 rounded text-[13px] font-semibold text-ink underline-offset-4 hover:underline">
                Full release notes <ExternalLink size={13} aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {installError && <p role="alert" className="mt-3 text-[13px] font-medium text-danger">{installError}</p>}
    </div>
  )
}
