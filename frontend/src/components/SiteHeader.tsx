import Link from 'next/link'
import { site } from '@/lib/site'
import { Bolt } from './Bolt'
import { DownloadButton } from './DownloadButton'
import s from './SiteHeader.module.css'

export const NAV = [
  { href: '/#cleans', label: 'What it cleans' },
  { href: '/#features', label: 'Features' },
  { href: '/#how', label: 'How it works' },
  { href: '/#safety', label: 'Safety' },
  { href: '/#faq', label: 'FAQ' },
] as const

/**
 * Site header: skip link, logo, anchor navigation and the download button.
 * Server component with no props. Pages that use it should give their
 * <main> the id "main" so the skip link has a target.
 */
export function SiteHeader() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={s.header}>
        <div className={`container ${s.wrap}`}>
          <div className={s.bar}>
            <Link href="/" className={s.brand} aria-label={`${site.name} home`}>
              <Bolt size={30} />
              <span>{site.name}</span>
            </Link>
            <nav aria-label="Main" className={s.nav}>
              <ul>
                {NAV.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
            <DownloadButton size="sm" label="Download" />
          </div>
        </div>
      </header>
    </>
  )
}

export default SiteHeader
