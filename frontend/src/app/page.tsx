import {
  ArrowDown,
  Bookmark,
  Check,
  CodeXml,
  Container,
  Cpu,
  FolderLock,
  Gauge,
  Globe,
  Hammer,
  HardDrive,
  KeyRound,
  MapPinned,
  Package,
  Plus,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Trash2,
  Usb,
  type LucideIcon,
} from 'lucide-react'
import { categories, faq, features, steps } from '@/content/product'
import { getReleaseFacts } from '@/lib/release'
import { site } from '@/lib/site'
import { AppWindow } from '@/components/AppWindow'
import { Bolt } from '@/components/Bolt'
import { DownloadButton } from '@/components/DownloadButton'
import { Lightning } from '@/components/Lightning'
import { Reveal } from '@/components/Reveal'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { FaqJsonLd } from '@/components/seo/JsonLd'
import s from './page.module.css'

const CATEGORY_ICONS: Record<(typeof categories)[number]['key'], LucideIcon> = {
  system: Cpu,
  update: RefreshCw,
  recycle: Trash2,
  browsers: Globe,
  devtools: Package,
  ai: Sparkles,
  projects: Hammer,
  docker: Container,
}

// Same order as `features` in content/product.ts.
const FEATURE_ICONS: LucideIcon[] = [ScanSearch, MapPinned, CodeXml, ShieldCheck, HardDrive, Gauge]

// Each statement below restates a fact from content/product.ts.
const NEVER = [
  {
    icon: FolderLock,
    title: 'Windows and your personal folders',
    desc: 'Hard-blocked, including when your folders are redirected to OneDrive or another drive.',
    items: ['System32', 'Program Files', 'Documents', 'Pictures', 'Videos', 'Music'],
  },
  {
    icon: Bookmark,
    title: 'Everything you keep in your browser',
    desc: 'Only the cache folders of Chrome, Edge and Firefox are cleared.',
    items: ['Bookmarks', 'Saved passwords', 'Cookies', 'History', 'Extensions'],
  },
  {
    icon: KeyRound,
    title: 'Sign-ins and chats in your AI tools',
    desc: 'Caches go. Your sign-ins and conversations stay where they are.',
    items: ['Claude', 'Cursor', 'VS Code', 'Windsurf'],
  },
  {
    icon: Usb,
    title: 'Anything it should not reach',
    desc: 'Sweep stays on local fixed drives and steps around whatever is busy.',
    items: ['Network drives', 'Removable drives', 'Files in use', 'Junction targets'],
  },
] as const

const DEV = [
  {
    key: 'devtools',
    items: ['npm', 'Yarn', 'pnpm', 'pip', 'NuGet', 'Gradle', 'TypeScript', 'esbuild'],
    note: 'Your tools rebuild these caches on their own.',
    more: null,
  },
  {
    key: 'ai',
    items: ['Claude', 'Cursor', 'VS Code', 'Windsurf'],
    note: 'Sign-ins and chats are kept.',
    more: 'and more',
  },
  {
    key: 'projects',
    items: ['.next', 'dist', 'build', '.turbo', '.vite'],
    note: 'Found inside your projects, on every drive.',
    more: 'and similar',
  },
] as const

const category = (key: string) => categories.find((c) => c.key === key)!


/** "One-click disk cleanup for Windows", with the gold word picked out. */
const HEADLINE = site.tagline.split(' ')
const GOLD_WORD = 'cleanup'

export default async function Home() {
  const { version } = await getReleaseFacts()
  const META = [`Version ${version}`, 'Windows 10 & 11']

  return (
    <>
      <FaqJsonLd />
      <SiteHeader />

      <main id="main">
        {/* ------------------------------------------------------------ hero */}
        <section className={s.hero} aria-labelledby="hero-title">
          <div className={s.heroBg} aria-hidden="true" />
          <Lightning variant="hero" className={s.heroBolts} />

          <div className={`container ${s.heroInner}`}>
            <p className={`eyebrow ${s.rise}`} style={{ animationDelay: '0ms' }}>
              <Bolt size={15} />
              {site.name} for Windows
            </p>

            <h1 id="hero-title" className={s.h1}>
              {HEADLINE.map((word, i) => (
                <span key={i}>
                  <span className={s.mask}>
                    <span className={`${s.hw} ${word === GOLD_WORD ? 'gold' : ''}`} style={{ animationDelay: `${80 + i * 70}ms` }}>
                      {word}
                    </span>
                  </span>{' '}
                </span>
              ))}
            </h1>

            <p className={`${s.lead} ${s.rise}`} style={{ animationDelay: '380ms' }}>
              {site.description}
            </p>

            <div className={`${s.ctas} ${s.rise}`} style={{ animationDelay: '480ms' }}>
              <DownloadButton />
              <a className="ghost-btn" href="#how">
                See how it works
                <ArrowDown size={18} strokeWidth={2} aria-hidden="true" />
              </a>
            </div>

            <ul className={`${s.meta} ${s.rise}`} style={{ animationDelay: '560ms' }} aria-label="Download details">
              {META.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>

            <div className={`${s.windowWrap} ${s.rise}`} style={{ animationDelay: '300ms' }}>
              <AppWindow />
            </div>
          </div>
        </section>

        {/* -------------------------------------------------- what it cleans */}
        <section id="cleans" className={s.section} aria-labelledby="cleans-title">
          <div className="container">
            <Reveal className={s.head}>
              <p className="eyebrow">What it cleans</p>
              <h2 id="cleans-title" className={s.h2}>
                Everything that piles up, in one <span className="gold">sweep</span>
              </h2>
              <p className={s.sub}>
                Sweep checks {categories.length} kinds of clutter on every drive. Review each one after the scan and switch
                off anything you want to keep.
              </p>
            </Reveal>

            <ul className={s.catGrid}>
              {categories.map((c, i) => {
                const Icon = CATEGORY_ICONS[c.key]
                return (
                  <Reveal as="li" key={c.key} className={`glass ${s.cat}`} delay={(i % 4) * 0.06}>
                    <div className={s.catTop}>
                      <span className={s.chipIcon}>
                        <Icon size={21} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className={s.index} aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <h3>{c.title}</h3>
                    <p>{c.desc}</p>
                  </Reveal>
                )
              })}
            </ul>
          </div>
        </section>

        {/* -------------------------------------------------------- features */}
        <section id="features" className={s.section} aria-labelledby="features-title">
          <div className="container">
            <Reveal className={s.head}>
              <p className="eyebrow">Features</p>
              <h2 id="features-title" className={s.h2}>
                Careful first, <span className="gold">fast</span> second
              </h2>
              <p className={s.sub}>
                A cleaner is only useful if you can trust what it removes. Sweep shows its work before it touches anything.
              </p>
            </Reveal>

            <Reveal className={`glass ${s.featPanel}`}>
              <ul className={s.featGrid}>
                {features.map((f, i) => {
                  const Icon = FEATURE_ICONS[i]
                  return (
                    <li key={f.title} className={s.feat}>
                      <Icon className={s.featIcon} size={26} strokeWidth={1.8} aria-hidden="true" />
                      <h3>{f.title}</h3>
                      <p>{f.desc}</p>
                    </li>
                  )
                })}
              </ul>
            </Reveal>
          </div>
        </section>

        {/* ---------------------------------------------------- how it works */}
        <section id="how" className={s.section} aria-labelledby="how-title">
          <div className="container">
            <Reveal className={s.head}>
              <p className="eyebrow">How it works</p>
              <h2 id="how-title" className={s.h2}>
                Three steps from open to <span className="gold">clean</span>
              </h2>
            </Reveal>

            <ol className={s.steps}>
              {steps.map((step, i) => (
                <Reveal as="li" key={step.title} className={s.step} delay={i * 0.1}>
                  <StepGauge n={i + 1} total={steps.length} />
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------------------------------------------------------- safety */}
        <section id="safety" className={s.section} aria-labelledby="safety-title">
          <div className={`container ${s.split}`}>
            <Reveal className={s.splitHead}>
              <p className="eyebrow">Safety</p>
              <h2 id="safety-title" className={s.h2}>
                What Sweep <span className="gold">never</span> touches
              </h2>
              <p className={s.sub}>
                Sweep only removes temp files, caches, logs and build leftovers: data that Windows and your tools rebuild on
                their own. The rest is off limits by design, not by setting.
              </p>
              <ul className={s.checks}>
                <li>
                  <Check size={18} strokeWidth={3} aria-hidden="true" />
                  Nothing is deleted during a scan.
                </li>
                <li>
                  <Check size={18} strokeWidth={3} aria-hidden="true" />
                  It asks you to confirm before it cleans.
                </li>
                <li>
                  <Check size={18} strokeWidth={3} aria-hidden="true" />
                  Docker cleanup is off until you turn it on.
                </li>
              </ul>
            </Reveal>

            <ul className={s.neverList}>
              {NEVER.map((n, i) => (
                <Reveal as="li" key={n.title} className={`glass ${s.never}`} delay={i * 0.06}>
                  <span className={s.neverIcon}>
                    <n.icon size={22} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <div>
                    <h3>{n.title}</h3>
                    <p>{n.desc}</p>
                    <ul className={s.tags}>
                      {n.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ------------------------------------------------------ developers */}
        <section id="developers" className={s.section} aria-labelledby="dev-title">
          <div className="container">
            <Reveal className={s.dev}>
              <Lightning variant="band" className={s.devBolts} />
              <div className={s.devHead}>
                <p className={`eyebrow ${s.devEyebrow}`}>For developers</p>
                <h2 id="dev-title" className={s.h2}>
                  Made for machines that <span className="gold">build</span> things
                </h2>
                <p className={s.devSub}>{features[2].desc}</p>
              </div>

              <ul className={s.devGrid}>
                {DEV.map((d) => {
                  const c = category(d.key)
                  return (
                    <li key={d.key} className={s.devCard}>
                      <h3>{c.title}</h3>
                      <ul className={s.codeTags}>
                        {d.items.map((item) => (
                          <li key={item}>
                            <code>{item}</code>
                          </li>
                        ))}
                        {d.more && <li className={s.more}>{d.more}</li>}
                      </ul>
                      <p>{d.note}</p>
                    </li>
                  )
                })}
              </ul>

              <p className={s.devFoot}>
                <Container size={18} strokeWidth={1.9} aria-hidden="true" />
                <span>
                  <strong>Docker too, when you ask.</strong> {category('docker').desc}
                </span>
              </p>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------------- faq */}
        <section id="faq" className={s.section} aria-labelledby="faq-title">
          <div className={`container ${s.split}`}>
            <Reveal className={s.splitHead}>
              <p className="eyebrow">FAQ</p>
              <h2 id="faq-title" className={s.h2}>
                Questions, <span className="gold">answered</span>
              </h2>
              <p className={s.sub}>The short version: it is free, it asks first, and it leaves your own files alone.</p>
            </Reveal>

            <Reveal className={`glass ${s.faq}`}>
              {faq.map((item, i) => (
                <details key={item.q} className={s.qa} open={i === 0}>
                  <summary>
                    <h3>{item.q}</h3>
                    <span className={s.qaIcon} aria-hidden="true">
                      <Plus size={18} strokeWidth={2.2} />
                    </span>
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </Reveal>
          </div>
        </section>

        {/* -------------------------------------------------------- download */}
        <section id="get" className={s.section} aria-labelledby="get-title">
          <div className="container">
            <Reveal className={s.final}>
              <Lightning variant="band" />
              <div className={s.finalInner}>
                <Bolt size={64} className={s.finalBolt} />
                <h2 id="get-title" className={s.h2}>
                  Get your <span className="gold">space</span> back
                </h2>
                <p className={s.sub}>{site.shortDescription}</p>
                <DownloadButton />
                <ul className={s.meta} aria-label="Download details">
                  {META.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  )
}

/** A miniature of the app's ring gauge, filled one step further each time. */
function StepGauge({ n, total }: { n: number; total: number }) {
  return (
    <div className={s.gauge}>
      <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
        <circle cx="48" cy="48" r="42" fill="none" stroke="#d5d7e0" strokeWidth="6" />
        <circle cx="48" cy="48" r="42" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" />
        <circle
          cx="48" cy="48" r="42" fill="none" stroke="#ffc61a" strokeWidth="6" strokeLinecap="round"
          pathLength={1} strokeDasharray={`${n / total} 1`} transform="rotate(-90 48 48)"
        />
      </svg>
      <span>
        <span className="sr-only">Step </span>
        {String(n).padStart(2, '0')}
      </span>
    </div>
  )
}
