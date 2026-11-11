import { ImageResponse } from 'next/og'
import { ogAlt, ogContentType, ogSize } from '@/lib/og-meta'
import { site } from '@/lib/site'

export { ogAlt, ogContentType, ogSize }

const BOLT =
  'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'

const { gold, goldDeep, ink, paper } = site.theme
const muted = '#5f6575'

function Bolt({ size, id }: { size: number; id: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={gold} />
          <stop offset="1" stopColor={goldDeep} />
        </linearGradient>
      </defs>
      <path d={BOLT} fill={`url(#${id})`} />
    </svg>
  )
}

/** Splits the headline so the word after the comma ("boost") can be painted gold. */
function headlineParts() {
  const [first, rest = ''] = site.headline.split(', ')
  const [accent, ...tail] = rest.split(' ')
  return { first: `${first},`, accent, tail: tail.join(' ') }
}

/**
 * Shared 1200x630 social card. Uses the font bundled with next/og, so nothing
 * is fetched over the network at build or request time.
 */
export function renderOgImage() {
  const { first, accent, tail } = headlineParts()

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          backgroundColor: paper,
          backgroundImage: `linear-gradient(135deg, #fbfbfd 0%, ${paper} 55%, #e2e5ee 100%)`,
          color: ink,
        }}
      >
        {/* soft gold glow behind the mark */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            backgroundImage:
              'radial-gradient(circle at 960px 300px, rgba(255,198,26,0.55) 0px, rgba(255,198,26,0.26) 220px, rgba(255,198,26,0.08) 400px, rgba(255,198,26,0) 560px)',
          }}
        />

        {/* left column */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: 790,
            height: '100%',
            padding: '64px 0 60px 76px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 68,
                height: 68,
                borderRadius: 19,
                backgroundColor: '#ffffff',
                border: '2px solid #cfd3df',
              }}
            >
              <Bolt size={42} id="bolt-sm" />
            </div>
            <div style={{ display: 'flex', marginLeft: 20, fontSize: 46, letterSpacing: -1.5 }}>
              {site.name}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 82, lineHeight: 1.05, letterSpacing: -3.5 }}>
              {first}
            </div>
            <div style={{ display: 'flex', fontSize: 82, lineHeight: 1.05, letterSpacing: -3.5 }}>
              <span style={{ color: goldDeep }}>{accent}</span>
              <span style={{ marginLeft: 22 }}>{tail}</span>
            </div>
            <div style={{ display: 'flex', marginTop: 26, fontSize: 30, color: muted, letterSpacing: -0.4 }}>
              {site.tagline}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '12px 24px',
                borderRadius: 999,
                backgroundColor: ink,
                color: '#ffffff',
                fontSize: 26,
              }}
            >
              Free for Windows 10 & 11
            </div>
            <div style={{ display: 'flex', marginLeft: 24, fontSize: 26, color: muted }}>
              by {site.company.name}
            </div>
          </div>
        </div>

        {/* right column: the app mark on a frosted tile */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 410,
            height: '100%',
            paddingRight: 70,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 280,
              height: 280,
              borderRadius: 72,
              backgroundImage: 'linear-gradient(135deg, #ffffff 0%, #eceef4 100%)',
              border: '4px solid #cfd3df',
              boxShadow: '0 30px 70px rgba(27,30,40,0.16)',
            }}
          >
            <Bolt size={172} id="bolt-lg" />
          </div>
        </div>
      </div>
    ),
    ogSize,
  )
}
