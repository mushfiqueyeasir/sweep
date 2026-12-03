import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { pageMetadata } from '@/lib/metadata'
import { legalLastUpdated, site } from '@/lib/site'
import styles from '../legal.module.css'

export const metadata = pageMetadata({
  title: 'Terms',
  description: `Terms of use for ${site.name}: provided as-is without warranty, cleaning permanently deletes files, and ${site.name} is open source under the ${site.license}.`,
  path: '/terms',
})

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className={styles.main}>
        <p className={styles.eyebrow}>Legal</p>
        <h1 className={styles.title}>Terms</h1>
        <p className={styles.updated}>
          Last updated: <time dateTime={legalLastUpdated.iso}>{legalLastUpdated.label}</time>
        </p>
        <p className={styles.lede}>
          By downloading or using {site.name} you agree to these terms. They are short on purpose.
        </p>

        <section className={styles.section}>
          <h2>Provided as-is</h2>
          <p>
            {site.name} is provided as-is, without warranty of any kind. You use it at your own
            risk.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Cleaning permanently deletes files</h2>
          <p>
            When you confirm a cleanup, {site.name} permanently deletes the files in the categories
            you selected. A cleanup cannot be undone. Review what {site.name} found before you
            confirm.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Open source</h2>
          <p>
            {site.name} is open source under the {site.license}. You may use, copy, modify and
            share the code under that licence; the full text and the source code are in{' '}
            <a href={site.repo.url}>the {site.name} repository on GitHub</a>.
          </p>
          <p>
            The {site.name} name and logo belong to {site.company.name} and are not covered by the
            code licence.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Contact</h2>
          <p>
            Questions about these terms? Contact us through{' '}
            <a href={site.company.url}>the {site.company.name} website</a>.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
