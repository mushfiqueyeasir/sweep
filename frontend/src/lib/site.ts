/**
 * Single source of truth for product facts used by pages, metadata,
 * structured data, the sitemap and llms.txt. Change it here, not inline.
 */
export const site = {
  name: 'Sweep',
  /** Canonical origin, no trailing slash. */
  url: 'https://www.sweep.reverbsolution.com',
  tagline: 'One-click disk cleanup for Windows',
  headline: 'Free up space, boost performance',
  description:
    'Sweep is a free Windows 10 and 11 app that finds temp files, caches and developer build leftovers on every drive, shows you exactly what it found, and cleans it in one click.',
  shortDescription: 'Clean junk files, caches and build leftovers on Windows in one click.',
  locale: 'en_US',
  version: '1.0.5',
  platform: 'Windows 10 and 11 (64-bit)',
  downloadSize: '100 MB',
  price: 'Free',
  /** Internal route that redirects to the installer. Link to this everywhere. */
  downloadPath: '/download',
  company: {
    name: 'Reverb Solution',
    url: 'https://www.reverbsolution.com',
    legal: 'Reverb Solution. All rights reserved.',
  },
  /** Brand colours, mirrored from the desktop app. */
  theme: { gold: '#ffc61a', goldDeep: '#f5a800', ink: '#1b1e28', paper: '#eef0f5' },
} as const

/**
 * Where `/download` redirects when the SWEEP_DOWNLOAD_URL environment
 * variable is not set. The lead may repoint this (or set the env var) when the
 * installer moves or a new version ships.
 */
export const DEFAULT_DOWNLOAD_URL =
  'https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-1.0.5-setup.exe'

/** Default document title: "Sweep — One-click disk cleanup for Windows". */
export const defaultTitle = `${site.name} — ${site.tagline}`

/** Search phrases that describe what the app really does. */
export const keywords = [
  'Sweep',
  'disk cleanup for Windows',
  'free disk cleaner',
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
export const legalLastUpdated = { iso: '2026-11-11', label: '11 November 2026' } as const

export const copyright = (year = new Date().getFullYear()) => `© ${year} ${site.company.legal}`

export const absoluteUrl = (path = '/') => `${site.url}${path.startsWith('/') ? path : `/${path}`}`
