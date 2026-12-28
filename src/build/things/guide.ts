import { tr } from '../../core/lang.ts'
import { GREENS, type City } from '../../core/city.ts'
import { centroid, dist, lerp, lineDistance, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import type { MaskBox } from '../../core/streets.ts'
import type { Arm, PlacedThing } from '../../core/things.ts'
import type { Kind } from '../../core/trades.ts'
import { obstaclesOf } from '../environment/obstacles.ts'
import type { Ways } from './lay.ts'

/** Somewhere people ask the way to. `at` holds every such place; signs lead to the nearest one. */
export interface Goal { title: string; weight: number; at: Pt[] }
interface Aim extends Goal { rings: Ring[] }

/** Buildings worth a board on a signpost. Heavier ones are named from further away. */
const NAMED: Partial<Record<Kind, readonly [title: string, weight: number]>> = {
  castle: [tr('Castle'), 2.6], cathedral: [tr('Cathedral'), 2.2], townhall: [tr('Town hall'), 1.7], hospital: [tr('Hospital'), 1.4], school: [tr('School'), 1.2], church: [tr('Temple'), 1], bathhouse: [tr('Bathhouse'), 0.9],
  tavern: [tr('Tavern'), 0.8], stable: [tr('Stables'), 0.6], watch: [tr('Guardhouse'), 0.6], mill: [tr('Mill'), 0.6], smithy: [tr('Smithy'), 0.5],
}
const WINDS = [tr('East##gate'), tr('North-east##gate'), tr('North##gate'), tr('North-west##gate'), tr('West##gate'), tr('South-west##gate'), tr('South##gate'), tr('South-east##gate')] as const
const CARDINAL = [0, 2, 4, 6]
/** Boards on one post, and metres walked before the direction is taken. */
const BOARDS = 4, AHEAD = 16
/** A goal this near is in sight already. */
const NEAR = 22
const MOST_CELLS = 440
const STREET = 10, OPEN = 24

const winding = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** City gates by side of the world, each with its own name as far as eight winds allow. */
export function gateNames(city: Pick<City, 'circuits' | 'centre'>): { title: string; at: Pt }[] {
  const gates = city.circuits.filter(c => c.role === 'city').flatMap(c => c.gates), turn = (p: Pt) => Math.atan2(p[1] - city.centre[1], p[0] - city.centre[0]), used = new Set<number>()
  const off = (g: { pos: Pt }, k: number) => winding(turn(g.pos), (k * Math.PI) / 4)
  const best = (g: { pos: Pt }, among: readonly number[]) => among.reduce((m, k) => (off(g, k) < off(g, m) ? k : m))
  // Gates that look straight at a side of the world choose first.
  return gates.slice().sort((a, b) => off(a, best(a, CARDINAL)) - off(b, best(b, CARDINAL))).map(g => {
    const side = best(g, CARDINAL), free = [0, 1, 2, 3, 4, 5, 6, 7].filter(k => !used.has(k)), k = used.has(side) ? (free.length ? best(g, free) : side) : side
    used.add(k)
    return { title: tr('{0} Gate##side of the world', WINDS[k]), at: g.pos }
  })
}

function aimsOf(city: City, kinds: readonly Kind[]): Aim[] {
  const out = new Map<string, Aim>(), add = (title: string, weight: number, at: Pt, ring: Ring) => { const a = out.get(title); if (a) { a.at.push(at); a.rings.push(ring) } else out.set(title, { title, weight, at: [at], rings: [ring] }) }
  for (const s of city.squares) add(tr('Square'), 1.9, centroid(s), s)
  for (const g of gateNames(city)) add(g.title, 1.3, g.at, [g.at])
  for (const p of city.piers) add(tr('Jetties'), 1.6, p.pts[0]!, [...p.pts])
  for (const b of city.bridges) if (b.name) add(b.name, 1.2, lerp(b.path[0]!, b.path.at(-1)!, 0.5), [...b.path])
  city.greens.forEach((g, i) => { const o = city.given?.greens?.[i]; add(o?.name || GREENS.find(([k]) => k === (o?.kind ?? 'park'))![1], 0.9, centroid(g), g) })
  for (const h of city.houses) if (!h.gone) { const n = NAMED[kinds[h.id] ?? h.role]; if (n) add(n[0], n[1], h.centre, h.ring) }
  return [...out.values()]
}

/** Knows the shortest way through the streets from anywhere in town to every goal. */
export class Guide {
  private readonly city: City
  private readonly ways: Ways
  private readonly box: MaskBox
  private readonly nx: number
  private readonly ny: number
  private readonly cell: number
  /** Cost of a step in tenths of a cell; 0 = nobody gets through. */
  private readonly cost: Uint8Array
  private readonly fields = new Map<string, Float32Array>()
  private aims: Aim[] = []

  constructor(city: City, ground: Ground, ways: Ways) {
    this.city = city
    this.ways = ways
    const b = (this.box = ways.box), cell = (this.cell = Math.max(2.5, Math.max(b.w, b.h) / MOST_CELLS)), nx = (this.nx = Math.ceil(b.w / cell)), ny = (this.ny = Math.ceil(b.h / cell))
    const cost = (this.cost = new Uint8Array(nx * ny)), quarter = cell / 4, water = obstaclesOf(city)
    for (let k = 0; k < cost.length; k++) {
      const [x, y] = this.middle(k), spots: Pt[] = [[x, y], [x - quarter, y - quarter], [x + quarter, y - quarter], [x + quarter, y + quarter], [x - quarter, y + quarter]], open = spots.filter(p => ways.toHouse(p) > 0.4)
      if (open.length && ground.shore(x, y) > 0 && !water.still([x, y])) cost[k] = open.some(p => ways.street(p) > 0 || ways.toRoad(p) < 4) ? STREET : OPEN
    }
    // Bridges, piers and breakwaters lead over the water, walls stop everybody.
    for (const l of [...city.bridges.map(b => ({ pts: b.path, r: b.width / 2 })), ...city.planks.map(p => ({ pts: p.pts, r: p.width / 2 })), ...city.piers.map(p => ({ pts: p.pts, r: p.width / 2 })), ...(city.given?.moles ?? []).map(m => ({ pts: m.pts, r: m.width / 2 }))]) this.along(l.pts, Math.max(l.r, cell * 0.6), k => { cost[k] = STREET })
    for (const c of city.circuits) {
      for (const s of c.spans) this.along(s, Math.max(c.width / 2, cell * 0.72), k => { cost[k] = 0 })
      for (const g of c.gates) this.along([[g.pos[0] - g.dir[0] * 10, g.pos[1] - g.dir[1] * 10], [g.pos[0] + g.dir[0] * 10, g.pos[1] + g.dir[1] * 10]], cell * 0.72, k => { cost[k] = STREET })
    }
  }

  private middle(k: number): Pt { const i = k % this.nx; return [this.box.x0 + (i + 0.5) * this.cell, this.box.y0 + ((k - i) / this.nx + 0.5) * this.cell] }
  private at([x, y]: Pt): number { const i = Math.floor((x - this.box.x0) / this.cell), j = Math.floor((y - this.box.y0) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i }

  private along(pts: readonly Pt[], r: number, each: (k: number) => void): void {
    const { x0, y0 } = this.box, c = this.cell
    for (let s = 0; s + 1 < pts.length; s++) {
      const a = pts[s]!, b = pts[s + 1]!
      for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - y0) / c)); j <= Math.min(this.ny - 1, (Math.max(a[1], b[1]) + r - y0) / c); j++) for (let i = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - x0) / c)); i <= Math.min(this.nx - 1, (Math.max(a[0], b[0]) + r - x0) / c); i++) { const k = j * this.nx + i; if (lineDistance(this.middle(k), [a, b]) < r) each(k) }
    }
  }

  /** Open cell nearest to a point, up to a few cells away. */
  private open(p: Pt, reach = 4): number {
    const k = this.at(p)
    if (k < 0 || this.cost[k]) return k
    let best = -1, near = Infinity
    const i = k % this.nx, j = (k - i) / this.nx
    for (let b = Math.max(0, j - reach); b <= Math.min(this.ny - 1, j + reach); b++) for (let a = Math.max(0, i - reach); a <= Math.min(this.nx - 1, i + reach); a++) {
      const q = b * this.nx + a, d = dist(this.middle(q), p)
      if (this.cost[q] && d < near) { near = d; best = q }
    }
    return best
  }

  private seeds({ rings }: Aim): number[] {
    const out = new Set<number>()
    for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length]!, n = Math.max(1, Math.ceil(dist(a, b) / this.cell)); for (let s = 0; s < n; s++) { const k = this.open(lerp(a, b, s / n), 2); if (k >= 0) out.add(k) } })
    return [...out]
  }

  /** Metres of street from every cell to the nearest seed. */
  private field(seeds: readonly number[]): Float32Array {
    const { nx, ny, cost } = this, far = new Float32Array(nx * ny).fill(Infinity), RING = 64, queue: number[][] = Array.from({ length: RING }, () => [])
    let waiting = seeds.length
    for (const k of seeds) { far[k] = 0; queue[0]!.push(k) }
    for (let d = 0; waiting > 0; d++) {
      const now = queue[d % RING]!
      for (const k of now) {
        waiting--
        if (far[k] !== d) continue
        const x = k % nx, y = (k - x) / nx
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          if ((!a && !b) || x + a < 0 || y + b < 0 || x + a >= nx || y + b >= ny) continue
          const q = k + b * nx + a
          // No squeezing between two corners.
          if (!cost[q] || (a && b && (!cost[k + a] || !cost[k + b * nx]))) continue
          const to = d + Math.round(((cost[k]! + cost[q]!) / 2) * (a && b ? 1.414 : 1))
          if (to < far[q]!) { far[q] = to; queue[to % RING]!.push(q); waiting++ }
        }
      }
      now.length = 0
    }
    for (let k = 0; k < far.length; k++) far[k]! *= this.cell / STREET
    return far
  }

  /** Takes the present uses of the buildings; ways already known are kept. */
  aim(kinds: readonly Kind[]): void {
    this.aims = aimsOf(this.city, kinds)
    const wanted = new Set<string>()
    for (const a of this.aims) {
      const key = this.key(a)
      wanted.add(key)
      if (!this.fields.has(key)) this.fields.set(key, this.field(this.seeds(a)))
    }
    for (const k of this.fields.keys()) if (!wanted.has(k)) this.fields.delete(k)
  }
  private key(a: Aim): string { return `${a.title} ${a.at.join(' ')}` }

  get goals(): Goal[] { return this.aims.map(({ title, weight, at }) => ({ title, weight, at })) }

  /** Metres to walk and the first direction, radians; null when there is no way. */
  way(from: Pt, title: string): { metres: number; turn: number } | null {
    const a = this.aims.find(g => g.title === title), k = this.open(from)
    return a && k >= 0 ? this.follow(from, k, this.fields.get(this.key(a))!) : null
  }

  private follow(from: Pt, start: number, far: Float32Array): { metres: number; turn: number } | null {
    const metres = far[start]!, { nx, ny } = this
    if (metres === Infinity) return null
    let k = start, seen: Pt | null = null
    while (far[k]! > 0 && metres - far[k]! < AHEAD) {
      const x = k % nx, y = (k - x) / nx
      let best = k
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if ((!a && !b) || x + a < 0 || y + b < 0 || x + a >= nx || y + b >= ny || (a && b && (!this.cost[k + a] || !this.cost[k + b * nx]))) continue
        const q = k + b * nx + a
        if (far[q]! < far[best]!) best = q
      }
      if (best === k) break
      k = best
      // The furthest part of the way that is in sight: a board must not point through the corner of a house.
      const q = this.middle(k)
      if (!seen || dist(from, q) < 4 || this.clear(from, q)) seen = q
    }
    const p = seen ?? this.middle(k)
    return { metres, turn: Math.atan2(p[1] - from[1], p[0] - from[0]) }
  }

  private clear(a: Pt, b: Pt): boolean { const n = Math.ceil(dist(a, b)); for (let i = 1; i < n; i++) if (this.ways.toHouse(lerp(a, b, i / n)) <= 0.1) return false; return true }

  /** Boards of a signpost, the nearest goal first. */
  boards(p: Pt): Arm[] {
    const start = this.open(p), out: (Arm & { metres: number; minor: boolean })[] = []
    if (start >= 0) {
      const ways = this.aims.flatMap(a => { const w = this.follow(p, start, this.fields.get(this.key(a))!); return w && w.metres > NEAR ? [{ text: a.title, ...w, minor: a.weight < 1, score: (w.metres + 40) / a.weight }] : [] })
      // One minor place is enough, and several boards one way say less than boards all around.
      const score = (w: (typeof ways)[number]) => w.score * 1.5 ** out.filter(o => winding(o.turn, w.turn) < 0.5).length * (w.minor && out.some(o => o.minor) ? 6 : 1)
      while (out.length < BOARDS && ways.length) { const next = ways.reduce((a, b) => (score(b) < score(a) ? b : a)); ways.splice(ways.indexOf(next), 1); out.push({ text: next.text, turn: next.turn, metres: next.metres, minor: next.minor }) }
    }
    // Out in the country the town itself is what people look for.
    if (!out.length) out.push({ text: this.city.name, turn: Math.atan2(this.city.centre[1] - p[1], this.city.centre[0] - p[0]), metres: dist(p, this.city.centre), minor: false })
    return out.sort((a, b) => a.metres - b.metres).map(({ text, turn }) => ({ text, turn: Math.round(turn * 1000) / 1000 }))
  }

  /** Writes the boards of all signposts. */
  label(things: PlacedThing[]): void { for (const t of things) if (t.kind === 'signpost') { const name = t.place[0] === 't' ? this.city.bridges[Number(t.place.slice(1))]?.name : undefined; t.arms = name ? [{ text: name, turn: t.turn }] : this.boards([t.x, t.y]) } }
}
