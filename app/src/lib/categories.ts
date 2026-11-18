import {
  CloudDownload, Container, Cpu, FolderCode, Globe, Package, Sparkles, Trash2,
  type LucideIcon,
} from 'lucide-react'
import type { PhaseKey } from './types'

export interface Category {
  key: PhaseKey
  title: string
  desc: string
  icon: LucideIcon
  /** Shown as an amber note on the card. */
  caution?: string
  defaultOn: boolean
}

// Order matches the order the script runs its phases in.
export const CATEGORIES: Category[] = [
  { key: 'system', title: 'System temp & caches', icon: Cpu, defaultOn: true,
    desc: 'Temp folders, Prefetch, thumbnails, shader cache, error reports and Windows logs.' },
  { key: 'update', title: 'Windows Update cache', icon: CloudDownload, defaultOn: true,
    desc: 'Downloaded update files. Update services are paused, then restarted.' },
  { key: 'recycle', title: 'Recycle Bin', icon: Trash2, defaultOn: true,
    desc: 'Everything in the Recycle Bin, on every drive.' },
  { key: 'browsers', title: 'Browser caches', icon: Globe, defaultOn: true,
    desc: 'Chrome, Edge, Firefox and Store apps like WhatsApp: cache only. Bookmarks, passwords and history stay.' },
  { key: 'devtools', title: 'Package caches', icon: Package, defaultOn: true,
    desc: 'npm, Yarn, pnpm, pip, NuGet, Gradle, TypeScript and esbuild caches.' },
  { key: 'ai', title: 'AI tool caches', icon: Sparkles, defaultOn: true,
    desc: 'Claude, Cursor, VS Code, Windsurf and more, plus leftover updaters and old extension versions. Sign-ins and chats are kept.' },
  { key: 'projects', title: 'Build artifacts', icon: FolderCode, defaultOn: true,
    desc: '.next, dist, build, .turbo, .vite and similar folders inside your projects.' },
  { key: 'docker', title: 'Docker', icon: Container, defaultOn: false,
    desc: 'Prunes unused images, stopped containers, build cache and volumes.',
    caution: 'Unused volumes are deleted' },
]

export const PHASE_KEYS = CATEGORIES.map((c) => c.key)
export const categoryOf = (key: PhaseKey) => CATEGORIES.find((c) => c.key === key)!
