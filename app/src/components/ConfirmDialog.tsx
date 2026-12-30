import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { TriangleAlert, Zap } from 'lucide-react'
import { CATEGORIES } from '../lib/categories'
import { formatBytes } from '../lib/format'
import type { Cleaner } from '../lib/useCleaner'
import { Bolt, Button, EASE } from './ui'

export function ConfirmDialog({ cleaner, onClose }: { cleaner: Cleaner; onClose: () => void }) {
  const { state, reclaimable } = cleaner
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const picked = CATEGORIES.filter((c) => state.enabled[c.key])
  const warnings = [
    state.options.includeNodeModules && 'node_modules folders will be deleted. Projects need a reinstall afterwards.',
    state.options.includeAIHistory && state.enabled.ai && 'AI chat history will be deleted permanently. Cursor will ask you to sign in again.',
    state.options.includeDownloads && (state.enabled.browsers || state.enabled.devtools) && 'Downloaded AI models and test browsers will be removed. They download again when needed.',
    state.options.componentCleanup && state.enabled.update && 'Old Windows update files will be removed. Installed updates can no longer be uninstalled. This can take over ten minutes.',
    state.options.disableHibernation && state.enabled.system && 'Hibernation will be turned off. Hibernate and Fast Startup stop working until you turn it back on.',
    state.enabled.docker && 'Docker: unused images, stopped containers and unused volumes will be pruned.',
    state.enabled.recycle && 'The Recycle Bin will be emptied. Those files cannot be restored.',
    state.info && !state.info.isAdmin && 'Not running as administrator: protected system folders will be skipped.',
  ].filter(Boolean) as string[]

  return (
    <div
      className="absolute inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* Beside the panel, not around it: a fading parent would switch off the panel's blur. */}
      <motion.div
        aria-hidden="true" className="pointer-events-none absolute inset-0 bg-scrim"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}
      />
      <motion.div
        role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body"
        initial={{ opacity: 0, y: 26, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.15 } }}
        transition={{ type: 'spring', stiffness: 340, damping: 28 }}
        className="relative max-h-full w-full max-w-[440px] overflow-y-auto rounded-[28px] border frost-deep border-edge bg-surface p-5 shadow-dialog sm:p-7"
      >
        <span className="inline-block" style={{ filter: 'drop-shadow(0 5px 12px rgb(245 168 0 / 0.55))' }}><Bolt size={40} /></span>
        <h2 id="confirm-title" className="mt-3 text-2xl font-semibold tracking-tight">{reclaimable > 0 ? `Clean ${formatBytes(reclaimable)}?` : 'Start cleaning?'}</h2>
        <p id="confirm-body" className="mt-1.5 text-[15px] text-soft">
          Files in {picked.length} categor{picked.length === 1 ? 'y' : 'ies'} will be permanently deleted. This cannot be undone.
        </p>

        <ul className="mt-4 flex max-h-[150px] flex-col overflow-y-auto rounded-2xl bg-ink/[0.04] p-1.5">
          {picked.map(({ key, title, icon: Icon }, i) => (
            <motion.li
              key={key}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.03, ease: EASE }}
              className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-sm"
            >
              <span className="flex items-center gap-2.5 text-ink"><Icon size={15} className="text-tile-ink" aria-hidden="true" />{title}</span>
              <span className="font-mono text-xs text-soft">{formatBytes(state.scanTotals[key] ?? 0)}</span>
            </motion.li>
          ))}
        </ul>

        {warnings.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5 rounded-2xl bg-warn p-3 text-[13px] leading-snug text-amber">
            {warnings.map((w) => (
              <li key={w} className="flex gap-2"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{w}</li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button ref={cancelRef} onClick={onClose} className="h-11">Cancel</Button>
          <Button variant="primary" className="h-11 px-6" onClick={() => { onClose(); void cleaner.clean() }}>
            <Zap size={16} fill="currentColor" strokeWidth={0} aria-hidden="true" /> Clean Now
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
