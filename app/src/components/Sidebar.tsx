import { motion } from 'motion/react'
import { Home, Info, Settings, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import type { Cleaner, Stage } from '../lib/useCleaner'
import { sfx } from '../lib/sound'
import { Bolt, SPRING, cn } from './ui'

export type View = 'home' | 'settings' | 'about'

const NAV: { key: View; label: string; icon: LucideIcon }[] = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'settings', label: 'Settings', icon: Settings },
  { key: 'about', label: 'About', icon: Info },
]

const STATUS: Record<Stage, { label: string; dot: string; pulse?: boolean }> = {
  idle: { label: 'Ready', dot: 'bg-ok' },
  scanning: { label: 'Scanning', dot: 'bg-bolt-deep', pulse: true },
  scanned: { label: 'Ready', dot: 'bg-ok' },
  cleaning: { label: 'Cleaning', dot: 'bg-bolt-deep', pulse: true },
  done: { label: 'All clean', dot: 'bg-ok' },
}

export function Sidebar({ view, onView, cleaner, updateReady }: { view: View; onView: (v: View) => void; cleaner: Cleaner; updateReady?: boolean }) {
  const status = STATUS[cleaner.state.stage]
  const sound = cleaner.state.options.sound

  return (
    <aside className="gs-sidebar glass drag relative z-10 flex w-[186px] shrink-0 flex-col rounded-[30px] px-3.5 pt-9 pb-3.5 max-md:order-last max-md:w-full max-md:flex-row max-md:items-center max-md:gap-2 max-md:rounded-[24px] max-md:p-2">
      <motion.div
        className="mb-9 ml-4 w-fit max-md:hidden"
        initial={{ scale: 0, rotate: -30, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}
        style={{ filter: 'drop-shadow(0 6px 14px rgb(245 168 0 / 0.55))' }}
      >
        <Bolt size={58} />
      </motion.div>

      <nav aria-label="Main" className="no-drag flex flex-col gap-2.5 max-md:min-w-0 max-md:flex-1 max-md:flex-row max-md:gap-1">
        {NAV.map(({ key, label, icon: Icon }) => {
          const active = view === key
          return (
            <button
              key={key}
              onClick={() => { sfx.tap(); onView(key) }}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'gs-nav group relative flex h-[52px] items-center gap-3.5 rounded-2xl px-4 text-[15px] transition-colors duration-200 max-md:h-12 max-md:min-w-0 max-md:flex-1 max-md:justify-center max-md:gap-2 max-md:px-2 max-md:text-sm',
                active ? 'font-semibold text-ink' : 'font-medium text-soft hover:text-ink',
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  transition={SPRING}
                  className="absolute inset-0 rounded-2xl border border-white/90 bg-gradient-to-r from-[#fff3c4] via-white/90 to-white/70 shadow-[0_8px_22px_-10px_rgb(245_168_0/0.55),inset_3px_0_0_#ffc61a]"
                />
              )}
              <Icon size={21} strokeWidth={active ? 2.4 : 1.8} className="relative transition-transform duration-300 ease-out group-hover:-rotate-12 group-hover:scale-110" fill={active && key === 'home' ? 'currentColor' : 'none'} aria-hidden="true" />
              <span className="relative max-[430px]:sr-only">{label}</span>
              {key === 'settings' && updateReady && (
                <span className="relative ml-auto flex size-2.5 max-md:ml-0">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-bolt-deep opacity-70" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-bolt-deep" />
                  <span className="sr-only">Update available</span>
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="no-drag mt-auto flex items-center gap-2 max-md:mt-0">
        <div className="glass-soft flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 text-[13px] font-medium whitespace-nowrap text-soft max-md:hidden" role="status">
          <span className="relative flex size-2.5 shrink-0">
            {status.pulse && <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-70', status.dot)} />}
            <span className={cn('relative inline-flex size-2.5 rounded-full', status.dot)} />
          </span>
          {status.label}
        </div>
        <button
          aria-label={sound ? 'Mute sounds' : 'Unmute sounds'}
          aria-pressed={!sound}
          onClick={() => cleaner.setOption({ sound: !sound })}
          className="glass-soft flex size-11 shrink-0 items-center justify-center rounded-2xl text-soft transition-[color,transform] duration-200 hover:scale-105 hover:text-ink active:scale-95"
        >
          {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
      </div>
    </aside>
  )
}
