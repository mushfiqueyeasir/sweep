import { connection } from 'next/server'
import { getLatestRelease } from '@/lib/release'
import { site } from '@/lib/site'

async function resolveTarget(): Promise<string> {
  const fromEnv = process.env.SWEEP_DOWNLOAD_URL?.trim()
  if (fromEnv) {
    try {
      const url = new URL(fromEnv)
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString()
    } catch {
      // Malformed value: fall through to GitHub.
    }
  }
  // The installer of the newest GitHub release. If the manifest cannot be
  // read, send people to the release page, which always lists the files.
  const latest = await getLatestRelease()
  return latest?.url ?? `${site.repo.url}/releases/latest`
}

/**
 * Temporary redirect to the installer of the latest GitHub release (or to
 * SWEEP_DOWNLOAD_URL when it is set). Runs at request time, so a new release
 * is picked up without rebuilding the site.
 */
export async function GET() {
  await connection()
  return new Response(null, {
    status: 307,
    headers: {
      Location: await resolveTarget(),
      'X-Robots-Tag': 'noindex',
      'Cache-Control': 'no-store',
    },
  })
}
