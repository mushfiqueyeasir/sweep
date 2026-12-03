import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { pageMetadata } from '@/lib/metadata'
import { legalLastUpdated, site } from '@/lib/site'
import styles from '../legal.module.css'

export const metadata = pageMetadata({
  title: 'Privacy',
  description: `${site.name} does not upload files, file names or scan results, has no account and no telemetry. It only contacts GitHub to check for and download updates.`,
  path: '/privacy',
})

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className={styles.main}>
        <p className={styles.eyebrow}>Legal</p>
        <h1 className={styles.title}>Privacy</h1>
        <p className={styles.updated}>
          Last updated: <time dateTime={legalLastUpdated.iso}>{legalLastUpdated.label}</time>
        </p>
        <p className={styles.lede}>
          {site.name} does its work on your PC. What it scans and what it cleans stays there.
        </p>

        <section className={styles.section}>
          <h2>The {site.name} app</h2>
          <ul>
            <li>It does not upload your files, file names or scan results.</li>
            <li>It has no account and no sign-in.</li>
            <li>It has no telemetry.</li>
          </ul>
          <p>
            The only time the app contacts another system is for updates. When it opens it asks
            GitHub whether a newer version exists, and it downloads that version from GitHub when
            you choose to update. Nothing about your PC or your files is sent. You can turn the
            automatic check off under Settings, Updates. GitHub may keep standard server logs under{' '}
            <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">
              its own privacy statement
            </a>
            .
          </p>
        </section>

        <section className={styles.section}>
          <h2>This website</h2>
          <p>
            This website uses no analytics and no tracking cookies. If that ever changes, this page
            will be updated first.
          </p>
          <p>
            The download link sends you to the installer file. The service that hosts the file, and
            the service that hosts this site, may keep standard server logs under their own
            policies.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Contact</h2>
          <p>
            {site.name} is made by {site.company.name}. For privacy questions, contact us through{' '}
            <a href={site.company.url}>the {site.company.name} website</a>.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
