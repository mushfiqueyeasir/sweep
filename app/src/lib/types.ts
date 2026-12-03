export type PhaseKey =
  | 'system' | 'update' | 'recycle' | 'browsers'
  | 'devtools' | 'ai' | 'projects' | 'docker'

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'OK' | 'DEBUG' | 'SECTION'

export interface DriveDelta { root: string; before: number; after: number }

/** What the engine detected about this PC before it started. */
export interface Layout { windows: string; systemDrive: string; drives: string[]; profiles: string[] }

export type RunEvent =
  | { t: 'start'; dryRun: boolean; admin: boolean; phases: PhaseKey[]; logPath: string; layout?: Layout }
  | { t: 'phase'; phase: PhaseKey; index: number; total: number }
  | { t: 'phaseDone'; phase: PhaseKey; index: number; total: number }
  /** How far the running phase is, 0..1 (queue position inside the phase). */
  | { t: 'progress'; phase: PhaseKey; frac: number }
  | { t: 'section'; phase: PhaseKey; title: string }
  /** What the engine is working on right now. Shown, but not kept in the log. */
  | { t: 'note'; msg: string }
  | { t: 'log'; level: LogLevel; msg: string }
  /** Running total for a section. `live` marks the in-flight updates streamed while a folder is being walked. */
  | { t: 'stat'; phase: PhaseKey; section: string; bytes: number; items: number; errors: number; live?: boolean }
  | { t: 'done'; dryRun: boolean; freed: number; seconds: number; logPath: string; drives: DriveDelta[] }
  | { t: 'exit'; code: number | null; cancelled: boolean; error?: string }

export interface Drive { root: string; label: string; size: number; free: number }

export interface SysInfo { isAdmin: boolean; drives: Drive[]; version: string; error?: string }

export interface RunOptions {
  dryRun: boolean
  verbose: boolean
  includeNodeModules: boolean
  includeAIHistory: boolean
  includeDownloads: boolean
  componentCleanup: boolean
  disableHibernation: boolean
  skip: PhaseKey[]
  scanPaths: string[]
}

export type UpdateStatus = 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'error'

export interface UpdateState {
  status: UpdateStatus
  /** The installed app updates itself; the portable build can only fetch the new file. */
  mode: 'installed' | 'portable' | 'dev'
  /** Version that is running now. */
  current: string
  /** Newer version on offer, once one is found. */
  version: string | null
  /** Plain-text release notes for that version. */
  notes: string | null
  /** Download progress, 0..100. */
  percent: number
  checkedAt: number | null
  error: string | null
}

export interface UpdateBridge {
  state(): Promise<UpdateState>
  check(): Promise<UpdateState>
  download(): Promise<UpdateState>
  install(): Promise<{ ok: boolean; error?: string }>
  openReleases(): Promise<boolean>
  onState(cb: (s: UpdateState) => void): () => void
}

export interface Bridge {
  minimize(): void
  toggleMaximize(): void
  close(): void
  resizeStart(edge: string): void
  resizeEnd(): void
  onWindowState(cb: (s: { maximized: boolean }) => void): () => void
  info(): Promise<SysInfo>
  elevate(): Promise<boolean>
  pickFolders(): Promise<string[]>
  openPath(p: string): Promise<boolean>
  readLog(p: string): Promise<{ ok: boolean; text?: string; truncated?: boolean; size?: number; error?: string }>
  createShortcut(): Promise<{ ok: boolean; path?: string; error?: string }>
  update: UpdateBridge
  start(opts: RunOptions): Promise<{ ok: boolean; error?: string }>
  cancel(): Promise<boolean>
  onEvent(cb: (e: RunEvent) => void): () => void
}

declare global {
  interface Window { sweep?: Bridge }
}
