import { useCallback, useEffect, useRef, useState } from 'react'
import { bridge } from './bridge'
import type { UpdateState } from './types'

const BLANK: UpdateState = { status: 'idle', mode: 'installed', current: '', version: null, notes: null, percent: 0, checkedAt: null, error: null }

/**
 * The renderer's view of the update module in the main process: its live
 * state, plus the actions. With `auto` on it checks once shortly after launch.
 */
export function useUpdater(auto: boolean) {
  const [state, setState] = useState<UpdateState>(BLANK)
  const [installError, setInstallError] = useState<string | null>(null)
  const checkedOnLaunch = useRef(false)

  useEffect(() => {
    let alive = true
    void bridge.update.state().then((s) => { if (alive) setState(s) })
    const off = bridge.update.onState((s) => setState({ ...s }))
    return () => { alive = false; off() }
  }, [])

  // Quietly, a few seconds in, so it never competes with the opening scan.
  useEffect(() => {
    if (!auto || checkedOnLaunch.current) return
    const id = window.setTimeout(() => {
      checkedOnLaunch.current = true
      void bridge.update.state().then((s) => { if (s.mode !== 'dev' && s.status === 'idle') void bridge.update.check() })
    }, 4000)
    return () => window.clearTimeout(id)
  }, [auto])

  const check = useCallback(() => { setInstallError(null); void bridge.update.check().then((s) => setState({ ...s })) }, [])
  const download = useCallback(() => { setInstallError(null); void bridge.update.download().then((s) => setState({ ...s })) }, [])
  const install = useCallback(() => {
    void bridge.update.install().then((r) => setInstallError(r.ok ? null : r.error ?? 'Could not install the update.'))
  }, [])
  const openReleases = useCallback(() => { void bridge.update.openReleases() }, [])

  /** True once a newer version is known: found, downloading or ready to install. */
  const pending = state.status === 'available' || state.status === 'downloading' || state.status === 'ready'

  return { state, pending, installError, check, download, install, openReleases }
}

export type Updater = ReturnType<typeof useUpdater>
