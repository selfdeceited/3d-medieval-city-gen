import { Store } from './ui/store.ts'

const STEP = 1.6, STILL = 4

/** Brings a square picture closer: buttons, wheel, drag and keys. The drawing itself grows, so whoever asks it for its place on the screen gets the right one. */
export class Lens {
  /** 1 shows everything. */
  zoom = 1
  /** Middle of the visible part, as a share of the picture. */
  private x = 0.5
  private y = 0.5
  private box: HTMLElement | null = null
  private most = 8
  private readonly changed: () => void
  /** What the buttons can still do. */
  readonly state = new Store({ closer: true, further: false })

  constructor(changed: () => void) {
    this.changed = changed
    document.addEventListener('keydown', e => {
      if (!this.box?.isConnected || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return
      if (e.key === '+' || e.key === '=') this.closer(); else if (e.key === '-' || e.key === '_') this.further(); else if (e.key === '0') this.whole(); else return
      e.preventDefault()
    })
  }

  reset(): void { this.zoom = 1; this.x = this.y = 0.5 }
  closer(): void { this.by(STEP) }
  further(): void { this.by(1 / STEP) }
  whole(): void { this.reset(); this.apply() }
  /** Takes over a new picture of the same land. `most` is the closest look. */
  hold(box: HTMLElement, most: number): void {
    this.box = box
    this.most = most
    box.addEventListener('wheel', e => {
      // At the far end the wheel scrolls the page again.
      if (this.zoom === 1 && e.deltaY > 0) return
      e.preventDefault()
      this.by(Math.exp(-Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 33 : e.deltaY)) * (e.ctrlKey ? 0.01 : 0.0022)), e)
    }, { passive: false })
    let from: { x: number; y: number; u: number; v: number } | null = null, dragged = false
    box.addEventListener('pointerdown', e => {
      dragged = false
      const left = e.button === 0 && !document.body.classList.contains('marking') && !(e.target as Element).closest('.handle:not(.ghost), .zoom')
      if (this.zoom > 1 && (left || e.button === 1 || e.button === 2)) from = { x: e.clientX, y: e.clientY, u: this.x, v: this.y }
      if (e.button === 1) e.preventDefault()
    })
    box.addEventListener('pointermove', e => {
      if (!from || (!dragged && Math.hypot(e.clientX - from.x, e.clientY - from.y) < STILL)) return
      if (!dragged) { dragged = true; box.setPointerCapture(e.pointerId); box.classList.add('dragged') }
      const size = box.clientWidth * this.zoom
      this.x = from.u - (e.clientX - from.x) / size
      this.y = from.v - (e.clientY - from.y) / size
      this.apply()
    })
    const end = () => { from = null; box.classList.remove('dragged') }
    box.addEventListener('pointerup', end)
    box.addEventListener('pointercancel', end)
    // The click at the end of a drag chooses nothing.
    box.addEventListener('click', e => { if (dragged) { dragged = false; e.stopPropagation() } }, true)
    box.addEventListener('contextmenu', e => { if (this.zoom > 1) e.preventDefault() })
    this.apply()
  }
  /** The visible square as shares of the picture. */
  get part(): { x: number; y: number; size: number } { return { x: this.x - 0.5 / this.zoom, y: this.y - 0.5 / this.zoom, size: 1 / this.zoom } }

  private by(k: number, at?: { clientX: number; clientY: number }): void {
    if (!this.box) return
    const b = this.box.getBoundingClientRect(), u = at ? (at.clientX - b.left) / b.width - 0.5 : 0, v = at ? (at.clientY - b.top) / b.height - 0.5 : 0, was = this.zoom
    this.zoom = Math.max(1, Math.min(this.most, was * k))
    if (this.zoom < 1.02) this.zoom = 1
    // What is under the pointer stays there.
    this.x += u / was - u / this.zoom
    this.y += v / was - v / this.zoom
    this.apply()
  }
  private apply(): void {
    const svg = this.box?.querySelector<SVGElement>(':scope > svg')
    if (!svg) return
    const half = 0.5 / this.zoom, hold = (v: number) => Math.max(half, Math.min(1 - half, v))
    this.x = hold(this.x)
    this.y = hold(this.y)
    const { x, y } = this.part
    Object.assign(svg.style, { width: `${this.zoom * 100}%`, height: `${this.zoom * 100}%`, left: `${-x * this.zoom * 100}%`, top: `${-y * this.zoom * 100}%` })
    this.box!.classList.toggle('near', this.zoom > 1)
    this.state.set({ closer: this.zoom < this.most, further: this.zoom > 1 })
    this.changed()
  }
}
