import { buildFaqStructuredData, buildStructuredData, serializeJsonLd } from '@/lib/structured-data'

/** Site-wide structured data: Organization, WebSite and SoftwareApplication. */
export default async function JsonLd() {
  const data = await buildStructuredData()
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  )
}

/** FAQPage structured data. Render only on the page that shows the FAQ. */
export function FaqJsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqStructuredData()) }}
    />
  )
}
