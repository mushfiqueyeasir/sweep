import { ArrowRight, Zap } from 'lucide-react'
import { site } from '@/lib/site'

/**
 * The primary call to action: the app's glossy gold capsule, as a link to the
 * download route. A plain anchor (not next/link) so the redirect is never
 * prefetched, with rel="nofollow" so crawlers do not follow it either.
 */
export function DownloadButton({
  size = 'lg',
  label = 'Download for Windows',
  className,
}: {
  size?: 'lg' | 'sm'
  /** Visible text. The accessible name always says what is downloaded. */
  label?: string
  className?: string
}) {
  const small = size === 'sm'
  const name = label.toLowerCase().includes('windows') ? `${label}: ${site.name} ${site.version}` : `${label} ${site.name} for Windows`
  return (
    <a
      href={site.downloadPath}
      rel="nofollow"
      aria-label={name}
      className={`bolt-btn ${small ? 'bolt-btn--sm' : ''} ${className ?? ''}`}
    >
      <span className="shine" aria-hidden="true" />
      <Zap size={small ? 16 : 21} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
      <span>{label}</span>
      {!small && <ArrowRight className="cta-arrow" size={20} strokeWidth={2} aria-hidden="true" />}
    </a>
  )
}
