/**
 * Product copy shared by the landing page, the FAQ structured data and
 * llms.txt. Every statement here is true of the shipped app; do not add
 * claims (numbers, testimonials, awards) that are not.
 */

export const categories = [
  { key: 'system', title: 'System temp and caches', desc: 'Temp folders, Prefetch, thumbnails, shader caches, error reports and Windows logs.' },
  { key: 'update', title: 'Windows Update cache', desc: 'Downloaded update files. Update services are paused, then restarted.' },
  { key: 'recycle', title: 'Recycle Bin', desc: 'Everything in the Recycle Bin, on every drive.' },
  { key: 'browsers', title: 'Browser caches', desc: 'Chrome, Edge and Firefox cache only. Bookmarks, passwords and history stay.' },
  { key: 'devtools', title: 'Package caches', desc: 'npm, Yarn, pnpm, pip, NuGet, Gradle, TypeScript and esbuild caches.' },
  { key: 'ai', title: 'AI tool caches', desc: 'Claude, Cursor, VS Code, Windsurf and more. Sign-ins and chats are kept.' },
  { key: 'projects', title: 'Build artifacts', desc: '.next, dist, build, .turbo, .vite and similar folders inside your projects.' },
  { key: 'docker', title: 'Docker', desc: 'Unused images, stopped containers, build cache and volumes. Off by default.' },
] as const

export const features = [
  { title: 'Scan first, clean second', desc: 'Sweep scans when it opens and never deletes during a scan. You see the total, review each category, and only then press Clean Now.' },
  { title: 'Finds your real layout', desc: 'It asks Windows where the system folder, drives, user profiles and redirected Documents folders are instead of assuming everything lives on C:.' },
  { title: 'Built for developers', desc: 'Clears package-manager caches, AI tool caches and build folders like .next, dist and .turbo that pile up across projects.' },
  { title: 'Safe by design', desc: 'System32, Program Files and your Documents, Pictures, Videos and Music are hard-blocked. Files in use are skipped, and junctions are never followed.' },
  { title: 'Every drive, every profile', desc: 'All local fixed drives and every user profile on the PC are covered. Network and removable drives are left alone.' },
  { title: 'Light and fast', desc: 'Native file enumeration and single-call deletes keep scans quick, and the interface idles at a small fraction of one CPU core.' },
] as const

export const steps = [
  { title: 'Open Sweep', desc: 'It scans automatically. Nothing is deleted while it looks.' },
  { title: 'Review what it found', desc: 'See the space you can reclaim, broken down by category. Switch off anything you want to keep.' },
  { title: 'Press Clean Now', desc: 'Confirm once and Sweep clears it, skipping anything that is in use.' },
] as const

export const faq = [
  { q: 'Is Sweep free?', a: 'Yes. Sweep is a free download for Windows 10 and Windows 11.' },
  { q: 'Is Sweep open source?', a: 'Yes. Sweep is open source under the MIT License. The source code of the app and its cleanup engine is on GitHub at github.com/mushfiqueyeasir/sweep.' },
  { q: 'Will Sweep delete my personal files?', a: 'No. Your Documents, Pictures, Videos and Music folders are hard-blocked, including when they are redirected to OneDrive or another drive. Sweep only removes temp files, caches, logs and build leftovers, and it asks for confirmation before deleting anything.' },
  { q: 'What does Sweep clean?', a: 'Windows temp files and system caches, the Windows Update download cache, the Recycle Bin, browser caches for Chrome, Edge and Firefox, package-manager caches such as npm, pip and NuGet, AI tool caches, and build folders inside your projects. Docker cleanup is available but off by default.' },
  { q: 'Does it remove browser passwords, bookmarks or history?', a: 'No. Only cache folders are cleared. Bookmarks, saved passwords, cookies, history and extensions are kept.' },
  { q: 'Why does Sweep ask for administrator rights?', a: 'Some Windows caches, such as the Windows Update download cache and system temp folders, can only be cleaned by an administrator. Without it Sweep still runs but skips protected folders.' },
  { q: 'Windows showed a SmartScreen warning. Is that expected?', a: 'Yes, for now. Sweep is a new app and Windows shows an unknown publisher prompt for apps that have not yet built up reputation. Choose More info, then Run anyway. PCs with Smart App Control turned on may block it until the installer is code-signed.' },
  { q: 'Does it work if Windows is not installed on the C: drive?', a: 'Yes. Sweep asks Windows for the location of the system folder, drives and user profiles, so non-standard layouts and relocated profiles are handled.' },
  { q: 'Can I undo a cleanup?', a: 'No. Cleaning permanently deletes the files, which is why Sweep always scans first and asks you to confirm. Everything it removes is data that Windows and your tools rebuild on their own.' },
  { q: 'Who makes Sweep?', a: 'Sweep is built and maintained by Reverb Solution.' },
] as const
