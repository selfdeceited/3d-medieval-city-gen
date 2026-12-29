import { tr } from '../../core/lang.ts'
import { dist, lerp, type Pt } from '../../core/geom.ts'
import { addNode, bent, moveNode, type Lined } from '../../core/walling.ts'
import type { CityScene } from '../scene.ts'

/** What is drawn over the city: the line of a wall or a fence with handles at its corners. */
export interface Course {
  line: Lined
  round: number
  fence: boolean
  node: number | null
  leg: number | null
  /** It is being drawn: the line goes on to the pointer, and only its first corner answers, which closes it. */
  growing?: { to: Pt | null }
}
interface Hands {
  /** The line was changed by hand; `node` is the corner that was touched. */
  change: (l: Lined, node: number) => void
  pick: (node: number) => void
  drop: (node: number) => void
}
const NS = 'http://www.w3.org/2000/svg'
/** Keys wait this long for the next one before the city is built anew. */
const PAUSE = 600

/** Handles over the city that pull a wall or a fence into another shape. */
export class Nodes {
  private readonly layer = document.createElement('div')
  private readonly drawing = document.createElementNS(NS, 'svg')
  private readonly paths = ['halo', 'line', 'open', 'leg'].map(c => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); this.drawing.append(p); return p })
  private readonly dots: HTMLButtonElement[] = []
  private readonly pluses: HTMLButtonElement[] = []
  private readonly scene: CityScene
  private readonly hands: Hands
  private course: Course | null = null
  /** The line while it is pulled: `added` is the stretch that gets a new corner. */
  private live: { line: Lined; node: number; added: number | null } | null = null
  private waiting = 0
  private seen = ''

  constructor(scene: CityScene, view: HTMLElement, hands: Hands) {
    this.scene = scene
    this.hands = hands
    this.layer.className = 'course'
    this.layer.hidden = true
    this.drawing.setAttribute('aria-hidden', 'true')
    this.layer.append(this.drawing)
    // Right above the city and below all panels.
    view.after(this.layer)
    // The wheel zooms the city over a handle too.
    this.layer.addEventListener('wheel', e => { e.preventDefault(); view.dispatchEvent(new WheelEvent('wheel', e)) }, { passive: false })
  }

  show(c: Course | null): void {
    if (!c || !this.course || c.line.line !== this.course.line.line) this.forget()
    this.course = c
    this.layer.hidden = !c
    this.seen = ''
    if (!c) return
    const n = c.line.line.length, legs = c.growing ? 0 : c.line.closed ? n : n - 1
    this.fill(this.dots, n, i => this.dot(i))
    this.fill(this.pluses, legs, i => this.plus(i))
    this.dots.slice(0, n).forEach((b, i) => {
      const tower = c.line.towers.includes(i), closing = !!c.growing && i === 0 && n > 2
      b.className = ['dot', tower && 'tower', c.node === i && 'chosen', c.growing && !closing && 'still', closing && 'closing'].filter(Boolean).join(' ')
      b.title = closing ? tr('Close the line') : tr('Drag to move the corner')
      b.setAttribute('aria-label', closing ? tr('Close the line') : tower ? tr('Corner {0} with a tower', i + 1) : tr('Corner {0}', i + 1))
      b.setAttribute('aria-pressed', String(c.node === i))
      b.tabIndex = c.growing && !closing ? -1 : 0
    })
    this.frame()
  }

  private fill(all: HTMLButtonElement[], n: number, make: (i: number) => HTMLButtonElement): void {
    while (all.length < n) { const b = make(all.length); b.type = 'button'; all.push(b); this.layer.append(b) }
    all.forEach((b, i) => { if (i >= n) b.hidden = true })
  }
  private forget(): void { clearTimeout(this.waiting); this.waiting = 0; this.live = null }
  private commit(): void { const l = this.live; this.forget(); if (l) this.hands.change(l.line, l.node) }

  private dot(i: number): HTMLButtonElement {
    const b = document.createElement('button')
    this.pull(b, () => ({ line: this.live?.line ?? this.course!.line, node: i, added: null }), () => this.hands.pick(i))
    b.addEventListener('click', e => { if (!e.detail) this.hands.pick(i) })
    b.addEventListener('keydown', e => {
      const way = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
      if (this.course?.growing) return
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); this.forget(); this.hands.drop(i); return }
      if (!way || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      e.stopPropagation()
      const { position: p } = this.scene.camera, { target: t } = this.scene.controls, l = Math.hypot(t.x - p.x, t.z - p.z) || 1, ahead: Pt = [(t.x - p.x) / l, -(t.z - p.z) / l], by = e.shiftKey ? 5 : 1, line = this.live?.line ?? this.course!.line, at = line.line[i]!
      this.live = { line: moveNode(line, i, [at[0] + (ahead[0] * way[1]! + ahead[1] * way[0]!) * by, at[1] + (ahead[1] * way[1]! - ahead[0] * way[0]!) * by]), node: i, added: null }
      this.seen = ''
      clearTimeout(this.waiting)
      this.waiting = window.setTimeout(() => this.commit(), PAUSE)
    })
    return b
  }
  private plus(i: number): HTMLButtonElement {
    const b = document.createElement('button')
    b.className = 'plus'
    b.title = tr('Drag to make a new corner')
    b.setAttribute('aria-label', tr('New corner after corner {0}', i + 1))
    const add = () => { const { line } = this.course!, a = line.line[i]!; return addNode(line, i, lerp(a, line.line[(i + 1) % line.line.length]!, 0.5), false) }
    this.pull(b, () => ({ line: add(), node: i + 1, added: i }), () => this.hands.change(add(), i + 1))
    b.addEventListener('click', e => { if (!e.detail) this.hands.change(add(), i + 1) })
    return b
  }
  /** Pulling by a handle; a still press is `still`. */
  private pull(b: HTMLButtonElement, start: () => NonNullable<Nodes['live']>, still: () => void): void {
    let from: { x: number; y: number; dx: number; dy: number; moved: boolean } | null = null
    b.addEventListener('pointerdown', e => {
      if (e.button || !e.isPrimary) return
      e.stopPropagation()
      const r = b.getBoundingClientRect()
      from = { x: e.clientX, y: e.clientY, dx: r.x + r.width / 2 - e.clientX, dy: r.y + r.height / 2 - e.clientY, moved: false }
      b.setPointerCapture(e.pointerId)
    })
    b.addEventListener('pointermove', e => {
      if (!from || this.course?.growing || (!from.moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4)) return
      if (!from.moved) { clearTimeout(this.waiting); this.live = start(); from.moved = true }
      const at = this.scene.land(e.clientX + from.dx, e.clientY + from.dy), l = this.live
      if (!at || !l) return
      l.line = moveNode(l.line, l.node, at)
      this.seen = ''
    })
    const end = (e: PointerEvent, done: boolean) => {
      const f = from
      from = null
      if (!f) return
      if (b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId)
      if (!f.moved) { if (done) still(); return }
      if (done) this.commit(); else { this.forget(); this.seen = '' }
    }
    b.addEventListener('pointerup', e => end(e, true))
    b.addEventListener('pointercancel', e => end(e, false))
  }

  /** Follows the camera. */
  frame(): void {
    const c = this.course
    if (!c) return
    const { camera, controls } = this.scene, now = [...camera.position.toArray(), ...camera.quaternion.toArray(), innerWidth, innerHeight, controls.target.x].join()
    if (now === this.seen) return
    this.seen = now
    const l = this.live?.line ?? c.line, put = (p: Pt) => this.scene.project([p[0], p[1], this.scene.ground(p[0], p[1]) + 0.4]), all = c.growing?.to ? [...l.line, c.growing.to] : l.line
    const { pts, at } = bent(all, l.closed, c.fence ? 0 : c.round), ends = [...at.slice(1), ...(l.closed ? [pts.length - 1] : [])]
    /** One stretch on the screen, bent over the ground. */
    const run = (k: number): string => {
      let d = '', on = false
      for (let i = at[k]!; i < ends[k]!; i++) { const a = pts[i]!, b = pts[i + 1]!, n = Math.max(1, Math.min(12, Math.ceil(dist(a, b) / 8))); for (let j = i === at[k] ? 0 : 1; j <= n; j++) { const q = put(lerp(a, b, j / n)); if (q) d += `${on ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; on = !!q } }
      return d
    }
    const runs = pts.length > 1 ? ends.map((_, k) => run(k)) : [], whole = runs.filter((_, k) => !l.open.includes(k)).join(''), leg = c.leg !== null && !this.live ? runs[c.leg] ?? '' : ''
    ;[whole, whole, runs.filter((_, k) => l.open.includes(k)).join(''), leg].forEach((d, i) => this.paths[i]!.setAttribute('d', d))
    let last: Pt | null = null
    // The other corners keep their numbers while a new one is pulled out.
    const { added, node } = this.live ?? { added: null, node: -1 }, corner = added === null ? l.line : c.line.line, spots = corner.map(put)
    spots.forEach((q, i) => {
      const b = this.dots[i]!, show = !!q && q[0] > -20 && q[1] > -20 && q[0] < innerWidth + 20 && q[1] < innerHeight + 20 && (i === c.node || !last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 11)
      b.hidden = !show
      if (show) { b.style.transform = `translate(${q[0]}px,${q[1]}px)`; last = q }
    })
    if (!c.growing) for (let i = 0; i < (l.closed ? corner.length : corner.length - 1); i++) {
      const b = this.pluses[i]!, a = spots[i], e = spots[(i + 1) % corner.length], wide = !!a && !!e && Math.hypot(a[0] - e[0], a[1] - e[1]) > 46, pulled = added === i, q = pulled ? put(l.line[node]!) : wide && added === null && !l.open.includes(i) ? put(middle(pts, at[i]!, ends[i]!)) : null
      b.hidden = !q
      if (q) b.style.transform = `translate(${q[0]}px,${q[1]}px)`
    }
  }
}
/** Point halfway along a part of a line. */
function middle(pts: readonly Pt[], from: number, to: number): Pt {
  let left = 0
  for (let i = from; i < to; i++) left += dist(pts[i]!, pts[i + 1]!)
  left /= 2
  for (let i = from; i < to; i++) { const l = dist(pts[i]!, pts[i + 1]!); if (l >= left) return lerp(pts[i]!, pts[i + 1]!, l ? left / l : 0); left -= l }
  return pts[to]!
}
