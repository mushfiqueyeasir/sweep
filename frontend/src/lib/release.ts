import { cacheLife } from 'next/cache'
import { site } from './site'

/** The newest published build, as described by the release's own latest.yml. */
export interface LatestRelease {
  version: string
  /** Installer file name inside the release, e.g. "Sweep-Setup.exe". */
  file: string
  /** Installer size in bytes, when the manifest states it. */
  size: number | null
  /** Direct link to the installer of exactly this version. */
  url: string
}

const field = (yml: string, name: string) =>
  yml.match(new RegExp(`^${name}:\\s*['"]?([^'"\\r\\n]+)['"]?\\s*$`, 'm'))?.[1]?.trim()

/**
 * Reads the update manifest that every release publishes (the same file the
 * desktop app's updater reads), so the site always describes and links the
 * newest version without being redeployed. It is a plain file download, not
 * an API call, so there is no rate limit to run into. Cached for a few
 * minutes; resolves null when GitHub cannot be reached or no release carries
 * a manifest yet.
 */
export async function getLatestRelease(): Promise<LatestRelease | null> {
  'use cache'
  cacheLife({ stale: 300, revalidate: 300, expire: 86400 })
  try {
    const res = await fetch(`${site.repo.url}/releases/latest/download/latest.yml`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return null
    const yml = await res.text()
    const version = field(yml, 'version')
    const file = field(yml, 'path')
    if (!version || !file || !/^\d+\.\d+\.\d+/.test(version) || !/^[\w.-]+\.exe$/.test(file)) return null
    const size = Number(yml.match(/^\s+size:\s*(\d+)\s*$/m)?.[1])
    return {
      version,
      file,
      size: Number.isFinite(size) && size > 0 ? size : null,
      url: `${site.repo.url}/releases/download/v${version}/${file}`,
    }
  } catch {
    return null
  }
}

/** Version and download size to show on the site, falling back to site.ts. */
export async function getReleaseFacts(): Promise<{ version: string; downloadSize: string }> {
  const latest = await getLatestRelease()
  return {
    version: latest?.version ?? site.version,
    downloadSize: latest?.size ? `${Math.round(latest.size / 1024 / 1024)} MB` : site.downloadSize,
  }
}
