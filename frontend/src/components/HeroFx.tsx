'use client'

import { useEffect } from 'react'
import { animate, stagger } from 'motion'

const OUT_EXPO = [0.16, 1, 0.3, 1] as const
const OUT_CUBIC = [0.22, 1, 0.36, 1] as const
const OUT_QUAD = [0.25, 1, 0.5, 1] as const
/** Everything starts this long after the page is interactive. */
const START = 0.5

/**
 * Hero choreography for the app-window recreation, the same beats the
 * desktop app plays when a scan finishes: the gauge jolts, the gold arc
 * draws, the number counts up, the headline words rise out of their masks
 * and the button pops in.
 *
 * Renders nothing. The markup it animates is server-rendered, and stays
 * fully visible without JavaScript or with reduced motion (see the
 * `scripting` media query in AppWindow.module.css).
 */
export function HeroFx({ target = 'app-window' }: { target?: string }) {
  useEffect(() => {
    const root = document.getElementById(target)
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const all = (name: string) => Array.from(root.querySelectorAll<HTMLElement | SVGElement>(`[data-fx="${name}"]`))
    const num = root.querySelector<HTMLElement>('[data-fx="num"]')
    const final = num?.dataset.value ?? num?.textContent ?? ''
    const end = Number.parseFloat(final)
    const decimals = (final.split('.')[1] ?? '').length

    const ring = all('ring')
    const arcs = all('arc')
    const words = all('word')
    const cta = all('cta')
    const touched = [...ring, ...arcs, ...words, ...cta]
    const running: { stop: () => void }[] = []

    if (ring.length) running.push(animate(ring, { scale: [0.92, 1] }, { type: 'spring', duration: 1.1, bounce: 0.6, delay: START }))
    if (arcs.length) {
      running.push(animate(arcs, { opacity: [0, 1] }, { duration: 1.3, ease: OUT_CUBIC, delay: START + 0.1 }))
      running.push(animate(1000, 600, {
        duration: 1.3, ease: OUT_CUBIC, delay: START + 0.1,
        onUpdate: (v) => arcs.forEach((a) => { a.style.strokeDashoffset = String(v) }),
      }))
    }
    if (num && Number.isFinite(end)) {
      running.push(animate(0, end, {
        duration: 1.3, ease: OUT_QUAD, delay: START + 0.1,
        onUpdate: (v) => { num.textContent = v.toFixed(decimals) },
        onComplete: () => { num.textContent = final },
      }))
    }
    if (words.length) {
      running.push(animate(
        words,
        { y: ['120%', '0%'], rotate: [5, 0], opacity: [0, 1] },
        { duration: 0.85, ease: OUT_EXPO, delay: stagger(0.07, { startDelay: START + 0.2 }) },
      ))
    }
    if (cta.length) {
      running.push(animate(cta, { scale: [0.6, 1], opacity: [0, 1] }, { type: 'spring', duration: 0.9, bounce: 0.5, delay: START + 0.6 }))
    }

    return () => {
      running.forEach((a) => a.stop())
      // Hand the elements back to the stylesheet exactly as it had them.
      touched.forEach((el) => {
        for (const prop of ['transform', 'opacity', 'stroke-dashoffset']) el.style.removeProperty(prop)
      })
      if (num) num.textContent = final
    }
  }, [target])

  return null
}
