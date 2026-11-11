import type { Metadata } from 'next'
import { ogAlt, ogContentType, ogSize } from '@/lib/og-meta'
import { site } from '@/lib/site'

/**
 * Metadata for a sub-page. Next.js replaces (does not deep-merge) nested
 * objects such as `openGraph`, so the shared fields are repeated here.
 * The social images are repeated too, pointing at the root image routes.
 * Paths resolve against `metadataBase` from the root layout.
 */
export function pageMetadata(page: { title: string; description: string; path: string }): Metadata {
  const fullTitle = `${page.title} | ${site.name}`
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      type: 'website',
      siteName: site.name,
      locale: site.locale,
      url: page.path,
      title: fullTitle,
      description: page.description,
      images: [{ url: '/opengraph-image', ...ogSize, type: ogContentType, alt: ogAlt }],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description: page.description,
      images: [{ url: '/twitter-image', ...ogSize, type: ogContentType, alt: ogAlt }],
    },
  }
}
