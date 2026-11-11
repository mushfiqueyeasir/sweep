'use client'

import { useEffect } from 'react'
import gsap from 'gsap'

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

    const num = root.querySelector<HTMLElement>('[data-fx="num"]')
    const final = num?.dataset.value ?? num?.textContent ?? ''
    const end = Number.parseFloat(final)
    const decimals = (final.split('.')[1] ?? '').length

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ delay: 0.5, defaults: { ease: 'power4.out' } })
      tl.fromTo('[data-fx="ring"]', { scale: 0.92 }, { scale: 1, duration: 1.1, ease: 'elastic.out(1, 0.45)' }, 0)
      tl.fromTo(
        '[data-fx="arc"]',
        { strokeDashoffset: 1000, opacity: 0 },
        { strokeDashoffset: 600, opacity: 1, duration: 1.3, ease: 'power3.out' },
        0.1,
      )
      if (num && Number.isFinite(end)) {
        const counter = { v: 0 }
        tl.to(counter, {
          v: end, duration: 1.3, ease: 'power2.out',
          onUpdate: () => { num.textContent = counter.v.toFixed(decimals) },
          onComplete: () => { num.textContent = final },
        }, 0.1)
      }
      tl.fromTo(
        '[data-fx="word"]',
        { yPercent: 120, rotate: 5, opacity: 0 },
        { yPercent: 0, rotate: 0, opacity: 1, duration: 0.85, stagger: 0.07 },
        0.2,
      )
      tl.fromTo('[data-fx="cta"]', { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.9, ease: 'elastic.out(1, 0.55)' }, 0.6)
    }, root)

    return () => {
      ctx.revert()
      if (num) num.textContent = final
    }
  }, [target])

  return null
}
