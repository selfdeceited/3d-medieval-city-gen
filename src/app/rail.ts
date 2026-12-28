import { el } from './form.ts'

const NS = 'http://www.w3.org/2000/svg'
export const svg = (tag: string, attrs: Record<string, string | number>, ...children: Node[]): SVGElement => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); e.append(...children); return e }
/** An icon in a box of 16, drawn with lines. */
export const drawing = (d: string) => svg('svg', { viewBox: '0 0 16 16', class: 'icon', 'aria-hidden': 'true' }, svg('path', { d }))

export const ICONS = {
  style: 'M2 13.500V7.500l4-4 4 4v6zM10 9h4v4.500h-4M5 13.500V10.500h2v3', house: 'M2 7.500L8 2.500l6 5M3.500 6.500v7h9v-7M6.500 13.500V9.500h3v4', arms: 'M3 2.500h10v5c0 3-2 5-5 6.500-3-1.500-5-3.500-5-6.500zM8 2.500V14', keep: 'M3 14V3h2.500v2h1.500V3h2v2h1.500V3H13v11z', street: 'M4 14L6.500 2M12 14L9.500 2M8 13v-2M8 9V7M8 5V3.500',
  tree: 'M8 14V9M8 10.500a4.250 4.250 0 1 1 0-8.500a4.250 4.250 0 0 1 0 8.500M3.500 14h9', sky: 'M4.500 13a2.750 2.750 0 0 1 0-5.500a3.750 3.750 0 0 1 7.200.9a2.300 2.300 0 0 1 0 4.600zM10.500 4l.8-1.500M13 6l1.500-.7', screen: 'M2 3h12v8.500H2zM5.500 14h5M8 11.500V14',
  dice: 'M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM5.500 5.500h.01M10.500 5.500h.01M8 8h.01M5.500 10.500h.01M10.500 10.500h.01', spark: 'M7 2l1.400 4.100L12.500 7.500 8.400 8.900 7 13 5.600 8.900 1.500 7.500l4.100-1.400zM12.500 10.500l.6 1.900 1.900.6-1.900.6-.6 1.900-.6-1.900-1.900-.6 1.900-.6z', send: 'M8 13.500V3M3.500 7.500L8 3l4.500 4.500',
  scales: 'M8 2v11.500M4.500 13.500h7M2.500 4.500h11M3.500 4.500L1.500 9.500h4zM12.500 4.500l-2 5h4z',
  town: 'M1.500 13.500h13M3 13.500V7.500l2.500-2 2.500 2v6M8 9h5v4.500M10.500 11h.01M5.500 10v1.500', hill: 'M1.500 13L6.500 4l3 5 1.500-2 3.500 6z', anchor: 'M8 5.500V14M5 7.500h6M2.500 9.500c.5 3 2.500 4.500 5.500 4.500s5-1.500 5.500-4.500M8 5.500a1.750 1.750 0 1 0 0-3.500a1.750 1.750 0 0 0 0 3.500', market: 'M2 6.500L3.500 3h9L14 6.500zM3.500 6.500V13h9V6.500M6.500 13V9.500h3V13', water: 'M2 5c2-2 4 2 6 0s4 2 6 0M2 10.500c2-2 4 2 6 0s4 2 6 0', cube: 'M8 1.500l5.500 3v7l-5.500 3-5.500-3v-7zM2.500 4.500L8 7.500l5.500-3M8 7.500v7',
} as const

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
