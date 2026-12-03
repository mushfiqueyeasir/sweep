import Link from 'next/link'
import { cacheLife } from 'next/cache'
import { ArrowUp, ArrowUpRight } from 'lucide-react'
import { getReleaseFacts } from '@/lib/release'
import { copyright, site } from '@/lib/site'
import { Bolt } from './Bolt'
import { DownloadButton } from './DownloadButton'
import { NAV } from './SiteHeader'
import s from './SiteFooter.module.css'

/**
 * The copyright line reads the current year. With Cache Components that
 * must be cached (or deferred to request time) to stay in the static shell,
 * so it is cached and refreshed daily.
 */
async function Copyright() {
  'use cache'
  cacheLife('days')
  return <p className={s.copy}>{copyright()}</p>
}

/** Site footer. Server component with no props. */
export async function SiteFooter() {
  const { version } = await getReleaseFacts()
  const FACTS = [`Version ${version}`, site.platform, site.price]

  return (
    <footer className={s.footer}>
      <div className={`container ${s.inner}`}>
        <div className={s.top}>
          <div className={s.about}>
            <Link href="/" className={s.brand} aria-label={`${site.name} home`}>
              <Bolt size={38} />
              <span>{site.name}</span>
            </Link>
            <p className={s.tagline}>{site.shortDescription}</p>
            <ul className={s.facts} aria-label="Release details">
              {FACTS.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            <DownloadButton size="sm" label="Download" className={s.download} />
          </div>

          <nav aria-label="Footer" className={s.cols}>
            <div>
              <h2 className={s.heading}>Product</h2>
              <ul>
                {NAV.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className={s.heading}>Get started</h2>
              <ul>
                <li>
                  <a href={site.downloadPath} rel="nofollow" aria-label={`Download ${site.name} for Windows`}>
                    Download
                  </a>
                </li>
                <li>
                  <Link href="/#developers">For developers</Link>
                </li>
                <li>
                  <Link href="/#get">System requirements</Link>
                </li>
              </ul>
            </div>
            <div>
              <h2 className={s.heading}>Company</h2>
              <ul>
                <li>
                  <a href={site.company.url} target="_blank" rel="noopener">
                    {site.company.name}
                    <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
                <li>
                  <Link href="/privacy">Privacy</Link>
                </li>
                <li>
                  <Link href="/terms">Terms</Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div className={s.bottom}>
          <Copyright />
          <p className={s.copy}>
            A product of{' '}
            <a href={site.company.url} target="_blank" rel="noopener" className={s.company}>
              {site.company.name}
            </a>
          </p>
          <a href="#main" className={s.toTop}>
            Back to top
            <ArrowUp size={15} strokeWidth={2} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className={s.wordmark} aria-hidden="true">
        {site.name}
      </div>
    </footer>
  )
}

export default SiteFooter
