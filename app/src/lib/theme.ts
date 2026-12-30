import { useLayoutEffect } from 'react'

/** What the user picked. 'system' follows Windows, live. */
export type Theme = 'light' | 'dark' | 'system'

const THEMES: readonly Theme[] = ['light', 'dark', 'system']
export const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme)

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

/** Colours are CSS variables in index.css, chosen by this one attribute. */
function apply(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

/** Applied before the first paint, so the window never opens in the wrong theme. */
export function useTheme(theme: Theme) {
  useLayoutEffect(() => {
    apply(theme)
    if (theme !== 'system') return
    const follow = () => apply('system')
    systemDark.addEventListener('change', follow)
    return () => systemDark.removeEventListener('change', follow)
  }, [theme])
}
