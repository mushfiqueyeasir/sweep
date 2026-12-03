/**
 * Single source of truth for product facts used by pages, metadata,
 * structured data, the sitemap and llms.txt. Change it here, not inline.
 */
export const site = {
  name: 'Sweep',
  /**
   * Canonical origin, no trailing slash. This is the host that is actually
   * connected in Vercel and has DNS. To make www canonical instead: add a DNS
   * record for www.sweep, attach that domain to the Vercel project, then swap
   * this value and the redirect in next.config.ts.
   */
  url: 'https://sweep.reverbsolution.com',
  tagline: 'One-click disk cleanup for Windows',
  headline: 'Free up space, boost performance',
  description:
    'Sweep is a free Windows 10 and 11 app that finds temp files, caches and developer build leftovers on every drive, shows you exactly what it found, and cleans it in one click.',
  shortDescription: 'Clean junk files, caches and build leftovers on Windows in one click.',
  locale: 'en_US',
  /**
   * Fallbacks only. The live values come from the latest GitHub release (see
   * lib/release.ts); these show if GitHub cannot be reached.
   */
  version: '1.0.12',
  platform: 'Windows 10 and 11 (64-bit)',
  downloadSize: '100 MB',
  price: 'Free',
  license: 'MIT License',
  /** Internal route that redirects to the installer. Link to this everywhere. */
  downloadPath: '/download',
  /** Source code and releases. Every download comes from the latest release here. */
  repo: {
    owner: 'mushfiqueyeasir',
    name: 'sweep',
    url: 'https://github.com/mushfiqueyeasir/sweep',
  },
  company: {
    name: 'Reverb Solution',
    url: 'https://www.reverbsolution.com',
    legal: 'Reverb Solution. Open source under the MIT License.',
  },
  /** Brand colours, mirrored from the desktop app. */
  theme: { gold: '#ffc61a', goldDeep: '#f5a800', ink: '#1b1e28', paper: '#eef0f5' },
} as const

/** Default document title: "Sweep — One-click disk cleanup for Windows". */
export const defaultTitle = `${site.name} — ${site.tagline}`

/** Search phrases that describe what the app really does. */
export const keywords = [
  'Sweep',
  'disk cleanup for Windows',
  'free disk cleaner',
  'open source disk cleaner',
  'Windows 11 disk cleanup',
  'Windows 10 disk cleanup',
  'free up disk space',
  'clean temp files',
  'clear Windows Update cache',
  'clear browser cache',
  'clear npm cache',
  'delete build artifacts',
  'developer disk cleanup',
  'Reverb Solution',
] as const

/** Fixed "Last updated" date shown on the legal pages. */
export const legalLastUpdated = { iso: '2026-12-03', label: '3 December 2026' } as const

export const copyright = (year = new Date().getFullYear()) => `© ${year} ${site.company.legal}`

export const absoluteUrl = (path = '/') => `${site.url}${path.startsWith('/') ? path : `/${path}`}`
