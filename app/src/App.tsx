import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, stagger } from 'motion/react'
import { sfx } from './lib/sound'
import { useCleaner } from './lib/useCleaner'
import { useTheme } from './lib/theme'
import { useUpdater } from './lib/useUpdater'
import { AboutView } from './components/AboutView'
import { Backdrop, Lightning, ResizeGrips, WindowControls } from './components/Chrome'
import { bridge } from './lib/bridge'
import { ConfirmDialog } from './components/ConfirmDialog'
import { OUT_EXPO } from './components/fx'
import { HomeView } from './components/HomeView'
import { LogViewer } from './components/LogViewer'
import { SettingsView } from './components/SettingsView'
import { Sidebar, type View } from './components/Sidebar'

export default function App() {
  const cleaner = useCleaner()
  const { stage, options } = cleaner.state
  const updater = useUpdater(options.autoUpdate)
  useTheme(options.theme)
  const [view, setView] = useState<View>('home')
  const [confirming, setConfirming] = useState(false)
  const [logFile, setLogFile] = useState<string | null>(null)
  const [strike, setStrike] = useState(0)
  const [maximized, setMaximized] = useState(false)
  useEffect(() => bridge.onWindowState((s) => setMaximized(s.maximized)), [])
  const prevStage = useRef(stage)
  const autoScanned = useRef(false)

  // Scan on launch, like the mockup: open the app, see what you can reclaim.
  useEffect(() => {
    if (!options.autoScan) return
    const id = window.setTimeout(() => {
      if (autoScanned.current) return
      autoScanned.current = true
      void cleaner.scan()
    }, 700)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { sfx.setEnabled(options.sound) }, [options.sound])

  // Only a minimised window stops animating. A window that is merely out of
  // focus is still on screen, so it keeps moving: pausing there froze the
  // gauge mid-run and left entrance animations (the main button) stuck
  // invisible until the window was clicked. The attribute pauses the CSS
  // loops; scripted animation runs on animation frames, which a hidden
  // window does not get.
  useEffect(() => {
    const sync = () => document.documentElement.toggleAttribute('data-asleep', document.hidden)
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  // Opening sequence: the panes drop in and settle, the nav cascades.
  const shell = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!shell.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = shell.current
    const ease = OUT_EXPO
    const intro = [
      animate(el.querySelectorAll('.gs-sidebar'), { x: [-70, 0], opacity: [0, 1], scale: [0.94, 1] }, { duration: 1.1, ease }),
      animate(el.querySelectorAll('.gs-pane'), { y: [40, 0], opacity: [0, 1], scale: [0.96, 1] }, { duration: 1.1, ease, delay: 0.08 }),
      animate(el.querySelectorAll('.gs-nav'), { x: [-24, 0], opacity: [0, 1] }, { duration: 0.7, ease, delay: stagger(0.08, { startDelay: 0.35 }) }),
    ]
    // Finish rather than freeze: a pane must never be left half faded in.
    return () => intro.forEach((a) => a.complete())
  }, [])

  // Sound cues: a spark when work starts, a chime when the scan lands, thunder at the end.
  // Nothing plays while it is working.
  useEffect(() => {
    const prev = prevStage.current
    prevStage.current = stage
    if (prev === stage) return
    if (stage === 'scanning' || stage === 'cleaning') {
      sfx.zap()
      return
    }
    if (stage === 'scanned') sfx.chime()
    if (stage === 'done') {
      sfx.thunder()
      setStrike((n) => n + 1)
      setView('home')
    }
  }, [stage])

  return (
    // The window is transparent: this padded wrapper is the (invisible) margin
    // that holds the shadow and the resize grips, and the shell inside it is
    // the app's real, rounded outline.
    <div className={maximized ? 'relative h-full' : 'relative h-full p-2'}>
      {!maximized && <ResizeGrips />}
    <div
      ref={shell}
      className={
        'relative flex h-full gap-3 overflow-hidden p-3 max-md:flex-col max-md:gap-2 max-md:p-2 ' +
        (maximized ? '' : 'rounded-[42px] shadow-shell max-md:rounded-[32px]')
      }
    >
      <Backdrop />
      <WindowControls />
      <Sidebar view={view} onView={setView} cleaner={cleaner} updateReady={updater.pending} />

      <main className="gs-pane glass relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden rounded-[30px] max-md:rounded-[24px]">
        <Lightning busy={cleaner.busy} strike={strike} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            className="relative h-full"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            {view === 'home' && <HomeView cleaner={cleaner} onAskClean={() => setConfirming(true)} onOpenLog={setLogFile} />}
            {view === 'settings' && <SettingsView cleaner={cleaner} updater={updater} />}
            {view === 'about' && <AboutView cleaner={cleaner} onOpenLog={setLogFile} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {confirming && <ConfirmDialog key="confirm" cleaner={cleaner} onClose={() => setConfirming(false)} />}
        {logFile && <LogViewer key="log" path={logFile} onClose={() => setLogFile(null)} />}
      </AnimatePresence>
    </div>
    </div>
  )
}
