import { ArrowRight, House, Info, Minus, Settings, Square, Volume2, X, Zap } from 'lucide-react'
import { Bolt } from './Bolt'
import { Lightning } from './Lightning'
import { HeroFx } from './HeroFx'
import s from './AppWindow.module.css'

const R = 132
const C = 170
const STROKE = 15

/**
 * A live HTML/SVG recreation of the Sweep window in its "scan finished"
 * state. Everything is sized in em against a container-relative font size,
 * so the whole window scales with its column; below ~680px of room it
 * switches to the app's own stacked phone layout.
 *
 * It is an illustration: exposed to assistive tech as a single image, with
 * no focusable controls inside.
 */
export function AppWindow({ amount = '18.3', unit = 'GB' }: { amount?: string; unit?: string }) {
  return (
    <div className={s.stage}>
      <div
        id="app-window"
        className={s.win}
        role="img"
        aria-label={`The Sweep app window. A gold ring gauge reads ${amount} ${unit} ready to reclaim, next to the headline "Free up space, boost performance" and a Clean Now button.`}
      >
        <div className={s.side}>
          <span className={s.logo}>
            <Bolt size="100%" />
          </span>
          <ul className={s.nav}>
            <li className={`${s.navItem} ${s.navActive}`}>
              <House size="1.3em" strokeWidth={2.4} fill="currentColor" />
              <span>Home</span>
            </li>
            <li className={s.navItem}>
              <Settings size="1.3em" strokeWidth={1.8} />
              <span>Settings</span>
            </li>
            <li className={s.navItem}>
              <Info size="1.3em" strokeWidth={1.8} />
              <span>About</span>
            </li>
          </ul>
          <div className={s.sideFoot}>
            <span className={s.status}>
              <i className={s.dot} />
              Ready
            </span>
            <span className={s.mute}>
              <Volume2 size="1.05em" />
            </span>
          </div>
        </div>

        <div className={s.pane}>
          <Lightning variant="pane" />
          <div className={s.controls}>
            <Minus size="1.05em" strokeWidth={1.75} />
            <Square size="0.8em" strokeWidth={1.75} />
            <X size="1.1em" strokeWidth={1.75} />
          </div>

          <div className={s.home}>
            <div className={s.ring} data-fx="ring">
              <div className={s.halo} />
              <svg viewBox="0 0 340 340" className={`${s.layer} ${s.orbitA}`}>
                <circle cx={C} cy={C} r={164} fill="none" stroke="#f5b000" strokeOpacity="0.6" strokeWidth="1.4" strokeDasharray="2 14" strokeLinecap="round" />
              </svg>
              <svg viewBox="0 0 340 340" className={`${s.layer} ${s.orbitB}`}>
                <circle cx={C} cy={C} r={154} fill="none" stroke="#ffffff" strokeOpacity="0.95" strokeWidth="1.5" strokeDasharray="60 22 8 22" strokeLinecap="round" />
              </svg>
              <svg viewBox="0 0 340 340" className={s.layer}>
                <defs>
                  <linearGradient id="sweep-ring-g" x1="0.2" y1="0" x2="0.9" y2="1">
                    <stop offset="0" stopColor="#ffe45a" />
                    <stop offset="0.55" stopColor="#ffc61a" />
                    <stop offset="1" stopColor="#f5a300" />
                  </linearGradient>
                </defs>
                <circle cx={C} cy={C} r={R} fill="none" stroke="#d5d7e0" strokeWidth={STROKE} />
                <circle cx={C} cy={C} r={R} fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth={STROKE - 9} />
                {/* glow = a wider, fainter copy of the arc; far cheaper than a blur filter */}
                <circle
                  className={s.arc} data-fx="arc" pathLength={1000}
                  cx={C} cy={C} r={R} fill="none" stroke="#ffc61a" strokeOpacity="0.22" strokeWidth={STROKE + 12} strokeLinecap="round"
                  transform={`rotate(-90 ${C} ${C})`}
                />
                <circle
                  className={s.arc} data-fx="arc" pathLength={1000}
                  cx={C} cy={C} r={R} fill="none" stroke="url(#sweep-ring-g)" strokeWidth={STROKE} strokeLinecap="round"
                  transform={`rotate(-90 ${C} ${C})`}
                />
              </svg>
              <div className={s.disc}>
                <Bolt size="2em" />
                <span className={s.amount}>
                  <span data-fx="num" data-value={amount}>{amount}</span>
                  <span className={s.unit}>{unit}</span>
                </span>
                <span className={s.caption}>Ready to reclaim</span>
              </div>
            </div>

            <div className={s.copy}>
              <p className={s.title}>
                <Word>Free</Word> <Word>up</Word> <Word>space,</Word>
                <br />
                <Word gold>boost</Word> <Word>performance</Word>
              </p>
              <p className={s.body}>Clean junk files, caches and more.</p>
              <span className={s.ctaWrap} data-fx="cta">
                <span className={s.cta}>
                  <Zap size="1.15em" fill="currentColor" strokeWidth={1.5} />
                  Clean Now
                  <ArrowRight size="1.1em" strokeWidth={2} />
                </span>
              </span>
              <span className={s.links}>
                <span>Review what was found</span>
                <span>Rescan</span>
              </span>
            </div>
          </div>
        </div>
      </div>
      <HeroFx />
    </div>
  )
}

function Word({ children, gold }: { children: string; gold?: boolean }) {
  return (
    <span className={s.mask}>
      <span className={`${s.word} ${gold ? 'gold' : ''}`} data-fx="word">
        {children}
      </span>
    </span>
  )
}
