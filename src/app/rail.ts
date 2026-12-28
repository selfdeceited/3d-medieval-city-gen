import { el } from './form.ts'
import { ICONS } from './ui/icons.ts'
import { svg } from './ui/svg.ts'

/** An icon in a box of 16, drawn with lines. */
export const drawing = (d: string) => svg('svg', { viewBox: '0 0 16 16', class: 'icon', 'aria-hidden': 'true' }, svg('path', { d }))

export { ICONS, svg }

export interface Stop { id: string; name: string; /** When the name on the strip is a short one. */ title?: string; icon: keyof typeof ICONS; page: HTMLElement }

/** A strip of icons. The pressed one has its page open; pressed again, it closes the page. */
export class Rail {
  readonly root: HTMLElement
  open: string | null
  private readonly buttons: HTMLButtonElement[]
  private readonly stops: readonly Stop[]
  private readonly changed: (open: Stop | null) => void
  private readonly key: string | null

  /** With a `key` the browser remembers the open page. */
  constructor(label: string, stops: readonly Stop[], first: string | null, changed: (open: Stop | null) => void = () => {}, key: string | null = null) {
    this.stops = stops
    this.changed = changed
    this.key = key
    this.buttons = stops.map(s => { const b = el('button', { type: 'button', title: s.title ?? s.name, onclick: () => this.show(this.open === s.id ? null : s.id) }, drawing(ICONS[s.icon]), el('span', {}, s.name)); b.dataset.stop = s.id; return b })
    this.root = el('nav', { className: 'rail', ariaLabel: label }, ...this.buttons)
    const kept = key === null ? null : localStorage.getItem(key)
    this.open = kept === '' ? null : stops.some(s => s.id === kept) ? kept : first
    this.apply()
  }
  show(id: string | null): void {
    this.open = id
    if (this.key !== null) localStorage.setItem(this.key, id ?? '')
    this.apply()
  }
  private apply(): void {
    this.stops.forEach((s, i) => { const on = s.id === this.open; s.page.hidden = !on; this.buttons[i]!.setAttribute('aria-expanded', String(on)) })
    this.changed(this.stops.find(s => s.id === this.open) ?? null)
  }
}
