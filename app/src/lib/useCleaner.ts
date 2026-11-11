import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { bridge } from './bridge'
import { CATEGORIES, PHASE_KEYS } from './categories'
import type { DriveDelta, Layout, LogLevel, PhaseKey, RunEvent, SysInfo } from './types'

export type Stage = 'idle' | 'scanning' | 'scanned' | 'cleaning' | 'done'
export type PhaseStatus = 'idle' | 'queued' | 'running' | 'done'

export interface SectionStat { phase: PhaseKey; section: string; bytes: number; items: number; errors: number }
export interface LogLine { id: number; level: LogLevel; msg: string }
export interface RunResult { freed: number; seconds: number; logPath: string; drives: DriveDelta[] }
export interface History { lifetime: number; runs: number; lastAt: number | null; lastFreed: number }

export interface Options {
  includeNodeModules: boolean
  includeAIHistory: boolean
  verbose: boolean
  scanPaths: string[]
  sound: boolean
  autoScan: boolean
}

interface State {
  stage: Stage
  enabled: Record<PhaseKey, boolean>
  options: Options
  sections: Record<string, SectionStat>
  /** Per-category totals from the last scan (kept while cleaning). */
  scanTotals: Partial<Record<PhaseKey, number>>
  status: Record<PhaseKey, PhaseStatus>
  progress: { index: number; total: number }
  currentLine: string
  logs: LogLine[]
  logSeq: number
  logPath: string | null
  layout: Layout | null
  pending: RunResult | null
  pendingDry: boolean
  result: RunResult | null
  notice: { kind: 'error' | 'info'; text: string } | null
  info: SysInfo | null
  history: History
}

type Action =
  | { type: 'events'; events: RunEvent[] }
  | { type: 'runStart'; dryRun: boolean }
  | { type: 'runFailed'; error: string }
  | { type: 'toggle'; key: PhaseKey }
  | { type: 'option'; patch: Partial<Options> }
  | { type: 'info'; info: SysInfo }
  | { type: 'history'; history: History }
  | { type: 'reset' }
  | { type: 'dismissNotice' }
  | { type: 'clearLogs' }

const MAX_LOGS = 800
const HISTORY_KEY = 'sweep.history.v1'
const PREFS_KEY = 'sweep.prefs.v1'

const blankStatus = () =>
  Object.fromEntries(PHASE_KEYS.map((k) => [k, 'idle'])) as Record<PhaseKey, PhaseStatus>

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch { return fallback }
}
function saveJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ }
}

function init(): State {
  const defaults = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.defaultOn])) as Record<PhaseKey, boolean>
  const baseOptions: Options = { includeNodeModules: false, includeAIHistory: false, verbose: false, scanPaths: [], sound: true, autoScan: true }
  const prefs = loadJson<{ enabled: Record<PhaseKey, boolean>; options: Options }>(PREFS_KEY, {
    enabled: defaults,
    options: baseOptions,
  })
  return {
    stage: 'idle',
    enabled: { ...defaults, ...prefs.enabled },
    // Destructive extras never persist as "on" across launches.
    options: { ...baseOptions, ...prefs.options, includeNodeModules: false, includeAIHistory: false },
    sections: {},
    scanTotals: {},
    status: blankStatus(),
    progress: { index: 0, total: 0 },
    currentLine: '',
    logs: [],
    logSeq: 0,
    logPath: null,
    layout: null,
    pending: null,
    pendingDry: false,
    result: null,
    notice: null,
    info: null,
    history: loadJson<History>(HISTORY_KEY, { lifetime: 0, runs: 0, lastAt: null, lastFreed: 0 }),
  }
}

function totalsByPhase(sections: Record<string, SectionStat>) {
  const out: Partial<Record<PhaseKey, number>> = {}
  for (const s of Object.values(sections)) out[s.phase] = (out[s.phase] ?? 0) + s.bytes
  return out
}

function applyEvent(s: State, e: RunEvent): State {
  switch (e.t) {
    case 'start':
      return { ...s, logPath: e.logPath, layout: e.layout ?? s.layout }
    case 'phase':
      return { ...s, status: { ...s.status, [e.phase]: 'running' }, progress: { index: e.index - 1, total: e.total } }
    case 'phaseDone':
      return { ...s, status: { ...s.status, [e.phase]: 'done' }, progress: { index: e.index, total: e.total } }
    case 'section':
      return { ...s, currentLine: e.title }
    case 'log': {
      const logs = s.logs.length >= MAX_LOGS ? s.logs.slice(-MAX_LOGS + 1) : s.logs.slice()
      logs.push({ id: s.logSeq, level: e.level, msg: e.msg })
      return { ...s, logs, logSeq: s.logSeq + 1, currentLine: e.level === 'DEBUG' ? s.currentLine : e.msg.trim() }
    }
    case 'stat':
      return {
        ...s,
        sections: {
          ...s.sections,
          [`${e.phase}:${e.section}`]: { phase: e.phase, section: e.section, bytes: e.bytes, items: e.items, errors: e.errors },
        },
      }
    case 'done':
      return { ...s, pendingDry: e.dryRun, pending: { freed: e.freed, seconds: e.seconds, logPath: e.logPath, drives: e.drives } }
    case 'exit': {
      if (s.stage !== 'scanning' && s.stage !== 'cleaning') return s
      const base = { ...s, status: blankStatus(), currentLine: '', pending: null }
      if (e.cancelled) {
        return { ...base, stage: 'idle', sections: {}, scanTotals: {}, notice: { kind: 'info', text: s.stage === 'cleaning' ? 'Cleanup stopped. Anything already removed stays removed.' : 'Scan cancelled.' } }
      }
      if (!s.pending) {
        return { ...base, stage: 'idle', sections: {}, scanTotals: {}, notice: { kind: 'error', text: e.error || 'The cleanup process ended unexpectedly.' } }
      }
      if (s.pendingDry) {
        return { ...base, stage: 'scanned', scanTotals: totalsByPhase(s.sections), result: null }
      }
      return { ...base, stage: 'done', result: s.pending }
    }
  }
}

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'events':
      return a.events.reduce(applyEvent, s)
    case 'runStart': {
      const status = blankStatus()
      for (const k of PHASE_KEYS) if (s.enabled[k]) status[k] = 'queued'
      return {
        ...s,
        stage: a.dryRun ? 'scanning' : 'cleaning',
        sections: {},
        scanTotals: a.dryRun ? {} : s.scanTotals,
        status,
        progress: { index: 0, total: PHASE_KEYS.filter((k) => s.enabled[k]).length },
        currentLine: 'Starting…',
        logs: [],
        pending: null,
        result: null,
        notice: null,
      }
    }
    case 'runFailed':
      return { ...s, stage: 'idle', status: blankStatus(), notice: { kind: 'error', text: a.error } }
    case 'toggle': {
      if (s.stage === 'scanning' || s.stage === 'cleaning') return s
      const on = !s.enabled[a.key]
      const enabled = { ...s.enabled, [a.key]: on }
      // Switching on something the scan didn't cover means the numbers are stale.
      const stale = s.stage === 'scanned' && on && s.scanTotals[a.key] === undefined
      const next = { ...s, enabled }
      return stale || s.stage === 'done' ? { ...next, stage: 'idle', sections: {}, scanTotals: {}, result: null } : next
    }
    case 'option': {
      const options = { ...s.options, ...a.patch }
      const affectsScan = 'includeNodeModules' in a.patch || 'includeAIHistory' in a.patch || 'scanPaths' in a.patch
      if (affectsScan && (s.stage === 'scanned' || s.stage === 'done')) {
        return { ...s, options, stage: 'idle', sections: {}, scanTotals: {}, result: null }
      }
      return { ...s, options }
    }
    case 'info':
      return { ...s, info: a.info }
    case 'history':
      return { ...s, history: a.history }
    case 'reset':
      return { ...s, stage: 'idle', sections: {}, scanTotals: {}, result: null, notice: null, status: blankStatus() }
    case 'dismissNotice':
      return { ...s, notice: null }
    case 'clearLogs':
      return { ...s, logs: [] }
  }
}

export function useCleaner() {
  const [state, dispatch] = useReducer(reducer, undefined, init)
  const queue = useRef<RunEvent[]>([])
  const recorded = useRef<RunResult | null>(null)

  const refreshInfo = useCallback(() => {
    bridge.info().then((info) => dispatch({ type: 'info', info })).catch(() => {})
  }, [])

  // Batch the event stream so a chatty run can't thrash React.
  useEffect(() => {
    const flush = () => {
      if (!queue.current.length) return
      const events = queue.current
      queue.current = []
      dispatch({ type: 'events', events })
    }
    const id = window.setInterval(flush, 90)
    const off = bridge.onEvent((e) => { queue.current.push(e) })
    refreshInfo()
    return () => { window.clearInterval(id); off() }
  }, [refreshInfo])

  useEffect(() => {
    saveJson(PREFS_KEY, { enabled: state.enabled, options: { ...state.options, includeNodeModules: false, includeAIHistory: false } })
  }, [state.enabled, state.options])

  // Record a finished cleanup once, then refresh the drive gauges.
  useEffect(() => {
    if (state.stage !== 'done' || !state.result || recorded.current === state.result) return
    recorded.current = state.result
    const history: History = {
      lifetime: state.history.lifetime + state.result.freed,
      runs: state.history.runs + 1,
      lastAt: Date.now(),
      lastFreed: state.result.freed,
    }
    saveJson(HISTORY_KEY, history)
    dispatch({ type: 'history', history })
    refreshInfo()
  }, [state.stage, state.result, state.history, refreshInfo])

  const run = useCallback(async (dryRun: boolean) => {
    dispatch({ type: 'runStart', dryRun })
    const res = await bridge.start({
      dryRun,
      verbose: state.options.verbose,
      includeNodeModules: state.options.includeNodeModules,
      includeAIHistory: state.options.includeAIHistory,
      skip: PHASE_KEYS.filter((k) => !state.enabled[k]),
      scanPaths: state.options.scanPaths,
    })
    if (!res.ok) dispatch({ type: 'runFailed', error: res.error ?? 'Could not start the cleanup.' })
  }, [state.enabled, state.options])

  const derived = useMemo(() => {
    const live = totalsByPhase(state.sections)
    const liveTotal = Object.values(live).reduce((a, b) => a + (b ?? 0), 0)
    const reclaimable = PHASE_KEYS.reduce((sum, k) => sum + (state.enabled[k] ? state.scanTotals[k] ?? 0 : 0), 0)
    const skipped = Object.values(state.sections).reduce((a, s) => a + s.errors, 0)
    const enabledCount = PHASE_KEYS.filter((k) => state.enabled[k]).length
    const busy = state.stage === 'scanning' || state.stage === 'cleaning'
    const running = PHASE_KEYS.find((k) => state.status[k] === 'running') ?? null
    return { live, liveTotal, reclaimable, skipped, enabledCount, busy, running }
  }, [state.sections, state.enabled, state.scanTotals, state.stage, state.status])

  return {
    state,
    ...derived,
    scan: () => run(true),
    clean: () => run(false),
    cancel: () => { void bridge.cancel() },
    toggle: (key: PhaseKey) => dispatch({ type: 'toggle', key }),
    setOption: (patch: Partial<Options>) => dispatch({ type: 'option', patch }),
    reset: () => dispatch({ type: 'reset' }),
    dismissNotice: () => dispatch({ type: 'dismissNotice' }),
    clearLogs: () => dispatch({ type: 'clearLogs' }),
    refreshInfo,
  }
}

export type Cleaner = ReturnType<typeof useCleaner>
