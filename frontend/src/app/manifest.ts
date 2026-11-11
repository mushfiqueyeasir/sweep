import type { MetadataRoute } from 'next'
import { defaultTitle, site } from '@/lib/site'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: defaultTitle,
    short_name: site.name,
    description: site.description,
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    lang: 'en',
    background_color: site.theme.paper,
    theme_color: site.theme.paper,
    categories: ['utilities', 'productivity'],
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }
}
