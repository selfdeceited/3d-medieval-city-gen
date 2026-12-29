import { useState, type ReactNode } from 'react'
import { cx, Icon } from './controls.tsx'
import { ICONS } from './icons.ts'

export interface Stop { id: string; name: string; /** When the name on the strip is a short one. */ title?: string; icon: keyof typeof ICONS }

/** A strip of icons. The pressed one has its page open; pressed again, it closes the page. */
export function Rail({ label, stops, open, across = false, head, onOpen }: { label: string; stops: readonly Stop[]; open: string | null; /** Lies instead of standing. */ across?: boolean; head?: ReactNode; onOpen: (id: string | null) => void }) {
  return (
    <nav aria-label={label} className={cx('flex flex-none gap-0.75', across ? 'items-center rounded-xl bg-raised px-1.25 py-0.75 max-md:overflow-auto' : 'flex-col p-1.5 max-md:flex-row max-md:overflow-auto')}>
      {head}
      {stops.map(s => (
        <button key={s.id} type="button" title={s.title ?? s.name} data-stop={s.id} aria-expanded={open === s.id} onClick={() => onOpen(open === s.id ? null : s.id)}
          className={cx('grid content-center justify-items-center gap-0.75 rounded-lg py-1 text-[11.5px] leading-[1.1]', across ? 'min-h-11.5 w-14 flex-none max-md:w-auto max-md:flex-[1_0_44px]' : 'min-h-13.5 w-15.5 max-md:min-h-11.5 max-md:w-auto max-md:flex-[1_0_44px]',
            open === s.id ? 'bg-accent text-on-accent' : cx('text-muted hover:text-chalk', across ? 'hover:bg-line' : 'hover:bg-raised'))}>
          <Icon d={ICONS[s.icon]} size={21} /><span>{s.name}</span>
        </button>
      ))}
    </nav>
  )
}

/** The open page of a strip, remembered by the browser. A page that is not on this strip gives way to the first one. */
export function useKept(key: string, stops: readonly Stop[], first: string | null): [string | null, (id: string | null) => void] {
  const [open, setOpen] = useState<string | null>(() => { const kept = localStorage.getItem(key); return kept === null ? first : kept || null })
  return [open === null || stops.some(s => s.id === open) ? open : first, id => { localStorage.setItem(key, id ?? ''); setOpen(id) }]
}
