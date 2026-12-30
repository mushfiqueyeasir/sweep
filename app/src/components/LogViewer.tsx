import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, Copy, ExternalLink, Search, X } from 'lucide-react'
import { bridge } from '../lib/bridge'
import { Button, cn } from './ui'

type Level = 'INFO' | 'WARN' | 'ERROR' | 'OK' | 'DEBUG' | 'SECTION'
interface Line { time: string; level: Level | null; msg: string }

const LINE = /^\[(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\] \[(INFO|WARN|ERROR|OK|DEBUG|SECTION)\] ?(.*)$/

const TONE: Record<Level, string> = {
  INFO: 'text-ink/80',
  OK: 'text-ok-ink',
  WARN: 'text-amber',
  ERROR: 'text-danger',
  DEBUG: 'text-dim',
  SECTION: 'font-semibold text-ink',
}

const FILTERS = [
  { key: 'all', label: 'Everything' },
  { key: 'issues', label: 'Warnings & errors' },
] as const
type Filter = (typeof FILTERS)[number]['key']

// Rendering tens of thousands of rows would stall the window; a verbose log
// shows its most recent part and the search narrows it from there.
const MAX_ROWS = 3000

function parse(text: string): Line[] {
  const out: Line[] = []
  for (const raw of text.split(/\r?\n/)) {
    if (!raw) continue
    const m = LINE.exec(raw)
    out.push(m ? { time: m[2], level: m[3] as Level, msg: m[4] } : { time: '', level: null, msg: raw })
  }
  return out
}

/** The run log, read from disk and shown inside the app. */
export function LogViewer({ path, onClose }: { path: string; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [copied, setCopied] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    bridge.readLog(path)
      .then((res) => {
        if (!live) return
        if (res.ok) { setText(res.text ?? ''); setTruncated(!!res.truncated) }
        else setError(res.error ?? 'Could not read the log.')
      })
      .catch(() => { if (live) setError('Could not read the log.') })
    return () => { live = false }
  }, [path])

  useEffect(() => {
    searchRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const lines = useMemo(() => (text === null ? [] : parse(text)), [text])
  const issues = useMemo(() => lines.filter((l) => l.level === 'WARN' || l.level === 'ERROR').length, [lines])
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return lines.filter((l) =>
      (filter === 'all' || l.level === 'WARN' || l.level === 'ERROR') &&
      (!q || l.msg.toLowerCase().includes(q)))
  }, [lines, query, filter])
  const rows = shown.length > MAX_ROWS ? shown.slice(-MAX_ROWS) : shown

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text ?? '')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch { /* clipboard unavailable */ }
  }

  const file = path.split(/[\\/]/).pop()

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
        role="dialog" aria-modal="true" aria-labelledby="log-title"
        initial={{ opacity: 0, y: 26, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.15 } }}
        transition={{ type: 'spring', stiffness: 340, damping: 30 }}
        className="no-drag relative flex h-full max-h-[640px] w-full max-w-[860px] flex-col overflow-hidden rounded-[28px] border frost-deep border-edge bg-surface shadow-dialog"
      >
        <header className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 sm:px-6">
          <div className="min-w-0">
            <h2 id="log-title" className="text-xl font-semibold tracking-tight">Cleanup log</h2>
            <p className="selectable mt-0.5 truncate font-mono text-xs text-soft" title={path}>{file}</p>
          </div>
          <button aria-label="Close" onClick={onClose} className="flex size-9 shrink-0 items-center justify-center rounded-full text-soft transition-colors hover:bg-ink/10 hover:text-ink"><X size={18} /></button>
        </header>

        <div className="flex flex-wrap items-center gap-2 px-5 pb-3 sm:px-6">
          <label className="flex h-10 min-w-[160px] flex-1 items-center gap-2 rounded-full bg-ink/[0.05] px-3.5 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-bolt-deep">
            <Search size={15} className="shrink-0 text-dim" aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the log"
              aria-label="Search the log"
              className="selectable h-full min-w-0 flex-1 bg-transparent outline-none focus-visible:outline-none placeholder:text-dim"
            />
          </label>
          <div role="group" aria-label="Show" className="flex h-10 items-center rounded-full bg-ink/[0.05] p-1 text-[13px] font-medium">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn('h-8 rounded-full px-3 whitespace-nowrap transition-colors', filter === f.key ? 'bg-thumb text-ink shadow-[0_1px_3px_rgb(0_0_0/0.15)]' : 'text-soft hover:text-ink')}
              >
                {f.label}{f.key === 'issues' && issues > 0 ? ` (${issues})` : ''}
              </button>
            ))}
          </div>
        </div>

        <div className="selectable mx-3 min-h-0 flex-1 overflow-auto rounded-2xl bg-ink/[0.04] py-2 font-mono text-xs leading-[1.7] sm:mx-4" tabIndex={0} aria-label="Log contents">
          {text === null && !error && <p className="px-4 py-6 text-center font-sans text-sm text-soft">Reading the log…</p>}
          {error && <p role="alert" className="px-4 py-6 text-center font-sans text-sm text-danger">{error}</p>}
          {text !== null && rows.length === 0 && (
            <p className="px-4 py-6 text-center font-sans text-sm text-soft">{lines.length === 0 ? 'The log is empty.' : 'Nothing in the log matches.'}</p>
          )}
          {rows.map((l, i) => (
            <div key={i} className={cn('flex gap-3 px-4 hover:bg-veil', l.level === 'SECTION' && i > 0 && 'mt-2')}>
              <span className="w-[58px] shrink-0 text-dim">{l.time}</span>
              <span className={cn('min-w-0 flex-1 break-words whitespace-pre-wrap', l.level ? TONE[l.level] : 'text-ink/80')}>
                {(l.level === 'WARN' || l.level === 'ERROR') && <span className="mr-1.5 font-semibold">{l.level}</span>}
                {l.msg}
              </span>
            </div>
          ))}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <span className="text-xs text-soft" role="status">
            {text !== null && (
              <>
                {rows.length.toLocaleString()} of {lines.length.toLocaleString()} lines
                {shown.length > MAX_ROWS ? ', latest shown' : ''}
                {truncated ? ' · long log, earlier part left out' : ''}
              </>
            )}
          </span>
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={() => void bridge.openPath(path)}><ExternalLink size={15} aria-hidden="true" /> Open file</Button>
            <Button onClick={copy} disabled={!text}>
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? 'Copied' : 'Copy all'}
            </Button>
          </div>
        </footer>
      </motion.div>
    </div>
  )
}
