<div align="center">

<img src="frontend/public/brand/icon-192.png" width="96" height="96" alt="Sweep logo: a gold lightning bolt">

# Sweep: free, open-source one-click disk cleanup for Windows 10 and 11

**Sweep is a free and open-source Windows disk cleaner that finds temp files, caches and developer build leftovers on every drive, shows you exactly what it found, and frees the space in one click.**

[![Latest release](https://img.shields.io/github/v/release/mushfiqueyeasir/sweep?label=latest&color=f5a800)](https://github.com/mushfiqueyeasir/sweep/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/mushfiqueyeasir/sweep/total?color=f5a800)](https://github.com/mushfiqueyeasir/sweep/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011%20(64--bit)-1b1e28)](#system-requirements)
[![Price](https://img.shields.io/badge/price-free-22c55e)](#is-sweep-free)
[![License: MIT](https://img.shields.io/badge/license-MIT-1b1e28)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/mushfiqueyeasir/sweep?style=flat&color=f5a800)](https://github.com/mushfiqueyeasir/sweep/stargazers)

### [⬇ Download Sweep for Windows](https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-Setup.exe)

[Portable version](https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-Portable.exe) · [All releases](https://github.com/mushfiqueyeasir/sweep/releases) · [Website](https://sweep.reverbsolution.com) · [Report a bug](https://github.com/mushfiqueyeasir/sweep/issues/new)

<img src="docs/screenshot.png" width="820" alt="The Sweep app after a scan, showing how much disk space can be reclaimed and a Clean Now button">

</div>

## What is Sweep?

Sweep is a desktop app for Windows 10 and Windows 11 that reclaims disk space. It scans when it opens, never deletes anything during a scan, and cleans only after you press **Clean Now** and confirm. It is built for everyday PCs and especially for developers, whose machines fill up with package caches, AI tool caches and build folders.

- **Free and open source.** MIT licensed. No account, no ads, no telemetry. Nothing about your files leaves your PC.
- **Safe by design.** System folders and your Documents, Pictures, Videos and Music are hard-blocked.
- **Every drive, every user profile.** Not just `C:`.
- **Updates itself.** Sweep checks GitHub for a new version and installs it from Settings.

## Download and install

| File | Use it when |
| --- | --- |
| [**Sweep-Setup.exe**](https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-Setup.exe) | You want it installed, with Start menu and desktop shortcuts and automatic updates. Recommended. |
| [**Sweep-Portable.exe**](https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-Portable.exe) | You want a single file with no install. Copy it anywhere and double-click. |

Both links always point at the newest release.

1. Download **Sweep-Setup.exe** and run it.
2. Windows SmartScreen may say "unknown publisher" because the app is not code-signed yet. Choose **More info**, then **Run anyway**.
3. Open Sweep. It scans automatically; press **Clean Now** when you are happy with what it found.

### System requirements

Windows 10 or Windows 11, 64-bit. About 100 MB of disk space. Administrator rights are needed to clean protected system caches.

## What Sweep cleans

| Category | What is removed |
| --- | --- |
| **System temp and caches** | Temp folders, Prefetch, thumbnails, DirectX shader cache, error reports and Windows logs. |
| **Windows Update cache** | Downloaded update files. Update services are paused, then restarted. |
| **Recycle Bin** | Everything in the Recycle Bin, on every drive. |
| **Browser caches** | Chrome, Edge and Firefox cache only. Bookmarks, passwords, cookies and history stay. |
| **Package caches** | npm, Yarn, pnpm, node-gyp, pip, NuGet, Gradle, TypeScript and esbuild caches. |
| **AI tool caches** | Claude, Cursor, VS Code, Windsurf, OpenCode and more. Sign-ins and chats are kept. |
| **Build artifacts** | `.next`, `dist`, `build`, `.turbo`, `.vite`, `.nuxt`, `.svelte-kit` and similar folders inside your projects. |
| **Docker** | Unused images, stopped containers, build cache and volumes. Off by default. |

Optional deep-clean extras, all off by default: remove `node_modules` folders, delete AI chat history, remove downloaded AI models and test browsers, clean up old Windows update files, and turn off hibernation.

## What Sweep never touches

- `System32`, `WinSxS`, `Program Files` and your **Documents, Pictures, Videos and Music** folders, including when they are redirected to OneDrive or another drive.
- Browser bookmarks, saved passwords, cookies, history and extensions.
- Editor settings, sign-ins and extensions.
- Network drives and removable drives.
- Files that are in use: they are skipped, not forced.

## How it works

1. **Open Sweep.** It scans automatically. Nothing is deleted while it looks.
2. **Review what it found.** See the space you can reclaim, broken down by category. Switch off anything you want to keep.
3. **Press Clean Now.** Confirm once and Sweep clears it, skipping anything that is in use.

Sweep does not assume a standard PC layout. Before each run it asks Windows where the system folder, drives, user profiles and personal folders really are, so Windows installed on `E:` or profiles moved to another drive work the same.

## Updates

Sweep keeps itself current from this repository's [releases](https://github.com/mushfiqueyeasir/sweep/releases):

- It looks for a new version each time it opens (you can turn this off in **Settings → Updates**).
- **Settings → Updates → Check for updates** checks on demand, shows what is new, downloads the update in the background and installs it when you press **Restart and update**.
- Downloads are verified against the release's checksum before they are installed.
- The portable build cannot replace its own file, so it tells you about the new version and opens the download.

Versions before 1.0.11 have no updater: install the latest version once from the link above and updates are handled from then on.

## FAQ

### Is Sweep free?

Yes. Sweep is a free download for Windows 10 and Windows 11, with no account, ads or telemetry.

### Is Sweep open source?

Yes. Sweep is open source under the MIT License, and the full source code of the app and its cleanup engine is in this repository.

### Is Sweep safe? Will it delete my personal files?

No personal files are deleted. Your Documents, Pictures, Videos and Music folders are hard-blocked. Sweep only removes temp files, caches, logs and build leftovers, and it asks for confirmation before deleting anything.

### Does Sweep remove browser passwords, bookmarks or history?

No. Only cache folders are cleared. Bookmarks, saved passwords, cookies, history and extensions are kept.

### How do I free up disk space on Windows 11 quickly?

Install Sweep, let it scan, and press **Clean Now**. It clears Windows temp files, the Windows Update download cache, the Recycle Bin, browser caches and developer caches in one pass, on every drive.

### How do I clear npm, pip and NuGet caches and old build folders on Windows?

Sweep's **Package caches** and **Build artifacts** categories do this. They clear npm, Yarn, pnpm, pip, NuGet and Gradle caches and remove `.next`, `dist`, `build`, `.turbo` and similar folders across your project folders.

### Why does Sweep ask for administrator rights?

Some Windows caches, such as the Windows Update download cache and system temp folders, can only be cleaned by an administrator. Without it Sweep still runs but skips protected folders.

### Windows showed a SmartScreen warning. Is that expected?

Yes, for now. Sweep is a new app and Windows shows an "unknown publisher" prompt for apps that have not built up reputation. Choose **More info**, then **Run anyway**. PCs with Smart App Control turned on may block it until the installer is code-signed.

### Can I undo a cleanup?

No. Cleaning permanently deletes the files, which is why Sweep always scans first and asks you to confirm. Everything it removes is data that Windows and your tools rebuild on their own.

### How do I update Sweep?

Open **Settings → Updates** and press **Check for updates**. From version 1.0.11 on, Sweep also checks by itself when it opens.

### Who makes Sweep?

Sweep is built and maintained by [Reverb Solution](https://www.reverbsolution.com).

## Build from source

The repository has two parts:

| Folder | What it is |
| --- | --- |
| [`app/`](app) | The desktop app: Electron, React, Tailwind CSS and the `cleanup.ps1` PowerShell engine. See [app/README.md](app/README.md). |
| [`frontend/`](frontend) | The website at [sweep.reverbsolution.com](https://sweep.reverbsolution.com), built with Next.js. See [frontend/README.md](frontend/README.md). |

```bash
cd app && npm install && npm start         # desktop app
```

```bash
cd frontend && npm install && npm run dev  # website on http://localhost:3000
```

### Releasing a new version

1. Set the new `version` in [`app/package.json`](app/package.json).
2. Commit, then push a matching tag, for example `v1.0.12`.

[The release workflow](.github/workflows/release.yml) builds the installer and the portable build on a Windows runner and publishes them as the latest release. The website's download button, the links in this README and the in-app updater all read the latest release, so nothing else needs to be changed.

## Contributing and feedback

Found a bug or want something cleaned that Sweep misses? [Open an issue](https://github.com/mushfiqueyeasir/sweep/issues/new). Pull requests are welcome: every change from outside the team is reviewed by a maintainer before it is merged. If Sweep gave you space back, a ⭐ on this repository helps other people find it.

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

Status: releases are not signed yet, which is why Windows SmartScreen still shows an "unknown publisher" prompt. Sweep has not been accepted for SignPath Foundation signing so far; this policy describes how releases will be signed once it is.

- **What is signed:** only the installer and portable build of Sweep, built from the source in this repository by [the release workflow](.github/workflows/release.yml) on GitHub Actions. No third-party binaries are signed.
- **Committers and reviewers:** [@mushfiqueyeasir](https://github.com/mushfiqueyeasir). Changes from anyone else arrive as pull requests and are reviewed before merging.
- **Approvers:** [@mushfiqueyeasir](https://github.com/mushfiqueyeasir). Every release is approved by hand before it is signed.

## Privacy

Sweep has no account, no telemetry and no analytics, and it never uploads your files, file names or scan results. The only time it contacts another system is to look for a new version on GitHub when it opens (this can be switched off in **Settings → Updates**) and to download an update when you ask for one. Full policy: [sweep.reverbsolution.com/privacy](https://sweep.reverbsolution.com/privacy).

## License

Sweep is open source under the [MIT License](LICENSE). Copyright © Reverb Solution. The Sweep name and logo are marks of Reverb Solution and are not covered by the code license.
