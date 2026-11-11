import type { MetadataRoute } from 'next'
import { absoluteUrl, legalLastUpdated } from '@/lib/site'

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absoluteUrl('/'), changeFrequency: 'weekly', priority: 1 },
    {
      url: absoluteUrl('/privacy'),
      lastModified: legalLastUpdated.iso,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: absoluteUrl('/terms'),
      lastModified: legalLastUpdated.iso,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]
}
