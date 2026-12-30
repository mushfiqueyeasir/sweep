# Sweep desktop app

A one-click disk cleanup app for Windows. Sweep is a desktop front end
(Electron + React + Tailwind + Motion) for the `cleanup.ps1`
engine documented further down: it scans for temp files, caches and build
leftovers on every drive, shows what it found, and deletes only after you
confirm.

## Download

| File | What it is |
| --- | --- |
| [**Sweep-Setup.exe**](https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-Setup.exe) | Installer. Adds Sweep to the Start menu, puts a shortcut on the desktop and updates itself. |
| [**Sweep-Portable.exe**](https://github.com/mushfiqueyeasir/sweep/releases/latest/download/Sweep-Portable.exe) | Single file, no install. Copy it anywhere and double-click. |

Both links always resolve to the newest release. All versions:
[Releases](https://github.com/mushfiqueyeasir/sweep/releases).

## Use it

Works on Windows 10 and 11. Sweep asks for administrator rights on
launch, scans automatically (scanning never deletes anything), and waits
for you to press **Clean Now**.

- **Home**: the gauge, one button, and "Review what was found" to switch
  individual categories on or off.
- **Settings**: light, dark or system theme, categories, deep-clean extras
  (node_modules, AI chat history, downloaded models, old Windows update
  files, hibernation), project folders, sounds, scan-on-launch, and
  **Updates**.
- **About**: lifetime freed, drives, admin status, "Add desktop shortcut".

The app is not code-signed. Windows SmartScreen shows an "unknown
publisher" prompt on first run, and PCs with **Smart App Control** turned
on will block it until it is signed with a code-signing certificate.

## Updates

`electron/updater.cjs` checks this repository's latest GitHub release
(through `electron-updater`) when the app opens and from **Settings ->
Updates**. The installed app downloads the new installer in the background,
verifies its checksum and installs it on **Restart and update**; nothing
installs while a scan or cleanup is running. The portable build cannot
replace its own file, so it reports the new version and opens the download
instead. The automatic check can be switched off in Settings.

## How it finds things

Nothing about the PC's layout is assumed. Before each run the engine asks
Windows where things are:

- **Windows folder and system drive** come from the OS, so an install on
  `E:\Windows` works the same as `C:\Windows`.
- **Drives**: every local fixed disk is detected; network and removable
  drives are ignored.
- **User profiles** are read from the registry profile list, so profiles
  moved to another drive or with renamed folders are found.
- **Personal folders** (Documents, Pictures, Videos, Music) are resolved
  through the shell, so folders redirected to OneDrive or another drive
  stay protected, for every user on the PC.

It is also built for speed: sizes are measured with native directory
enumeration instead of `Get-ChildItem -Recurse`, whole trees are removed
with a single native delete (falling back to file-by-file only when
something is in use), folders that emptied cleanly are not measured twice,
and junctions and symlinks are never followed.

## Build it

```bash
npm install
npm run icon      # regenerates build/icon.ico + electron/icon.png
npm run dist      # builds release/Sweep-Portable.exe
```

To release: set `version` in `package.json`, commit, and push a matching tag
(`v1.0.12` for version `1.0.12`). That runs `.github/workflows/release.yml`
(at the repository root), which builds the installer and the portable build
on a GitHub Windows runner and publishes them, with the `latest.yml` update
manifest, as the latest release. The tag must match the version or the build
stops, because the updater compares the two. The file names are fixed
(`Sweep-Setup.exe`, `Sweep-Portable.exe`) so download links never change.

`npm run dev` serves the UI alone in a browser with simulated data;
`npm start` builds and opens the real app. `npm run dist:installer`
builds an NSIS installer (desktop + Start menu shortcuts); it cannot run
on a PC with Smart App Control on, because the installer build has to
execute an unsigned helper.

The app drives the script with `cleanup.ps1 -AppMode`, which emits JSON
events instead of console output. The script still works on its own
exactly as described below.

---

# Windows 11 Developer Cleanup Utility

A production-quality PowerShell script that aggressively reclaims disk
space on Windows 11 by removing temporary files, system caches, browser
caches, package-manager caches, and developer build artifacts — in a
single click — while remaining safe for everyday use.

> **TL;DR:** Right-click `cleanup.bat` -> *Run as administrator*.

---

## Features

- One-click cleanup with automatic UAC elevation
- **Multi-drive cleanup** — scans every local fixed drive (C:, D:, E:, …),
  not just C:; per-drive free-space reporting in the summary
- Cleans Windows Temp, Prefetch, Thumbnail cache, DirectX shader cache,
  Delivery Optimization, Windows Error Reporting, Windows logs, Windows
  Update download cache, and the Recycle Bin
- Browser cache cleanup for **Chrome, Edge, Firefox** (cache only —
  bookmarks, passwords, cookies and history are preserved)
- Package-manager caches: **npm, yarn, pnpm, node-gyp, pip, NuGet,
  Gradle, TypeScript, esbuild**
- AI tool caches: **Claude (Desktop + Claude Code), Cursor, DeepSeek,
  OpenCode, VS Code, Windsurf, Antigravity, Trae, Kiro** — caches, logs,
  crash dumps, downloaded updaters and old app versions only
- Optional AI chat/session history removal (`-IncludeAIHistory`, asks first)
- Recursive scan for build artifacts in your project folders:
  `.next`, `dist`, `build`, `.cache`, `.turbo`, `.parcel-cache`,
  `.vite`, `.nuxt`, `.svelte-kit`, `.angular`, `out`, `.output`
- Optional `node_modules` removal (off by default, requires confirmation)
- Docker cleanup (`docker system prune -a -f` and `docker volume prune -f`)
  if Docker is installed and running
- Safe Windows Update cleanup that automatically stops and restarts the
  required services (`wuauserv`, `bits`, `cryptsvc`, `msiserver`)
- Critical-folder allow-list — System32, WinSxS, Program Files, your
  Documents/Pictures/Videos/Music are **never** touched
- Locked / in-use files are skipped without errors
- Dry-run mode, verbose mode, timestamped log file
- Colored terminal output, progress bars, final summary table

---

## Files

| File          | Purpose                                                          |
| ------------- | ---------------------------------------------------------------- |
| `cleanup.ps1` | The main PowerShell cleanup script                               |
| `cleanup.bat` | One-click launcher that re-runs PowerShell as Administrator      |
| `README.md`   | This document                                                    |

---

## How to run

### Option 1 — easiest (recommended)

1. Right-click **`cleanup.bat`**
2. Choose **Run as administrator**
3. Read the warning, type `y`, press **Enter**

### Option 2 — PowerShell directly

Open PowerShell **as Administrator** and run:

```powershell
cd "D:\path\to\folder"
.\cleanup.ps1
```

If the script is blocked by your execution policy, allow it for the
current process only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
.\cleanup.ps1
```

The script also auto-elevates: if you launch it from a non-admin
PowerShell window it will prompt UAC and relaunch itself elevated.

---

## Command-line options

| Switch                 | Description                                                                       |
| ---------------------- | --------------------------------------------------------------------------------- |
| `-DryRun`              | Scan and report only — nothing is deleted.                                        |
| `-VerboseLog`          | Print every file/folder action.                                                   |
| `-IncludeNodeModules`  | Also remove `node_modules` folders found during the project scan (asks first).    |
| `-SkipConfirmation`    | Skip all interactive prompts. Useful for scheduled tasks.                         |
| `-ScanPaths <p1>,<p2>` | Override the default list of folders that are scanned for project artifacts.      |
| `-NoDocker`            | Skip Docker cleanup even if Docker is installed.                                  |
| `-NoAICache`           | Skip the AI tool cache cleanup (Claude, Cursor, DeepSeek, OpenCode, editors).     |
| `-IncludeAIHistory`    | Also delete AI chat/session history (OpenCode sessions, Claude Code transcripts, Cursor chats). Asks first. |
| `-IncludeDownloads`    | Also remove big downloads that come back on demand: Chrome's on-device AI model, the Hugging Face cache, Playwright / Puppeteer browsers, the HyperFrames cache. |
| `-ComponentCleanup`    | Also run Windows' component store cleanup (`Dism /Online /Cleanup-Image /StartComponentCleanup`). Installed updates can no longer be uninstalled. Admin only. |
| `-DisableHibernation`  | Also turn hibernation off (`powercfg /hibernate off`), which deletes `hiberfil.sys`. Undo with `powercfg /hibernate on`. Admin only. |
| `-LogPath <file>`      | Use a custom path for the log file.                                               |

### Examples

```powershell
# Preview everything that would be deleted - safe to run anytime
.\cleanup.ps1 -DryRun -VerboseLog

# Unattended deep cleanup including node_modules folders
.\cleanup.ps1 -IncludeNodeModules -SkipConfirmation

# Limit the project scan to specific folders
.\cleanup.ps1 -ScanPaths "D:\dev","E:\repos"

# Everything except Docker
.\cleanup.ps1 -NoDocker
```

---

## What gets deleted

### Windows system caches

- `%WINDIR%\Temp\*`
- `%TEMP%\*` (current user and every other local user profile)
- `%LOCALAPPDATA%\Temp\*`
- `%WINDIR%\Prefetch\*` (rebuilt automatically by Windows)
- `%LOCALAPPDATA%\Microsoft\Windows\Explorer\*` (thumbnail cache, except `iconcache.db`)
- `%LOCALAPPDATA%\D3DSCache\*`, NVIDIA `DXCache` and `GLCache`
- `%WINDIR%\SoftwareDistribution\DeliveryOptimization\*`
- `%WINDIR%\SoftwareDistribution\Download\*` (Windows Update cache)
- `%WINDIR%\System32\catroot2\*`
- `%WINDIR%\Logs\*`, `%WINDIR%\Panther\*`, `%WINDIR%\*.log`
- Windows Error Reporting archives and queue
- The Recycle Bin (all drives)

### Browser caches

For Chrome, Edge and Firefox, only the following are removed:

- `Cache`, `Code Cache`, `GPUCache`
- `Service Worker\CacheStorage`, `Service Worker\ScriptCache`
- Firefox `cache2`, `startupCache`, `OfflineCache`, `thumbnails`,
  `shader-cache`

> **Bookmarks, saved passwords, history, cookies, extensions, and login
> sessions are kept.**

### Developer caches

- npm cache (`npm cache clean --force`) and `%APPDATA%\npm-cache`
- Yarn cache (`yarn cache clean`) and `%LOCALAPPDATA%\Yarn\Cache`
- pnpm store (`pnpm store prune`)
- node-gyp cache
- TypeScript / esbuild caches
- pip cache, NuGet caches
- Gradle caches (`~/.gradle/caches`)

### AI tool caches

For **Claude Desktop, DeepSeek, Cursor, VS Code, Windsurf, Antigravity,
Trae and Kiro** (every user profile), these Electron caches are cleared:

- `Cache`, `Code Cache`, `GPUCache`, `GPUPersistentCache`, `GrShaderCache`,
  `ShaderCache`, `Dawn*Cache`, `Crashpad`, `logs`, `sentry`,
  `Service Worker\CacheStorage` / `ScriptCache`
- `CachedExtensionVSIXs`, `CachedProfilesData`, and every `CachedData`
  build folder except the newest

Plus:

- Downloaded updaters: `%LOCALAPPDATA%\@deepseek-aidsh-desktop-updater`,
  `cursor-updater`, `cursor-compile-cache`, `claude-updater`, `windsurf-updater`
- Claude Code: `~\.claude\cache`, `~\.claude\downloads`,
  `%LOCALAPPDATA%\claude-cli-nodejs\Cache`, and old versions in
  `~\.local\share\claude\versions` and Claude Desktop's bundled
  `claude-code` folder (newest version kept)
- OpenCode: `~\.cache\opencode`, `~\.local\share\opencode\log`,
  `~\.local\share\opencode\tool-output`
- Cursor: `~\.cursor\browser-logs`

> **Sign-ins, settings, extensions, chats, Cursor `globalStorage` and
> `workspaceStorage`, and Claude Code memory are kept.** Close the apps
> first for best results — files they hold open are skipped.

#### AI chat history (`-IncludeAIHistory`, opt-in)

Removes, after a confirmation prompt that shows the total size:

- OpenCode: `~\.local\share\opencode\opencode.db` (+ `-wal`/`-shm`) and
  `snapshot` — all OpenCode sessions
- Claude Code: transcripts in `~\.claude\projects\*` (each project's
  `memory` folder is kept) and `~\.claude\file-history`
- Cursor: `%APPDATA%\Cursor\User\globalStorage\state.vscdb` (+ `-wal`/`-shm`/
  `.backup`) — all Cursor chats. It also holds the sign-in, so Cursor asks
  you to sign in again

This often frees several GB but **cannot be undone**.

### Deep-clean extras (opt-in)

- **`-IncludeDownloads`**: Chrome's `OptGuideOnDeviceModel` (about 4 GB, comes
  back if Chrome's built-in AI stays on), `%LOCALAPPDATA%\ms-playwright`,
  `~\.cache\puppeteer`, `~\.cache\hyperframes` and `~\.cache\huggingface`
  (or the `hub` and `xet` folders in `HF_HOME`; the saved token is kept).
- **`-ComponentCleanup`**: Windows removes superseded update components from
  `WinSxS` itself. A scan does not measure it (asking Windows takes minutes);
  the clean reports what it freed and can take over ten minutes.
- **`-DisableHibernation`**: deletes `hiberfil.sys` by turning hibernation
  off. Hibernate and Fast Startup stop working; sleep still works.

Also cleaned by default since 1.0.10: Chromium caches of Store apps built on
WebView2 (WhatsApp and others, `Packages\*\LocalCache\EBWebView`), every
`%LOCALAPPDATA%\*-updater` folder, and editor extension folders that a newer
installed version has replaced.

### Project build artifacts (all drives)

The cleanup runs across **every local fixed drive** (C:, D:, E:, …),
not just C:. Network and removable drives are excluded.

By default it scans:

- **System drive (C:)** — your user-profile folders only, to avoid
  traversing `Windows` / `Program Files`:
  `Desktop`, `Documents`, `Downloads`, `~\source`, `~\Projects`,
  `~\Dev`, `~\Code`, `~\Repos`, `~\Workspace`
- **Secondary drives (D:, E:, …)** — each top-level folder on the drive
  (e.g. `D:\Office`, `D:\Projects`), plus common dev folder names.
  The bare drive root (`D:\`) is **never** scanned recursively.
  Indexing skips `.git`, `node_modules` interiors, and other huge trees,
  and prints progress every few seconds so it never appears stuck.

…and removes any of these directories it finds:

`.next`, `dist`, `build`, `.cache`, `.turbo`, `.parcel-cache`,
`.vite`, `.nuxt`, `.svelte-kit`, `.angular`, `out`, `.output`

A matching folder is **kept** when git tracks any file inside it (for
example a `build/` folder holding committed installer icons), when it holds
files that are neither committed nor ignored, when it is a repository of its
own, and when git cannot answer. Installed Python packages, app data, editor
extensions and game libraries are never searched.

`node_modules` is **only** removed when you pass `-IncludeNodeModules`,
and you are asked to confirm before the deletion runs.

> Pass `-ScanPaths "D:\dev","E:\repos"` to override and limit the scan
> to specific folders instead of whole drives.

Other multi-drive coverage:

- **Recycle Bin** is emptied on every drive.
- **Temp folders** are cleared for every user profile found on any drive.
- **Browser caches** are cleared for every user profile on any drive.
- The final **summary reports free space per drive** plus a combined total.

### Docker

If Docker is installed and the daemon is running:

```text
docker system prune -a -f
docker volume prune  -f
```

This removes stopped containers, dangling images, build cache, unused
networks and unused volumes. **Running containers and their volumes are
not affected.**

---

## Safety notes

- The script **never** touches:
  `System32`, `SysWOW64`, `WinSxS`, `Boot`, `Fonts`, `Program Files`,
  `Program Files (x86)`, or your personal `Documents`, `Pictures`,
  `Videos`, `Music` folders.
- Files that are locked or in use are skipped silently — no system
  instability.
- All actions are appended to a timestamped log under
  `%TEMP%\WinCleanupLogs\cleanup_YYYYMMDD_HHMMSS.log`.
- Run with `-DryRun` first if you want to see exactly what would be
  removed before committing.
- After cleanup you may notice:
  - First Explorer launch is slightly slower (thumbnail cache rebuilds)
  - First app launches are slower for a few minutes (Prefetch rebuilds)
  - Docker images you frequently use will need to be re-pulled
  - The next Windows Update may re-download already cached parts

---

## Requirements

- Windows 11 (also works on Windows 10)
- PowerShell 5.1 or newer (5.1 ships with Windows 11)
- Administrator privileges (the script self-elevates)

---

## License

MIT. Copyright © Reverb Solution. See [LICENSE](../LICENSE).
