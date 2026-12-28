import { tr } from '../core/lang.ts'
import type { Goal } from '../build/things/guide.ts'
import { dist, lineDistance, type Pt } from '../core/geom.ts'
import type { CityInfo } from './protocol.ts'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  e.className = className
  e.append(...children)
  return e
}

/** Half of the view shown on the strip, radians. */
const HALF = 1.05
const WINDS = [[tr('N'), 90], [tr('NE'), 45], [tr('E'), 0], [tr('SE'), -45], [tr('S'), -90], [tr('SW'), -135], [tr('W'), 180], [tr('NW'), 135]] as const
/** Minor places are named only when they are near: metres for a weight of 1. */
const RANGE = 260
const MOST = 9

interface Mark { root: HTMLElement; far: HTMLElement; width: number }

/** Strip at the top of the street view: sides of the world, places ahead and the name of the district. */
export class Compass {
  private readonly root: HTMLElement
  private readonly strip = el('div', 'strip')
  private readonly where = el('p')
  private readonly marks = new Map<string, Mark>()
  private goals: readonly Goal[] = []
  private info: CityInfo | null = null
  private seen = ''
  private room = 0

  constructor(root: HTMLElement) {
    this.root = root
    root.append(this.strip, this.where)
    new ResizeObserver(() => { this.room = this.strip.clientWidth; this.seen = '' }).observe(this.strip)
  }

  set(info: CityInfo, goals: readonly Goal[]): void { this.info = info; this.goals = goals; this.seen = '' }

  private mark(key: string, title: string, className: string): Mark {
    let m = this.marks.get(key)
    if (!m) {
      const far = el('small'), root = el('span', className, title, far)
      this.strip.append(root)
      this.marks.set(key, (m = { root, far, width: 0 }))
    }
    return m
  }

  /** `turn` is the direction of sight on the map, radians from east. */
  update(at: Pt, turn: number): void {
    if (!this.info || !this.room) return
    const key = `${at[0].toFixed(1)} ${at[1].toFixed(1)} ${turn.toFixed(3)}`
    if (key === this.seen) return
    this.seen = key
    const shown = new Set<string>(), taken: [number, number][] = []
    const off = (a: number) => { const d = turn - a; return Math.atan2(Math.sin(d), Math.cos(d)) }
    const put = (m: Mark, k: string, d: number) => { m.root.style.transform = `translateX(${((d / HALF + 1) / 2) * this.room}px) translateX(-50%)`; m.root.style.opacity = String(Math.min(1, (HALF - Math.abs(d)) * 6)); shown.add(k) }
    for (const [name, degrees] of WINDS) { const d = off((degrees * Math.PI) / 180); if (Math.abs(d) < HALF) put(this.mark(`wind ${name}`, name, name.length > 1 ? 'wind small' : 'wind'), `wind ${name}`, d) }
    const near = this.goals.map(g => { const p = g.at.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a)); return { g, far: dist(p, at), d: off(Math.atan2(p[1] - at[1], p[0] - at[0])) } })
      .filter(m => Math.abs(m.d) < HALF && m.far > 8 && (m.g.weight >= 1.3 || m.far < RANGE * m.g.weight)).sort((a, b) => a.far / a.g.weight ** 2 - b.far / b.g.weight ** 2)
    for (const { g, far, d } of near) {
      if (taken.length >= MOST) break
      const k = `goal ${g.title}`, m = this.mark(k, g.title, 'goal'), text = tr('{0} m', Math.max(5, Math.round(far / 5) * 5))
      if (m.far.textContent !== text) m.far.textContent = text
      m.root.hidden = false
      m.width ||= m.root.offsetWidth
      const x = ((d / HALF + 1) / 2) * this.room, half = m.width / 2 + 7
      // The more important name stays where two would overlap.
      if (taken.some(([a, b]) => x + half > a && x - half < b)) continue
      taken.push([x - half, x + half])
      put(m, k, d)
    }
    for (const [k, m] of this.marks) m.root.hidden = !shown.has(k)
    const house = this.info.plots.reduce<{ d: number; district: number }>((m, p) => { const d = dist(p.centre, at); return d < m.d ? { d, district: p.district } : m }, { d: 80, district: -1 })
    const street = this.info.streets.reduce<{ d: number; name: string }>((m, s) => { const d = lineDistance(at, s.pts); return d < m.d ? { d, name: s.name } : m }, { d: 7, name: '' }).name, quarter = house.district >= 0 ? this.info.districts[house.district]!.name : ''
    this.where.textContent = street ? [street, quarter].filter(Boolean).join(' · ') : quarter && tr('District: {0}', quarter)
  }

  set shown(on: boolean) { this.root.hidden = !on; this.seen = '' }
}
