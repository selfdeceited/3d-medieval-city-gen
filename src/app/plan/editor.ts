import { tr } from '../../core/lang.ts'
import type { GreenKind } from '../../core/city.ts'
import { lineDistance, type Pt } from '../../core/geom.ts'
import type { Edit, PlaceKind } from '../../plan/edit.ts'
import type { Shown } from '../plans.worker.ts'
import { Store } from '../ui/store.ts'
import { svg } from '../ui/svg.ts'
import { DRAWN, iconOf, wordsOf, type Tool } from './tools.ts'
import './canvas.css'

export interface Host {
  shown: Shown
  /** Sends the edit away. Resolves with the reason when it was refused, and with nothing when the page shows the new plan. */
  send: (e: Edit, keep: { key: string | null; known: string[] }) => Promise<string | null>
  /** The place selected after an edit, and whether to put the focus on it. */
  selected: string | null
  focus: boolean
}
/** Rings that their mark moves as one. */
const whole = (k: PlaceKind) => k === 'square' || k === 'green' || k === 'pond' || k === 'marsh' || k === 'citadel' || k === 'suburb'
/** Lines that their mark moves as one. */
const carried = (k: PlaceKind) => whole(k) || k === 'oxbow'
/** They stand where the town puts them. */
const fixed = (k: PlaceKind) => k === 'gate'
/** Drawn as a ring. */
const ringed = (k: PlaceKind) => k === 'outline' || whole(k)
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
/** The district that a key like `district:1-3` names. */
export const districtOf = (key: string | null): string | null => (key?.startsWith('district:') ? key.slice(9) : null)

/** The street that a key like `way:120,-45` names. */
export const isWay = (key: string | null): key is string => !!key?.startsWith('way:')

let serial = 0
/** Edits one plan by hand. It draws and moves the handles over the picture; the components around it watch its state. */
export class Editor {
  /** Every editor has a picture of its own. */
  readonly serial = ++serial
  readonly shown: Shown
  readonly focus: boolean
  readonly state: Store<{ /** A place or, as `district:1-3`, a part of the town. */ selected: string | null; adding: Tool | null; /** The open group of tools. */ group: string | null; said: string; bad: boolean; busy: boolean }>
  private readonly send: Host['send']
  private readonly layer = svg('g', { class: 'handles' })
  private picture: HTMLElement | null = null
  private canvas: SVGSVGElement | null = null
  private course: Pt[] = []
  private ghost: Pt = [0, 0]
  private timer = 0

  constructor({ shown, send, selected, focus }: Host) {
    this.shown = shown
    this.send = send
    this.focus = focus
    this.state = new Store({ selected, adding: null as Tool | null, group: null as string | null, said: '', bad: false, busy: false })
  }

  /** Takes over the picture on the page. Returns what lets it go. */
  mount(picture: HTMLElement): () => void {
    const canvas = picture.querySelector('svg')!, off = new AbortController(), on = { signal: off.signal }
    this.picture = picture
    this.canvas = canvas
    canvas.append(this.layer)
    picture.classList.add('editing')
    picture.addEventListener('pointerdown', () => this.state.set({ group: null }), on)
    canvas.addEventListener('pointermove', e => { if (this.state.now.adding) { this.ghost = this.point(e); this.draw() } }, on)
    canvas.addEventListener('click', e => {
      const { adding, selected } = this.state.now
      if (adding) { this.here(this.point(e)); return }
      if ((e.target as Element).closest('.handle')) return
      const d = quarterAt(e), at = d ? `district:${d}` : null, street = this.streetAt(e)
      if (street || at || selected) this.choose([street, at].find(k => k !== selected && k) ?? null)
    }, on)
    document.addEventListener('keydown', e => {
      const { adding, group } = this.state.now
      if (!adding) { if (e.key === 'Escape' && group) this.state.set({ group: null }); return }
      const step = e.shiftKey ? 50 : 10, d = ARROWS[e.key]
      if (e.key === 'Escape') { e.preventDefault(); this.cancel() }
      else if (e.target !== canvas) return
      else if (e.key === 'Enter') { e.preventDefault(); this.here(this.ghost) }
      else if (d) { e.preventDefault(); this.ghost = this.moved(this.ghost, d, step); this.draw() }
    }, on)
    // It grows when the user looks closer, and the handles keep their size.
    const size = new ResizeObserver(() => { if (!this.state.now.busy) this.draw() })
    size.observe(canvas)
    this.draw()
    this.lit()
    const { selected } = this.state.now
    if (this.focus && selected && !districtOf(selected)) this.hold(selected)
    return () => { off.abort(); size.disconnect(); clearTimeout(this.timer) }
  }

  /** Selects a place or a part of the town. */
  choose(key: string | null): void {
    this.state.set({ selected: key })
    this.lit()
    this.draw()
    if (key) this.hold(key)
  }
  /** The street under the pointer, once the plan is close enough to hit one and not the district around it. */
  private streetAt(e: MouseEvent): string | null {
    if (this.unit > 0.6) return null
    const at = this.point(e), best = this.shown.streets.map(s => ({ s, d: lineDistance(at, s.pts) })).sort((a, b) => a.d - b.d)[0]
    return best && best.d < Math.max(2.5, 5 * this.unit) ? best.s.key : null
  }
  /** Draws a street over the plan, or takes the drawing away. */
  trace(key: string | null): void {
    this.layer.parentNode?.querySelector('.traced')?.remove()
    const s = this.shown.streets.find(o => o.key === (key ?? this.state.now.selected))
    if (s) this.layer.before(svg('path', { d: `M${s.pts.map(q => `${q[0]} ${-q[1]}`).join('L')}`, class: 'traced', 'stroke-width': Math.max(5, 5 * this.unit) }))
  }
  /** Shows where a district lies. */
  mark(district: string, on: boolean): void { this.canvas?.querySelector(`[data-district="${district}"]`)?.classList.toggle('marked', on) }

  /** Kinds that are drawn point by point. */
  drawn(k: PlaceKind): boolean { return k in DRAWN && k !== 'oxbow' && (k !== 'outline' || !!this.shown.settled.outline) }
  open(group: string | null): void { if (group && this.state.now.adding) this.cancel(); this.state.set({ group }) }
  start(t: Tool): void {
    const { busy } = this.state.now, { kind } = t, d = wordsOf(kind, t.green)
    if (busy) return
    // The first border is the one the town already has.
    if (kind === 'outline' && !this.shown.settled.outline) { this.cancel(); this.state.set({ group: null }); void this.run({ do: 'add', kind }, 'outline:0'); return }
    this.course = []
    this.ghost = [0, 0]
    this.picture!.classList.add('adding')
    const ask = kind === 'chain' ? tr('mark two points on the two sides of the harbour entrance.') : kind === 'ferry' ? tr('mark two points on different banks.') : this.drawn(kind) ? tr('mark {0} with several points and press “Lay {1}”.', d!.course, d!.what) : kind === 'isle' ? tr('point to a place in the sea or on the river: with the mouse, or with the arrows and Enter.') : tr('point to a place on the plan: with the mouse, or with the arrows and Enter.')
    this.state.set({ adding: t, group: null, said: `${t.name}: ${ask}`, bad: false })
    this.draw()
    this.canvas!.setAttribute('tabindex', '0')
    this.canvas!.focus({ preventScroll: true })
  }
  cancel(): void {
    this.course = []
    this.picture!.classList.remove('adding')
    this.canvas!.removeAttribute('tabindex')
    this.state.set({ adding: null, said: '', bad: false })
    this.draw()
  }
  /** What the button for the last point says. */
  get finishing(): string { const { adding } = this.state.now; return tr('Lay {0}', (adding && wordsOf(adding.kind, adding.green)?.what) ?? '') }
  /** Lays what was drawn point by point. */
  finish(): void {
    const { adding } = this.state.now, line = this.course
    if (!adding) return
    const { kind, green } = adding
    if (line.length < (ringed(kind) ? 3 : 2)) { this.state.set({ said: tr('{0} at least {1} points.', wordsOf(kind, green)!.to, ringed(kind) ? tr('three') : tr('two')), bad: true }); return }
    this.cancel()
    void this.run({ do: 'add', kind, line, ...(green ? { green: { kind: green } } : {}) }, 'new')
  }
  async run(e: Edit, key: string | null): Promise<boolean> {
    if (this.state.now.busy) return false
    this.state.set({ busy: true, said: tr('Building…'), bad: false })
    const reason = await this.send(e, { key, known: this.shown.places.map(p => p.key) })
    this.state.set({ busy: false })
    if (reason === null) return true
    this.draw()
    this.state.set({ said: reason, bad: true })
    return false
  }
  remove(key: string): void { void this.run({ do: 'remove', key }, null) }

  /** Metres in a pixel of the screen. */
  private get unit(): number { return (2 * this.shown.view) / (this.canvas!.getBoundingClientRect().width || 700) }
  private inside(v: number): number { return Math.max(-this.shown.view, Math.min(this.shown.view, v)) }
  private moved(p: Pt, d: readonly [number, number], step: number): Pt { return [this.inside(p[0] + d[0] * step), this.inside(p[1] + d[1] * step)] }
  private point(e: MouseEvent): Pt {
    const b = this.canvas!.getBoundingClientRect(), { view } = this.shown
    return [Math.round(this.inside(((e.clientX - b.left) / b.width) * 2 * view - view)), Math.round(this.inside(view - ((e.clientY - b.top) / b.height) * 2 * view))]
  }
  private put(e: Element, p: Pt): void { e.setAttribute('transform', `translate(${p[0]} ${-p[1]}) scale(${this.unit})`) }
  private hold(key: string): void { (this.layer.querySelector(`[data-key="${key}"]`) as SVGElement | null)?.focus({ preventScroll: true }) }
  private tell(said: string): void { this.state.set({ said, bad: false }) }
  /** Marks the chosen district on the plan. */
  private lit(): void {
    const id = districtOf(this.state.now.selected)
    this.canvas!.querySelectorAll<SVGElement>('[data-district]').forEach(e => e.classList.toggle('chosen', e.dataset.district === id))
    this.trace(null)
  }
  private here(at: Pt): void {
    const { kind, hall } = this.state.now.adding!
    if (!this.drawn(kind)) { this.cancel(); void this.run({ do: 'add', kind, at, ...(hall ? { hall } : {}) }, 'new'); return }
    this.course.push(at)
    this.draw()
    if ((kind === 'ferry' || kind === 'chain') && this.course.length === 2) this.finish()
  }

  private handle(key: string, at: Pt, name: string, look: string, inner: Node[], pick: () => void, move: string | null): SVGElement {
    const g = svg('g', { class: `handle ${look}`, tabindex: 0, role: 'button', 'aria-label': name, 'data-key': key }, svg('title', {}, document.createTextNode(name)), svg('circle', { r: 17, class: 'reach' }), ...inner)
    this.put(g, at)
    let now = at, from: { x: number; y: number } | null = null, moved = false
    const still = () => this.state.now.busy || !!this.state.now.adding, settle = () => { if (move && moved) { moved = false; void this.run({ do: 'move', key: move, at: now }, this.state.now.selected) } }
    g.addEventListener('pointerdown', e => { if (still() || e.button) return; e.preventDefault(); g.focus({ preventScroll: true }); from = { x: e.clientX, y: e.clientY }; g.setPointerCapture(e.pointerId) })
    g.addEventListener('pointermove', e => {
      if (!from || !move || (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4)) return
      moved = true
      now = this.point(e)
      this.put(g, now)
    })
    g.addEventListener('pointerup', () => { if (!from) return; from = null; if (moved) settle(); else pick() })
    g.addEventListener('pointercancel', () => { from = null; moved = false; now = at; this.put(g, at) })
    g.addEventListener('keydown', e => {
      const d = ARROWS[e.key]
      if (still()) return
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() }
      else if (e.key === 'Delete' && this.shown.places.find(p => p.key === key)?.removable) { e.preventDefault(); this.remove(key) }
      else if (d && move) { e.preventDefault(); moved = true; now = this.moved(now, d, e.shiftKey ? 50 : 10); this.put(g, now); clearTimeout(this.timer); this.timer = window.setTimeout(settle, 700) }
    })
    return g
  }

  private draw(): void {
    const { layer, shown: { places, view } } = this, { selected, adding } = this.state.now
    const visible = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < view * 0.985
    const held = layer.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null
    layer.replaceChildren()
    const sign = ({ kind, green }: { kind: PlaceKind; green?: GreenKind }) => [svg('circle', { r: 12 }), svg('path', { d: iconOf(kind, green), transform: 'translate(-8 -8)' })]
    const put = (all: typeof places) => { for (const p of all) if (visible(p.mark)) layer.append(this.handle(p.key, p.mark, p.name, p.key === selected ? 'on' : '', sign(p), () => this.choose(p.key), (p.line && !carried(p.kind)) || fixed(p.kind) ? null : p.key)) }
    // A gate stands on the border, so it lies below the points that are dragged.
    put(places.filter(p => fixed(p.kind)))
    const one = places.find(p => p.key === selected)
    if (one?.line) {
      const { of, what } = wordsOf(one.kind, one.green)!, line = one.line
      const mid = [...line.slice(1), ...(one.closed ? [line[0]!] : [])].map((q, i): Pt => [(q[0] + line[i]![0]) / 2, (q[1] + line[i]![1]) / 2])
      // A ferry or a chain has two ends and nothing between them.
      if (one.kind !== 'ferry' && one.kind !== 'chain') mid.forEach((q, i) => { if (visible(q)) layer.append(this.handle(`${one.key}:${i}.5`, q, tr('New point {0}', of), 'half', [svg('circle', { r: 4 })], () => this.tell(tr('Drag the point to bend {0}.', what)), `${one.key}:${i}.5`)) })
      line.forEach((q, i) => { if (visible(q)) layer.append(this.handle(`${one.key}:${i}`, q, tr('Point {0} {1}', of, i + 1), 'bend', [svg('circle', { r: 6.5 })], () => this.tell(tr('Drag the point to move {0}.', what)), `${one.key}:${i}`)) })
    }
    put(places.filter(p => !fixed(p.kind)))
    if (adding) {
      if (this.course.length) layer.append(svg('path', { d: `M${[...this.course, this.ghost].map(q => `${q[0]} ${-q[1]}`).join('L')}`, class: 'course', 'stroke-width': 5 * this.unit }))
      const g = svg('g', { class: 'handle ghost' }, ...sign(adding))
      this.put(g, this.ghost)
      layer.append(g)
    }
    // New handles take over the focus of the old ones.
    if (held) this.hold(held)
  }
}
/** Houses and lanes lie over the districts, so everything under the pointer counts. */
function quarterAt(e: MouseEvent): string | null { for (const o of document.elementsFromPoint(e.clientX, e.clientY)) { const id = (o as SVGElement).dataset?.district; if (id) return id } return null }
