import { connection } from 'next/server'
import { DEFAULT_DOWNLOAD_URL } from '@/lib/site'

function resolveTarget(): string {
  const fromEnv = process.env.SWEEP_DOWNLOAD_URL?.trim()
  if (fromEnv) {
    try {
      const url = new URL(fromEnv)
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString()
    } catch {
      // Malformed value: fall through to the default.
    }
  }
  return DEFAULT_DOWNLOAD_URL
}

/**
 * Temporary redirect to the installer: the copy bundled with the site by
 * default, or SWEEP_DOWNLOAD_URL when it is set. Runs at request time so that
 * changing the variable takes effect without rebuilding the site.
 */
export async function GET() {
  await connection()
  return new Response(null, {
    status: 307,
    headers: {
      Location: resolveTarget(),
      'X-Robots-Tag': 'noindex',
      'Cache-Control': 'no-store',
    },
  })
}
