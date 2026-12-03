import type { Bridge, PhaseKey, RunEvent, RunOptions, UpdateBridge, UpdateState } from './types'

// Inside Electron the preload script provides window.sweep. In a plain
// browser (vite dev / UI preview) we fall back to a simulated run so the
// interface can be exercised without touching the disk.
const GB = 1024 ** 3
const MB = 1024 ** 2

const DEMO: Record<PhaseKey, [string, number][]> = {
  system: [['Windows Temp', 2.4 * GB], ['Thumbnail Cache', 310 * MB], ['DirectX Shader Cache', 540 * MB], ['Windows Logs', 96 * MB]],
  update: [['Windows Update Cache', 1.7 * GB]],
  recycle: [['Recycle Bin', 820 * MB]],
  browsers: [['Chrome Cache', 1.1 * GB], ['Edge Cache', 460 * MB]],
  devtools: [['npm Cache', 3.2 * GB], ['NuGet Cache', 1.4 * GB], ['pip Cache', 380 * MB]],
  ai: [['Claude Desktop Cache', 640 * MB], ['VS Code Cache', 910 * MB], ['Cursor Cache', 520 * MB]],
  projects: [['Project: .next', 2.8 * GB], ['Project: dist', 730 * MB], ['Project: build', 410 * MB]],
  docker: [['Docker', 5.1 * GB]],
}

// Simulated updater for the browser preview: finds 9.9.9 and "downloads" it.
function createMockUpdater(): UpdateBridge {
  const listeners = new Set<(s: UpdateState) => void>()
  let state: UpdateState = { status: 'idle', mode: 'installed', current: '1.0.0', version: null, notes: null, percent: 0, checkedAt: null, error: null }
  const push = (patch: Partial<UpdateState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l(state)) }
  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
  return {
    state: async () => state,
    check: async () => {
      if (state.status === 'checking' || state.status === 'downloading' || state.status === 'ready') return state
      push({ status: 'checking', error: null })
      await wait(900)
      push({ status: 'available', version: '9.9.9', notes: '• Faster scanning on large drives\n• New update checker in Settings', checkedAt: Date.now() })
      return state
    },
    download: async () => {
      if (state.status !== 'available') return state
      for (let p = 0; p <= 100; p += 10) { push({ status: 'downloading', percent: p }); await wait(140) }
      push({ status: 'ready', percent: 100 })
      return state
    },
    install: async () => ({ ok: false, error: 'Installing works in the desktop app only.' }),
    openReleases: async () => true,
    onState: (cb) => { listeners.add(cb); return () => listeners.delete(cb) },
  }
}

function createMock(): Bridge {
  const listeners = new Set<(e: RunEvent) => void>()
  let timers: number[] = []
  const emit = (e: RunEvent) => listeners.forEach((l) => l(e))
  const clear = () => { timers.forEach((t) => window.clearTimeout(t)); timers = [] }

  return {
    minimize() {}, toggleMaximize() {}, close() {}, resizeStart() {}, resizeEnd() {},
    onWindowState: () => () => {},
    info: async () => ({
      isAdmin: false,
      version: '1.0.0',
      drives: [
        { root: 'C:', label: 'Windows', size: 476 * GB, free: 61 * GB },
        { root: 'D:', label: 'Work', size: 931 * GB, free: 402 * GB },
      ],
    }),
    elevate: async () => false,
    pickFolders: async () => ['D:\\Projects'],
    openPath: async () => true,
    readLog: async () => ({
      ok: true,
      truncated: false,
      text: [
        '[2026-11-11 10:14:02] [SECTION] System junk',
        '[2026-11-11 10:14:02] [INFO] Cleaning: C:\\Windows\\Temp  (2.4 GB)',
        '[2026-11-11 10:14:05] [DEBUG]   Locked/skip: C:\\Windows\\Temp\\wct41F2.tmp',
        '[2026-11-11 10:14:06] [OK] Windows Temp: freed 2.4 GB',
        '[2026-11-11 10:14:06] [SECTION] Browsers',
        '[2026-11-11 10:14:07] [INFO] Cleaning: C:\\Users\\dev\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache  (1.1 GB)',
        '[2026-11-11 10:14:09] [WARN] Partly removed (files in use): C:\\Users\\dev\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache',
        '[2026-11-11 10:14:10] [ERROR] Clear-RecycleBin failed: access denied',
        '[2026-11-11 10:14:11] [OK] Finished. Freed 18.3 GB in 74s',
      ].join('\n'),
    }),
    createShortcut: async () => ({ ok: false, error: 'Shortcuts are only available in the desktop app.' }),
    update: createMockUpdater(),
    start: async (opts: RunOptions) => {
      clear()
      const phases = (Object.keys(DEMO) as PhaseKey[]).filter((k) => !opts.skip.includes(k))
      let at = 150
      const later = (fn: () => void, gap: number) => { at += gap; timers.push(window.setTimeout(fn, at)) }
      let freed = 0
      later(() => emit({ t: 'start', dryRun: opts.dryRun, admin: false, phases, logPath: 'C:\\Temp\\WinCleanupLogs\\cleanup_demo.log' }), 0)
      phases.forEach((phase, i) => {
        later(() => emit({ t: 'phase', phase, index: i + 1, total: phases.length }), 260)
        DEMO[phase].forEach(([section, bytes], j) => {
          later(() => {
            emit({ t: 'progress', phase, frac: j / DEMO[phase].length })
            emit({ t: 'note', msg: `${opts.dryRun ? 'Scanning' : 'Cleaning'}: C:\\Users\\dev\\AppData\\Local\\${section.replace(/\W+/g, '')}` })
          }, 120)
          // running totals while the folder is walked, then the exact figure
          for (let step = 1; step <= 5; step++) {
            later(() => emit({ t: 'stat', live: true, phase, section, bytes: Math.round((bytes * step) / 6), items: step * 40, errors: 0 }), 100)
          }
          later(() => {
            freed += bytes
            emit({ t: 'stat', phase, section, bytes, items: Math.round(bytes / MB / 3), errors: section.includes('Chrome') ? 4 : 0 })
            emit({ t: 'log', level: 'INFO', msg: `${opts.dryRun ? 'Found' : 'Cleaned'}: ${section}` })
          }, 100)
        })
        later(() => emit({ t: 'phaseDone', phase, index: i + 1, total: phases.length }), 160)
      })
      later(() => emit({
        t: 'done', dryRun: opts.dryRun, freed, seconds: 74, logPath: 'C:\\Temp\\WinCleanupLogs\\cleanup_demo.log',
        drives: [
          { root: 'C:\\', before: 61 * GB, after: 61 * GB + (opts.dryRun ? 0 : freed * 0.8) },
          { root: 'D:\\', before: 402 * GB, after: 402 * GB + (opts.dryRun ? 0 : freed * 0.2) },
        ],
      }), 300)
      later(() => emit({ t: 'exit', code: 0, cancelled: false }), 60)
      return { ok: true }
    },
    cancel: async () => { clear(); emit({ t: 'exit', code: 1, cancelled: true }); return true },
    onEvent: (cb) => { listeners.add(cb); return () => listeners.delete(cb) },
  }
}

export const isDesktop = typeof window !== 'undefined' && !!window.sweep
export const bridge: Bridge = window.sweep ?? createMock()
