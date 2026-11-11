import type { Metadata } from 'next'
import Link from 'next/link'
import { site } from '@/lib/site'
import styles from './legal.module.css'

export const metadata: Metadata = {
  title: 'Page not found',
  description: `This page does not exist on the ${site.name} website.`,
  robots: { index: false, follow: true },
}

const BOLT =
  'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'

export default function NotFound() {
  return (
    <main className={styles.notFound}>
      <span className={styles.mark} aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 24 24">
          <defs>
            <linearGradient id="nf-bolt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={site.theme.gold} />
              <stop offset="1" stopColor={site.theme.goldDeep} />
            </linearGradient>
          </defs>
          <path d={BOLT} fill="url(#nf-bolt)" />
        </svg>
      </span>
      <p className={styles.code}>404</p>
      <h1>Nothing to clean up here</h1>
      <p>This page does not exist. It may have moved, or the link may be mistyped.</p>
      <Link href="/" className={styles.homeLink}>
        Back to {site.name}
      </Link>
    </main>
  )
}
