import type { Pt } from '../core/geom.ts'
import type { Mark, Pt3 } from '../core/marks.ts'
import { el } from './form.ts'

export interface Board {
  /** The pointer draws on this. */
  surface: HTMLElement | SVGElement
  /** Map point under a place on the screen, or null. */
  pick: (x: number, y: number) => Pt3 | null
  /** Place on the screen of a map point, or null when it is behind the eye. */
  place: (p: Pt3) => Pt | null
  /** Only what is pressed here is a stroke; without it the whole surface. */
  over?: (e: PointerEvent) => boolean
  /** What the other buttons do meanwhile. */
  hint: string
  /** Drawing begins or ends. */
  changed: (on: boolean) => void
}

const NS = 'http://www.w3.org/2000/svg', INK = '#ff3b30'
/** A stroke that starts so soon and so near belongs to the mark before it: the head of an arrow, a cross. */
const SOON = 900, NEAR = 70
const MOST = 20

/** Pencil over the city. Marks hold on to the ground, so they stay in place when the view moves. */
export class Marks {
  list: Mark[] = []
  /** Claude has them already; the next stroke starts a new sheet. */
  sent = false
  readonly button: HTMLButtonElement
  readonly bar: HTMLElement
  private readonly board: Board
  private readonly layer = document.createElementNS(NS, 'svg')
  private readonly count = el('span')
  private readonly ready = el('button', { type: 'button', onclick: () => this.toggle(false) }, 'Готово')
  private live: { id: number; pts: Pt[]; from: number } | null = null
  private last = { at: 0, x: 0, y: 0 }
  private drawing = false
  private shown = ''

  constructor(board: Board) {
    this.board = board
    this.layer.setAttribute('class', 'marks')
    this.layer.setAttribute('aria-hidden', 'true')
    document.body.append(this.layer)
    this.button = el('button', { type: 'button', className: 'pencil', title: 'Нарисовать пометки поверх города. Claude увидит их вместе с картинкой', ariaLabel: 'Пометить на экране', onclick: () => this.toggle() })
    this.button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5l.8-3.300L11 2.500l2.500 2.500-7.700 7.700zM9.500 4l2.500 2.500"/></svg>'
    this.button.setAttribute('aria-pressed', 'false')
    this.bar = el('div', { className: 'marks-bar', hidden: true }, this.count,
      el('button', { type: 'button', onclick: () => { this.list = this.list.slice(0, -1); this.draw() } }, 'Убрать последнюю'),
      el('button', { type: 'button', onclick: () => { this.clear(); this.toggle(false) } }, 'Стереть всё'), this.ready)
    // Before the map gets them: while the pencil is out, the left button draws and all others still move the view.
    const s = board.surface as HTMLElement, first = { capture: true }
    s.addEventListener('pointerdown', e => { if (this.drawing && e.isPrimary && e.button === 0 && (board.over?.(e) ?? true)) { e.preventDefault(); e.stopImmediatePropagation(); s.setPointerCapture(e.pointerId); this.live = { id: e.pointerId, pts: [[e.clientX, e.clientY]], from: performance.now() }; this.draw() } }, first)
    s.addEventListener('pointermove', e => {
      if (e.pointerId !== this.live?.id) return
      e.stopImmediatePropagation()
      const p = this.live.pts.at(-1)!
      if (Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 3) { this.live.pts.push([e.clientX, e.clientY]); this.draw() }
    }, first)
    s.addEventListener('pointerup', e => { if (e.pointerId === this.live?.id) { e.stopImmediatePropagation(); this.finish() } }, first)
    s.addEventListener('pointercancel', () => { this.live = null; this.draw() }, first)
    s.addEventListener('click', e => { if (this.drawing && (board.over?.(e as PointerEvent) ?? true)) e.stopImmediatePropagation() }, first)
    window.addEventListener('keydown', e => { if (this.drawing && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.toggle(false) } }, first)
  }

  get on(): boolean { return this.drawing }
  toggle(on = !this.drawing): void {
    if (on === this.drawing) return
    this.drawing = on
    this.live = null
    this.button.setAttribute('aria-pressed', String(on))
    this.board.changed(on)
    this.draw()
  }
  clear(): void { this.list = []; this.sent = false; this.draw() }

  private finish(): void {
    const { pts, from } = this.live!, [x, y] = pts[0]!
    this.live = null
    if (this.sent) { this.list = []; this.sent = false }
    const stroke = thinned(pts).map(([u, v]) => this.board.pick(u, v)).filter(p => p !== null)
    const same = from - this.last.at < SOON && Math.hypot(x - this.last.x, y - this.last.y) < NEAR ? this.list.at(-1) : undefined
    this.last = { at: performance.now(), x: pts.at(-1)![0], y: pts.at(-1)![1] }
    if (stroke.length) { if (same) same.strokes.push(stroke); else if (this.list.length < MOST) this.list.push({ n: this.list.length + 1, strokes: [stroke] }) }
    this.draw()
  }

  /** Called whenever the view may have moved. */
  draw(): void {
    const lines = this.list.map(m => ({ n: m.n, paths: m.strokes.map(s => s.map(this.board.place)) })), live = this.live?.pts
    const d = (l: readonly (Pt | null)[]) => { let up = true; return l.map(p => { if (!p) { up = true; return '' } const t = `${up ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; up = false; return t }).join('') + (l.length === 1 && l[0] ? 'h.1' : '') }
    const html = lines.map(({ n, paths }) => {
      const at = paths[0]?.find(p => p), all = paths.map(d).join('')
      return `<path class="halo" d="${all}"/><path d="${all}"/>${at ? `<g transform="translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})"><circle r="11"/><text dy="4.500">${n}</text></g>` : ''}`
    }).join('') + (live ? `<path class="halo" d="${d(live)}"/><path d="${d(live)}"/>` : '')
    this.layer.classList.toggle('sent', this.sent)
    if (html !== this.shown) { this.layer.innerHTML = html; this.shown = html }
    this.ready.hidden = !this.drawing
    this.bar.hidden = !this.drawing && !this.list.length
    this.count.textContent = this.drawing ? (this.list.length && !this.sent ? `Пометок: ${this.list.length}. Напишите ниже, что с ними сделать` : this.board.hint) : `Пометок: ${this.list.length}${this.sent ? ', Claude их видел' : ''}`
  }

  /** The same marks on a picture; `place` gives its pixels. */
  paint(ctx: CanvasRenderingContext2D, place: (p: Pt3) => Pt | null, scale: number): void {
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const { strokes } of this.list) for (const [wide, colour] of [[7, 'rgb(255 255 255 / 0.85)'], [4, INK]] as const) {
      ctx.lineWidth = wide * scale; ctx.strokeStyle = colour
      for (const s of strokes) { ctx.beginPath(); let up = true; for (const p of s) { const q = place(p); if (!q) { up = true; continue } if (up) ctx.moveTo(...q); else ctx.lineTo(...q); up = false; if (s.length === 1) ctx.lineTo(q[0] + 0.1, q[1]) } ctx.stroke() }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `700 ${15 * scale}px system-ui, sans-serif`
    for (const { n, strokes } of this.list) {
      const at = strokes[0]!.map(place).find(p => p)
      if (!at) continue
      ctx.beginPath(); ctx.arc(at[0], at[1], 13 * scale, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.lineWidth = 2 * scale; ctx.strokeStyle = '#fff'; ctx.stroke()
      ctx.fillStyle = '#fff'; ctx.fillText(String(n), at[0], at[1] + scale)
    }
  }
}

/** Points of a stroke that are worth looking up in the city: every one costs a ray. */
function thinned(pts: readonly Pt[]): Pt[] {
  const total = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0), 0), step = Math.max(8, total / 48), out: Pt[] = [pts[0]!]
  if (total < 7) return out
  let left = step
  for (let i = 1; i < pts.length; i++) { left -= Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); if (left <= 0) { out.push(pts[i]!); left = step } }
  if (out.at(-1) !== pts.at(-1)) out.push(pts.at(-1)!)
  return out
}
