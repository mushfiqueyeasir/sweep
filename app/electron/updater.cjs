// Sweep - update module.
// Checks the project's GitHub releases for a newer version, downloads the
// installer in the background and swaps it in on restart. The installed app
// updates itself; the portable build cannot replace its own file, so there it
// only reports the new version and opens the download.
const { app, ipcMain, shell } = require('electron')

const REPO_URL = 'https://github.com/mushfiqueyeasir/sweep'
const RELEASES_URL = `${REPO_URL}/releases/latest`
const PORTABLE_URL = `${REPO_URL}/releases/latest/download/Sweep-Portable.exe`

const isPortable = !!process.env.PORTABLE_EXECUTABLE_FILE
const mode = !app.isPackaged ? 'dev' : isPortable ? 'portable' : 'installed'

/**
 * @typedef {'idle'|'checking'|'current'|'available'|'downloading'|'ready'|'error'} Status
 * @type {{ status: Status, mode: string, current: string, version: string|null, notes: string|null,
 *          percent: number, checkedAt: number|null, error: string|null }}
 */
const state = {
  status: 'idle',
  mode,
  current: app.getVersion(),
  version: null,
  notes: null,
  percent: 0,
  checkedAt: null,
  error: null,
}

let getWindow = () => null
let isBusy = () => false
/** @type {import('electron-updater').AppUpdater | null} */
let updater = null

function push(patch) {
  Object.assign(state, patch)
  const win = getWindow()
  if (win && !win.isDestroyed()) win.webContents.send('update:state', state)
}

// Release notes arrive as HTML (or a list of them); the UI wants a few plain lines.
function plainNotes(notes) {
  const raw = Array.isArray(notes) ? notes.map((n) => n && n.note).filter(Boolean).join('\n') : notes
  if (typeof raw !== 'string') return null
  const text = raw
    .replace(/<\/(p|li|h\d|div)>|<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split('\n').map((l) => l.trim()).filter(Boolean)
    // "Full Changelog: https://..." lines are noise inside the app.
    .filter((l) => !/^(\*\*)?full changelog/i.test(l))
    .join('\n')
  return text ? text.slice(0, 1200) : null
}

function friendly(err) {
  const msg = String((err && err.message) || err || '')
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_NAME_NOT_RESOLVED|net::/i.test(msg)) {
    return 'Could not reach GitHub. Check your internet connection and try again.'
  }
  if (/404|latest\.yml|Cannot find/i.test(msg)) return 'No published update was found. Try again later.'
  if (/sha512|checksum/i.test(msg)) return 'The download was damaged on the way. Try again.'
  return msg.split('\n')[0].slice(0, 200) || 'The update failed.'
}

function load() {
  if (updater || mode === 'dev') return updater
  try {
    updater = require('electron-updater').autoUpdater
  } catch {
    return null
  }
  // Stated here as well as in the packaged config, so the portable build
  // checks the same place.
  updater.setFeedURL({ provider: 'github', owner: 'mushfiqueyeasir', repo: 'sweep' })
  updater.autoDownload = false
  // A downloaded update that was not installed from the button goes in when
  // the app next closes.
  updater.autoInstallOnAppQuit = mode === 'installed'
  updater.allowDowngrade = false
  updater.logger = null

  updater.on('checking-for-update', () => push({ status: 'checking', error: null }))
  updater.on('update-available', (info) => push({
    status: 'available', version: info.version, notes: plainNotes(info.releaseNotes), percent: 0, checkedAt: Date.now(),
  }))
  updater.on('update-not-available', () => push({ status: 'current', version: null, notes: null, checkedAt: Date.now() }))
  updater.on('download-progress', (p) => push({ status: 'downloading', percent: Math.max(0, Math.min(100, Math.round(p.percent || 0))) }))
  updater.on('update-downloaded', (info) => push({ status: 'ready', version: info.version, percent: 100 }))
  updater.on('error', (err) => push({ status: 'error', error: friendly(err) }))
  return updater
}

async function check() {
  if (mode === 'dev') {
    push({ status: 'error', error: 'Updates work in the installed app, not in the dev build.' })
    return state
  }
  if (['checking', 'downloading', 'ready'].includes(state.status)) return state
  const u = load()
  if (!u) {
    push({ status: 'error', error: 'The update module is missing from this build.' })
    return state
  }
  try {
    await u.checkForUpdates()
  } catch (err) {
    push({ status: 'error', error: friendly(err) })
  }
  return state
}

async function download() {
  if (state.status !== 'available') return state
  // The portable build is a single file the user keeps wherever they like:
  // hand them the new one instead of installing over it.
  if (mode !== 'installed') {
    await shell.openExternal(PORTABLE_URL)
    return state
  }
  const u = load()
  if (!u) return state
  push({ status: 'downloading', percent: 0, error: null })
  try {
    await u.downloadUpdate()
  } catch (err) {
    push({ status: 'error', error: friendly(err) })
  }
  return state
}

function install() {
  if (state.status !== 'ready' || !updater) return { ok: false, error: 'No update is ready to install.' }
  if (isBusy()) return { ok: false, error: 'Wait for the current scan or cleanup to finish first.' }
  // Silent install, then start the new version.
  setImmediate(() => updater.quitAndInstall(true, true))
  return { ok: true }
}

/**
 * @param {{ getWindow: () => import('electron').BrowserWindow | null, isBusy: () => boolean }} deps
 */
function initUpdater(deps) {
  getWindow = deps.getWindow
  isBusy = deps.isBusy
  ipcMain.handle('update:state', () => state)
  ipcMain.handle('update:check', check)
  ipcMain.handle('update:download', download)
  ipcMain.handle('update:install', install)
  ipcMain.handle('update:openReleases', async () => { await shell.openExternal(RELEASES_URL); return true })
}

module.exports = { initUpdater }
