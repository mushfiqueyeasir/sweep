// Sweep - Electron main process.
// Owns the window and runs cleanup.ps1 in "-AppMode", relaying its JSON
// event stream to the renderer.
const { app, BrowserWindow, ipcMain, shell, dialog, screen } = require('electron')
const { spawn, execFile } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const { initUpdater } = require('./updater.cjs')

const isDev = !app.isPackaged
const APP_ID = 'dev.sweep.cleaner'
// Gives the taskbar button its own identity and icon (and lets it be pinned).
app.setAppUserModelId(APP_ID)
// Chromium stops painting a window it believes is covered by another one, and
// it gets that wrong for transparent, frameless windows like ours: the page
// would freeze until it was clicked. Only a minimised window should go quiet.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
const POWERSHELL = path.join(
  process.env.SystemRoot || 'C:\\Windows',
  'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe',
)

/** @type {BrowserWindow | null} */
let win = null
/** @type {import('node:child_process').ChildProcess | null} */
let child = null
let childIsLive = false
let cancelled = false

function scriptPath() {
  return isDev
    ? path.join(__dirname, '..', 'cleanup.ps1')
    : path.join(process.resourcesPath, 'cleanup.ps1')
}

// Run a short PowerShell snippet and resolve its stdout.
function runPs(command, timeout = 20000) {
  const encoded = Buffer.from(command, 'utf16le').toString('base64')
  return new Promise((resolve, reject) => {
    execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => (err ? reject(err) : resolve(String(stdout).trim())),
    )
  })
}

function createWindow() {
  win = new BrowserWindow({
    width: 1060,
    height: 600,
    minWidth: 356,
    minHeight: 496,
    frame: false,
    show: false,
    // Transparent so the window's real outline is the rounded shell drawn by
    // the page, not a square. Resize and maximize are handled below because
    // Windows gives transparent windows neither.
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    maximizable: false,
    title: 'Sweep',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => win && win.show())
  win.on('blur', stopResize)
  win.on('closed', () => { win = null })

  // Never navigate away or open child windows inside the app.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())

  const devUrl = process.env.SWEEP_DEV_URL
  if (isDev && devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

function send(evt) {
  if (win && !win.isDestroyed()) win.webContents.send('run:event', evt)
}

function killChild() {
  const c = child
  if (!c || c.pid == null) return
  // By full path: a PC whose PATH lost System32 must still be able to stop a run.
  const direct = () => { try { c.kill() } catch { /* already gone */ } }
  try {
    spawn(
      path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'),
      ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' },
    ).on('error', direct)
  } catch { direct() }
}

// ---------------------------------------------------------------- IPC: window
ipcMain.on('win:minimize', () => win && win.minimize())
// --- maximize: fill the display's work area, remember where we were ---------
let restoreBounds = null
ipcMain.on('win:toggleMaximize', () => {
  if (!win) return
  stopResize()
  if (restoreBounds) {
    win.setBounds(restoreBounds)
    restoreBounds = null
  } else {
    restoreBounds = win.getBounds()
    win.setBounds(screen.getDisplayMatching(restoreBounds).workArea)
  }
  win.webContents.send('win:state', { maximized: !!restoreBounds })
})

// --- resize: the page's edge grips tell us which edge is held; we follow the
// cursor until it is released.
let resizeTimer = null
function stopResize() {
  if (resizeTimer) clearInterval(resizeTimer)
  resizeTimer = null
}
ipcMain.on('win:resizeStart', (_e, edge) => {
  if (!win || restoreBounds || !/^(n|s|e|w|ne|nw|se|sw)$/.test(String(edge))) return
  stopResize()
  const start = win.getBounds()
  const from = screen.getCursorScreenPoint()
  const [minW, minH] = win.getMinimumSize()
  resizeTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return stopResize()
    const at = screen.getCursorScreenPoint()
    const dx = at.x - from.x
    const dy = at.y - from.y
    let { x, y, width, height } = start
    if (edge.includes('e')) width = Math.max(minW, start.width + dx)
    if (edge.includes('s')) height = Math.max(minH, start.height + dy)
    if (edge.includes('w')) { width = Math.max(minW, start.width - dx); x = start.x + start.width - width }
    if (edge.includes('n')) { height = Math.max(minH, start.height - dy); y = start.y + start.height - height }
    win.setBounds({ x, y, width, height })
  }, 16)
})
ipcMain.on('win:resizeEnd', stopResize)
ipcMain.on('win:close', () => win && win.close())

// ---------------------------------------------------------------- IPC: system
ipcMain.handle('sys:info', async () => {
  const cmd = `
$id  = [Security.Principal.WindowsIdentity]::GetCurrent()
$adm = (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$d = @([System.IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady } | ForEach-Object {
  @{ root = $_.Name.TrimEnd('\\'); label = [string]$_.VolumeLabel; size = [int64]$_.TotalSize; free = [int64]$_.TotalFreeSpace } })
@{ isAdmin = [bool]$adm; drives = $d } | ConvertTo-Json -Compress -Depth 4`
  try {
    const info = JSON.parse(await runPs(cmd))
    return {
      isAdmin: !!info.isAdmin,
      drives: Array.isArray(info.drives) ? info.drives : [info.drives].filter(Boolean),
      version: app.getVersion(),
    }
  } catch (err) {
    return { isAdmin: false, drives: [], version: app.getVersion(), error: String(err && err.message) }
  }
})

// Relaunch the app elevated (UAC prompt). Resolves false if the user declines.
ipcMain.handle('sys:elevate', async () => {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`
  const args = process.argv.slice(1).map(q).join(',')
  const cmd =
    `try { Start-Process -FilePath ${q(process.execPath)} ` +
    (args ? `-ArgumentList ${args} ` : '') +
    `-Verb RunAs -ErrorAction Stop; 'ok' } catch { 'declined' }`
  try {
    const out = await runPs(cmd, 120000)
    if (out.includes('ok')) {
      app.releaseSingleInstanceLock()
      app.quit()
      return true
    }
  } catch { /* fall through */ }
  return false
})

ipcMain.handle('sys:pickFolders', async () => {
  if (!win) return []
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose project folders to scan',
    properties: ['openDirectory', 'multiSelections'],
  })
  return res.canceled ? [] : res.filePaths
})

// The real .exe to point shortcuts at. The portable build runs from a temp
// unpack folder, so it exposes the original file through this variable.
function launchTarget() {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
}

ipcMain.handle('sys:createShortcut', async () => {
  if (isDev) return { ok: false, error: 'Shortcuts are created from the built app, not the dev build.' }
  try {
    const target = launchTarget()
    const link = path.join(app.getPath('desktop'), 'Sweep.lnk')
    const ok = shell.writeShortcutLink(link, fs.existsSync(link) ? 'replace' : 'create', {
      target,
      cwd: path.dirname(target),
      description: 'Sweep - one-click disk cleanup, by Reverb Solution',
      icon: target,
      iconIndex: 0,
      appUserModelId: APP_ID,
    })
    return ok ? { ok: true, path: link } : { ok: false, error: 'Windows refused to create the shortcut.' }
  } catch (err) {
    return { ok: false, error: String(err && err.message) }
  }
})

ipcMain.handle('sys:openPath', async (_e, target) => {
  if (typeof target !== 'string' || !fs.existsSync(target)) return false
  // Only ever open log files / folders - never executables.
  const ok = fs.statSync(target).isDirectory() || /\.(log|txt)$/i.test(target)
  if (!ok) return false
  await shell.openPath(target)
  return true
})

// Read a run log so the app can show it itself. Same rule as above: log and
// text files only. Long logs (verbose runs) are cut to their last part.
const LOG_READ_LIMIT = 1024 * 1024
ipcMain.handle('sys:readLog', async (_e, target) => {
  try {
    if (typeof target !== 'string' || !/\.(log|txt)$/i.test(target)) return { ok: false, error: 'Not a log file.' }
    const stat = await fs.promises.stat(target)
    if (!stat.isFile()) return { ok: false, error: 'Not a log file.' }
    const start = Math.max(0, stat.size - LOG_READ_LIMIT)
    const handle = await fs.promises.open(target, 'r')
    try {
      const buf = Buffer.alloc(stat.size - start)
      await handle.read(buf, 0, buf.length, start)
      let text = buf.toString('utf8').replace(/^﻿/, '')
      // Started mid-file: drop the partial first line.
      if (start > 0) text = text.slice(text.indexOf('\n') + 1)
      return { ok: true, text, truncated: start > 0, size: stat.size }
    } finally {
      await handle.close()
    }
  } catch (err) {
    return { ok: false, error: err && err.code === 'ENOENT' ? 'The log file no longer exists.' : String(err && err.message) }
  }
})

// ---------------------------------------------------------------- IPC: run
const PHASE_KEYS = ['system', 'update', 'recycle', 'browsers', 'devtools', 'ai', 'projects', 'docker']

ipcMain.handle('run:start', async (_e, opts) => {
  if (child) return { ok: false, error: 'A run is already in progress.' }
  const script = scriptPath()
  if (!fs.existsSync(script)) return { ok: false, error: `cleanup.ps1 not found at ${script}` }

  const o = opts || {}
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-AppMode']
  if (o.dryRun) args.push('-DryRun')
  if (o.verbose) args.push('-VerboseLog')
  if (o.includeNodeModules) args.push('-IncludeNodeModules')
  if (o.includeAIHistory) args.push('-IncludeAIHistory')
  if (o.includeDownloads) args.push('-IncludeDownloads')
  if (o.componentCleanup) args.push('-ComponentCleanup')
  if (o.disableHibernation) args.push('-DisableHibernation')

  const skip = (Array.isArray(o.skip) ? o.skip : []).filter((k) => PHASE_KEYS.includes(k))
  const wanted = Array.isArray(o.scanPaths) ? o.scanPaths : []
  const scanPaths = wanted.filter((p) => typeof p === 'string' && p && !p.includes(',') && fs.existsSync(p))
  if (scanPaths.length) args.push('-ScanPaths', scanPaths.join(','))
  // "Only these folders", but none is there right now (an unplugged drive):
  // search nothing. Without -ScanPaths the script would use its default folders.
  else if (wanted.length && !skip.includes('projects')) skip.push('projects')
  if (skip.length) args.push('-Skip', skip.join(','))

  // The portable build unpacks into %TEMP% - never let the cleanup eat the app.
  args.push('-ProtectPaths', path.dirname(process.execPath))

  cancelled = false
  childIsLive = !o.dryRun
  try {
    child = spawn(POWERSHELL, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (err) {
    // Blocked by policy or antivirus: Node throws here instead of emitting 'error'.
    child = null
    return { ok: false, error: `Windows PowerShell could not be started: ${String(err && err.message)}` }
  }

  let buf = ''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    buf += chunk
    let nl
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line.startsWith('@@')) continue
      try { send(JSON.parse(line.slice(2))) } catch { /* ignore malformed line */ }
    }
  })
  let errBuf = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (c) => { errBuf = (errBuf + c).slice(-4000) })

  child.on('error', (err) => {
    child = null
    send({ t: 'exit', code: -1, cancelled, error: String(err.message) })
  })
  child.on('close', (code) => {
    const wasLive = childIsLive
    child = null
    if (cancelled && wasLive) {
      // A cancelled live run may have left Windows Update services stopped.
      runPs("'wuauserv','bits','cryptsvc' | ForEach-Object { Start-Service $_ -ErrorAction SilentlyContinue }", 60000)
        .catch(() => {})
    }
    send({ t: 'exit', code, cancelled, error: code && !cancelled ? errBuf.trim().slice(-600) : undefined })
  })

  return { ok: true }
})

ipcMain.handle('run:cancel', async () => {
  if (!child) return false
  cancelled = true
  killChild()
  return true
})

// ---------------------------------------------------------------- updates
initUpdater({ getWindow: () => win, isBusy: () => !!child })

// ---------------------------------------------------------------- lifecycle
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.whenReady().then(createWindow)
  app.on('window-all-closed', () => {
    killChild()
    app.quit()
  })
}
