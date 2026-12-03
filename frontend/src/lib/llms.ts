import { categories, faq, features, steps } from '@/content/product'
import { getReleaseFacts } from '@/lib/release'
import { absoluteUrl, site } from '@/lib/site'

const home = absoluteUrl('/')
const download = absoluteUrl(site.downloadPath)

async function buildFacts() {
  const { version, downloadSize } = await getReleaseFacts()
  return {
    version,
    facts: [
      `Price: ${site.price}`,
      `License: open source, ${site.license}`,
      `Platform: ${site.platform}`,
      `Current version: ${version}`,
      `Download size: about ${downloadSize}`,
      `Publisher: ${site.company.name} (${site.company.url})`,
      `Source code and releases: ${site.repo.url}`,
    ],
  }
}

const safetyFeature = features.find((f) => f.title === 'Safe by design')
const scanFeature = features.find((f) => f.title === 'Scan first, clean second')

/** Short index in the llmstxt.org format. */
export async function buildLlmsTxt(): Promise<string> {
  const { version, facts } = await buildFacts()
  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    `${site.name} (${site.tagline}) is made by ${site.company.name}. ${facts.slice(0, 5).join('. ')}.`,
    '',
    '## Product overview',
    '',
    `- [${site.name} home page](${home}): ${site.shortDescription}`,
    `- [Full product description](${absoluteUrl('/llms-full.txt')}): Everything on the site as plain Markdown, including every FAQ answer.`,
    '',
    '## What it cleans',
    '',
    ...categories.map((c) => `- [${c.title}](${absoluteUrl('/#cleans')}): ${c.desc}`),
    '',
    '## Safety',
    '',
    ...[scanFeature, safetyFeature]
      .filter((f) => f !== undefined)
      .map((f) => `- [${f.title}](${absoluteUrl('/#safety')}): ${f.desc}`),
    `- [Privacy](${absoluteUrl('/privacy')}): ${site.name} does not upload files, file names or scan results. It only contacts GitHub to check for updates.`,
    '',
    '## Download',
    '',
    `- [Download ${site.name} for Windows](${download}): Redirects to the installer of the latest release on GitHub, currently version ${version}. ${site.price}, ${site.platform}.`,
    '',
    '## FAQ',
    '',
    ...faq.map((item) => `- [${item.q}](${absoluteUrl('/#faq')}): ${item.a}`),
    '',
    '## Company and legal',
    '',
    `- [${site.company.name}](${site.company.url}): The company that builds and maintains ${site.name}.`,
    `- [Privacy policy](${absoluteUrl('/privacy')}): What ${site.name} and this website do and do not collect.`,
    `- [Terms of use](${absoluteUrl('/terms')}): Open-source licence and warranty disclaimer.`,
    '',
  ]
  return lines.join('\n')
}

/** Full plain-Markdown product description and complete FAQ. */
export async function buildLlmsFullTxt(): Promise<string> {
  const { facts } = await buildFacts()
  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    `**${site.headline}.** ${site.tagline}.`,
    '',
    '## Key facts',
    '',
    `- Name: ${site.name}`,
    ...facts.map((f) => `- ${f}`),
    `- Website: ${home}`,
    `- Download: ${download}`,
    `- All releases: ${site.repo.url}/releases`,
    '',
    '## What it cleans',
    '',
    ...categories.map((c) => `- **${c.title}**: ${c.desc}`),
    '',
    '## Features',
    '',
    ...features.flatMap((f) => [`### ${f.title}`, '', f.desc, '']),
    '## How it works',
    '',
    ...steps.map((s, i) => `${i + 1}. **${s.title}**: ${s.desc}`),
    '',
    '## Frequently asked questions',
    '',
    ...faq.flatMap((item) => [`### ${item.q}`, '', item.a, '']),
    '## Privacy',
    '',
    `${site.name} does its work on your PC. It does not upload files, file names or scan results, it has no account, and it has no telemetry. The only network use is checking GitHub for a new version and downloading it when you choose to update. Details: ${absoluteUrl('/privacy')}`,
    '',
    '## Terms',
    '',
    `${site.name} is provided as-is, without warranty. Cleaning permanently deletes files. ${site.name} is open source under the ${site.license}; the source code is at ${site.repo.url}. Details: ${absoluteUrl('/terms')}`,
    '',
    '## Company',
    '',
    `${site.name} is built and maintained by ${site.company.name}: ${site.company.url}`,
    '',
  ]
  return lines.join('\n')
}

export const plainTextHeaders = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'public, max-age=0, s-maxage=86400, must-revalidate',
  'X-Content-Type-Options': 'nosniff',
} as const
