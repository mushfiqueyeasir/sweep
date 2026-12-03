import { categories, faq } from '@/content/product'
import { getReleaseFacts } from '@/lib/release'
import { absoluteUrl, site } from '@/lib/site'

const organizationId = `${site.company.url}/#organization`
const websiteId = absoluteUrl('/#website')
const softwareId = absoluteUrl('/#software')

/**
 * schema.org graph for the site, derived from site.ts and product.ts.
 * No ratings or reviews: there are none to report. Site-wide; the FAQ has its
 * own builder because it may only appear on the page that shows the FAQ.
 */
export async function buildStructuredData() {
  const { version, downloadSize } = await getReleaseFacts()
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organizationId,
        name: site.company.name,
        url: site.company.url,
      },
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: absoluteUrl('/'),
        name: site.name,
        description: site.description,
        inLanguage: 'en',
        publisher: { '@id': organizationId },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': softwareId,
        name: site.name,
        description: site.description,
        url: absoluteUrl('/'),
        image: absoluteUrl('/brand/icon-512.png'),
        operatingSystem: 'Windows 10, Windows 11',
        applicationCategory: 'UtilitiesApplication',
        license: 'https://opensource.org/license/mit',
        codeRepository: site.repo.url,
        softwareVersion: version,
        downloadUrl: absoluteUrl(site.downloadPath),
        fileSize: downloadSize,
        releaseNotes: `${site.repo.url}/releases/latest`,
        sameAs: site.repo.url,
        featureList: categories.map((c) => c.title),
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
          url: absoluteUrl(site.downloadPath),
        },
        publisher: { '@id': organizationId },
        author: { '@id': organizationId },
      },
    ],
  }
}

/** FAQPage data for the home page, where the questions are visible. */
export function buildFaqStructuredData() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': absoluteUrl('/#faq'),
    url: absoluteUrl('/'),
    isPartOf: { '@id': websiteId },
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

/**
 * JSON for an inline <script>. Escapes "<" (so "</script>" cannot close the
 * tag) and the two line separators that are valid JSON but not valid JS.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(LINE_SEPARATORS, (ch) => `\\u${ch.charCodeAt(0).toString(16)}`)
}

/** U+2028 and U+2029, built from char codes so this source stays plain ASCII. */
const LINE_SEPARATORS = new RegExp(`[${String.fromCharCode(0x2028, 0x2029)}]`, 'g')
