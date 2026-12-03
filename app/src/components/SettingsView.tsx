import { AnimatePresence, motion } from 'motion/react'
import { Boxes, FolderPlus, FolderSearch, HardDriveDownload, MessageSquareX, Moon, PackageMinus, Radar, RefreshCw, ScrollText, Volume2, X, type LucideIcon } from 'lucide-react'
import { bridge } from '../lib/bridge'
import { CATEGORIES } from '../lib/categories'
import type { Cleaner } from '../lib/useCleaner'
import type { Updater } from '../lib/useUpdater'
import { UpdateCard } from './UpdateCard'
import { Button, EASE, Glass, Toggle, cn } from './ui'

export function SettingsView({ cleaner, updater }: { cleaner: Cleaner; updater: Updater }) {
  const { state, busy, setOption } = cleaner
  const o = state.options

  const addFolders = async () => {
    const picked = await bridge.pickFolders()
    if (picked.length) setOption({ scanPaths: Array.from(new Set([...o.scanPaths, ...picked])) })
  }

  return (
    <div className="h-full overflow-y-auto px-4 pt-12 pb-6 sm:px-10 sm:pb-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}
        className="mx-auto flex max-w-[720px] flex-col gap-5"
      >
        <h1 className="text-[clamp(24px,5vw,30px)] font-semibold tracking-tight">Settings</h1>

        <Section title="What to clean">
          {CATEGORIES.map((c) => (
            <Row key={c.key} icon={c.icon} title={c.title} desc={c.desc} note={c.caution}
              checked={state.enabled[c.key]} disabled={busy} onChange={() => cleaner.toggle(c.key)} />
          ))}
        </Section>

        <Section title="Deep clean">
          <Row icon={Boxes} danger title="Remove node_modules folders"
            desc="Deletes every node_modules in your projects. You will need to reinstall dependencies afterwards."
            checked={o.includeNodeModules} disabled={busy} onChange={() => setOption({ includeNodeModules: !o.includeNodeModules })} />
          <Row icon={MessageSquareX} danger title="Delete AI chat history"
            desc="Removes OpenCode sessions, Claude Code transcripts and Cursor chats (Cursor will ask you to sign in again). Frees a lot of space, but cannot be undone."
            checked={o.includeAIHistory} disabled={busy} onChange={() => setOption({ includeAIHistory: !o.includeAIHistory })} />
          <Row icon={HardDriveDownload} title="Remove downloaded models and test browsers"
            desc="Chrome's on-device AI model, the Hugging Face cache and Playwright or Puppeteer browsers. They download again when something needs them."
            checked={o.includeDownloads} disabled={busy} onChange={() => setOption({ includeDownloads: !o.includeDownloads })} />
          <Row icon={PackageMinus} title="Clean up old Windows update files"
            desc="Runs Windows' own component cleanup. Installed updates can no longer be uninstalled. Adds a minute or two to the scan and can take over ten minutes to clean."
            checked={o.componentCleanup} disabled={busy} onChange={() => setOption({ componentCleanup: !o.componentCleanup })} />
          <Row icon={Moon} title="Turn off hibernation"
            desc="Deletes the hibernation file, usually several GB. Hibernate and Fast Startup stop working; sleep still works. Stays off until you run powercfg /hibernate on."
            checked={o.disableHibernation} disabled={busy} onChange={() => setOption({ disableHibernation: !o.disableHibernation })} />
        </Section>

        <Section title="Project folders">
          <div className="flex flex-wrap items-center gap-4 p-4">
            <Tile icon={FolderSearch} />
            <p className="min-w-[180px] flex-1 text-[13px] leading-relaxed text-soft">
              {o.scanPaths.length === 0
                ? 'Automatic: Desktop, Documents, Downloads and common code folders, plus top-level folders on other drives.'
                : 'Only these folders are searched for build leftovers.'}
            </p>
            <Button onClick={addFolders} disabled={busy}><FolderPlus size={15} aria-hidden="true" /> Add folder</Button>
          </div>
          <AnimatePresence initial={false}>
            {o.scanPaths.map((p) => (
              <motion.div
                key={p} layout
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 py-2 pr-3 pl-5">
                  <span className="truncate font-mono text-xs text-soft" title={p}>{p}</span>
                  <button aria-label={`Remove ${p}`} disabled={busy}
                    onClick={() => setOption({ scanPaths: o.scanPaths.filter((x) => x !== p) })}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-dim transition-colors hover:bg-ink/10 hover:text-ink">
                    <X size={14} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </Section>

        <Section title="Preferences">
          <Row icon={Volume2} title="Sound effects" desc="A spark on actions, a chime when a scan finishes and a thunderclap after a clean. No music."
            checked={o.sound} onChange={() => setOption({ sound: !o.sound })} />
          <Row icon={Radar} title="Scan when the app opens" desc="Starts a scan automatically on launch. Scanning never deletes anything."
            checked={o.autoScan} onChange={() => setOption({ autoScan: !o.autoScan })} />
          <Row icon={ScrollText} title="Detailed log" desc="Record every file and folder in the log file. Slower on very large cleanups."
            checked={o.verbose} disabled={busy} onChange={() => setOption({ verbose: !o.verbose })} />
        </Section>

        <Section title="Updates">
          <UpdateCard updater={updater} busy={busy} />
          <Row icon={RefreshCw} title="Check for updates automatically" desc="Looks for a new version each time Sweep opens. Nothing installs until you say so."
            checked={o.autoUpdate} onChange={() => setOption({ autoUpdate: !o.autoUpdate })} />
        </Section>
      </motion.div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-semibold tracking-[0.1em] text-soft uppercase">{title}</h2>
      <Glass className="divide-y divide-line">{children}</Glass>
    </section>
  )
}

function Tile({ icon: Icon, danger }: { icon: LucideIcon; danger?: boolean }) {
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', danger ? 'bg-danger/10 text-danger' : 'bg-[#fff1bd] text-[#a86e00]')}>
      <Icon size={18} aria-hidden="true" />
    </span>
  )
}

function Row({ icon, title, desc, note, checked, onChange, disabled, danger }: {
  icon: LucideIcon; title: string; desc: string; note?: string; checked: boolean; onChange: () => void; disabled?: boolean; danger?: boolean
}) {
  return (
    <div className="flex items-center gap-3 p-4 sm:gap-4">
      <Tile icon={icon} danger={danger} />
      <div className="min-w-0 flex-1">
        <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
          {title}
          {danger && <span className="rounded-full bg-danger/10 px-2 py-px text-[10px] font-semibold tracking-wide text-danger uppercase">Destructive</span>}
        </h3>
        <p className="mt-0.5 text-[13px] leading-relaxed text-soft">{desc}</p>
        {note && checked && <p className="mt-0.5 text-xs font-medium text-amber">{note}</p>}
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} label={title} />
    </div>
  )
}
