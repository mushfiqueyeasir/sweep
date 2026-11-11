import Link from 'next/link'
import { cacheLife } from 'next/cache'
import { copyright, site } from '@/lib/site'
import { Bolt } from './Bolt'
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
export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={`container ${s.inner}`}>
        <div className={s.top}>
          <div className={s.about}>
            <Link href="/" className={s.brand} aria-label={`${site.name} home`}>
              <Bolt size={34} />
              <span>{site.name}</span>
            </Link>
            <p>{site.tagline}.</p>
            <p className={s.meta}>
              Version {site.version} · {site.platform} · {site.price}
            </p>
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
                <li>
                  <a href={site.downloadPath} rel="nofollow" aria-label={`Download ${site.name} for Windows`}>
                    Download
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 className={s.heading}>Legal</h2>
              <ul>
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
        </div>
      </div>
    </footer>
  )
}

export default SiteFooter
