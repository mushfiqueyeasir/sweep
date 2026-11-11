import { site } from '@/lib/site'

/** Shared by the image routes and by sub-page metadata (no next/og import here). */
export const ogAlt = `${site.name}: ${site.headline}. Free disk cleanup app for Windows 10 and 11 by ${site.company.name}.`
export const ogSize = { width: 1200, height: 630 }
export const ogContentType = 'image/png'
