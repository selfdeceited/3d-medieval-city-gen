import { language, tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, cx, Icon } from './controls.tsx'
import { Flag } from './Flag.tsx'
import { ICONS } from './icons.ts'
import { Links } from './Links.tsx'
import { Tongue } from './Tongue.tsx'

export type ModeId = 'plan' | 'city' | 'walk' | 'photo' | 'table'
/** What a mode does on this page: it leads to an address or acts at once. With neither, it cannot be taken now, and `why` tells the reason. */
export interface Way { href?: string; act?: () => void; why?: string }
const MODES: readonly (readonly [id: ModeId, button: string, icon: keyof typeof ICONS, name: string, title: string])[] = [
  ['plan', 'to-plan', 'street', tr('Plan'), tr('Name, streets, walls, castle and districts of this city')],
  ['city', 'to-city', 'town', tr('City##mode'), tr('The whole city in 3D')],
  ['walk', 'walk', 'walk', tr('Walk'), tr('Walk the streets at eye level')],
  ['photo', 'photo', 'camera', tr('Photo'), tr('Full screen without panels, with music. The camera can be locked. Key P')],
  ['table', 'table', 'board', tr('Battle map'), tr('A view straight down with a grid, and a picture for a virtual tabletop')],
]

/** The top of both pages: whose city it is, the ways to see it, and what is done with it. */
export function Bar({ name, facts, mode, ways, className, children }: { name: string; facts?: string; mode: ModeId; ways: Record<ModeId, Way>; className?: string; children: ReactNode }) {
  const look = (on: boolean) => cx('grid min-h-8.5 content-center justify-items-center rounded-md px-3 text-center max-lg:px-2 max-md:min-h-11.5 max-md:gap-0.75 max-md:px-0.5 max-md:text-[11.5px]/[1.1]', on ? 'bg-accent font-semibold text-on-accent' : 'text-muted not-disabled:hover:bg-raised not-disabled:hover:text-chalk disabled:cursor-default disabled:opacity-50')
  return (
    <header id="bar" className={cx('z-5 flex min-h-13 items-center gap-x-3 border-b border-line bg-ink px-3.5 max-md:flex-wrap max-md:gap-y-1 max-md:px-2.5 max-md:py-1.5', className)}>
      <div className="title min-w-0 flex-1 basis-0">
        <h1 id="city-name" title={name} className="truncate font-display text-xl/[1.2] max-md:text-lg/[1.2]">{name}</h1>
        {facts !== undefined && <p id="city-facts" title={facts} className="truncate text-xs/[1.25] text-muted">{facts}</p>}
      </div>
      <nav id="modes" aria-label={tr('Ways to see the city')} className="flex flex-none gap-0.5 rounded-lg bg-well p-0.75 max-md:order-last max-md:grid max-md:w-full max-md:grid-cols-5">
        {MODES.map(([id, button, icon, text, title]) => {
          const { href, act, why } = ways[id], on = id === mode, inside = <><Icon d={ICONS[icon]} size={19} className="md:hidden" />{text}</>
          return href && !on ? <a key={id} id={button} href={href} title={title} className={look(on)}>{inside}</a> : <button key={id} id={button} type="button" title={why ?? title} aria-current={on ? 'page' : undefined} disabled={!on && !act} onClick={on ? undefined : act} className={look(on)}>{inside}</button>
        })}
      </nav>
      <div className="flex flex-1 basis-0 items-center justify-end gap-1.5 max-md:flex-none">{children}</div>
    </header>
  )
}

/** A word that gives way to its picture where the bar is narrow. */
export const Word = ({ children }: { children: string }) => <span className="whitespace-nowrap max-lg:hidden">{children}</span>

/** A button of the bar with a sheet under it. What lies on the sheet stays there while it is closed. */
export function Menu({ id, title, face, wide = false, children }: { id: string; title: string; face: ReactNode; wide?: boolean; children: ReactNode | ((close: () => void) => ReactNode) }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current!.contains(e.target as Node)) setOpen(false) }
    // Esc belongs to the sheet as long as it is open, not to the city behind it.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current!.focus() } }
    addEventListener('pointerdown', away, true)
    addEventListener('keydown', key, true)
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true) }
  }, [open])
  return (
    <div ref={box} className="md:relative">
      <Button ref={button} id={id} aria-expanded={open} aria-controls={`${id}-sheet`} aria-label={title} title={title} onClick={() => setOpen(!open)} className="flex min-h-9 items-center gap-1.75 px-2.5! aria-expanded:border-accent">{face}</Button>
      <div id={`${id}-sheet`} hidden={!open} className={cx('absolute top-[calc(100%+12px)] right-0 max-h-[calc(100dvh-76px)] overflow-y-auto rounded-xl border border-line bg-ink shadow-float [scrollbar-width:thin] max-md:inset-x-2.5 max-md:top-13 max-md:w-auto', wide ? 'w-85 p-4' : 'w-75 p-1.5')}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>
    </div>
  )
}
/** A line of such a sheet: what it does, and a word more. */
export function MenuLine({ id, icon, name, more, disabled, onClick }: { id: string; icon: keyof typeof ICONS; name: string; more: string; disabled?: boolean; onClick: () => void }) {
  return <button id={id} type="button" disabled={disabled} onClick={onClick} className="grid w-full grid-cols-[auto_1fr] items-center gap-x-3 rounded-lg px-2.5 py-2 text-left not-disabled:hover:bg-raised disabled:cursor-default disabled:opacity-50"><Icon d={ICONS[icon]} size={20} /><span>{name}<small className="block text-xs text-muted">{more}</small></span></button>
}

/** What is set once and for the whole program: the language, how the page draws, the keys and where it comes from. */
export function Gear({ keys, children }: { keys: readonly string[]; children?: ReactNode }) {
  const head = 'font-semibold'
  return (
    <Menu id="gear" title={tr('Language, graphics and help')} wide face={<><Flag lang={language()} /><Icon d={ICONS.gear} size={18} /></>}>
      <div className="grid gap-4.5">
        <section className="grid gap-2"><h2 className={head}>{tr('Language')}</h2><Tongue /></section>
        {children}
        <section id="help" className="grid gap-1.5"><h2 className={head}>{tr('Mouse and keys')}</h2>{keys.map(k => <p key={k} className="text-muted">{k}</p>)}</section>
        <section className="flex flex-wrap gap-2 border-t border-line pt-4"><Links /></section>
      </div>
    </Menu>
  )
}
