import { add, dist, lineDistance, scale, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import { LEPER, type HallForm } from '../core/halls.ts'
import { Rng } from '../core/random.ts'
import { marketArea, type Anchors } from './anchors.ts'
import { WORKS, type Brief, type HallWish } from './brief.ts'
import { rectOf } from './plazas.ts'
import { nearestOn } from './spans.ts'
import { glacis, shoreGap, type Site } from './site.ts'

interface Seat { form: HallForm; name: string; size: readonly [number, number]; spots: readonly Pt[]; /** Least distance to the market, a harbour and the wall of the castle, from edge to edge. */ clear?: { market?: number; quay?: number; castle?: number }; /** Ways the front may look, degrees; by itself towards the market. */ turns?: (at: Pt) => readonly number[] }
export const circle = (c: Pt, l: number, k: number, turn = 0): Pt[] => Array.from({ length: k }, (_, i) => { const a = turn + (2 * Math.PI * i) / k; return [c[0] + Math.cos(a) * l, c[1] + Math.sin(a) * l] })
const degrees = (a: Pt, b: Pt): number => ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 360) % 360

/** Finds free, even ground for buildings that a town gets by itself, before its streets are laid. */
export class Seats {
  readonly found: HallWish[] = []
  private readonly site: Site
  private readonly anchors: Anchors
  private readonly fort: Ring | null
  private readonly taken: { at: Pt; size: readonly [number, number] }[]
  constructor(site: Site, brief: Brief, anchors: Anchors, fort: Ring | null, taken: readonly HallWish[]) { this.site = site; this.anchors = anchors; this.fort = fort; this.taken = [...(brief.halls ?? []), ...taken] }

  private turnAt(at: Pt, { size, clear = {}, turns }: Seat): number | null {
    const { site, fort } = this, { market, nuclei, harbours, entries } = this.anchors, g = site.grid, reach = Math.hypot(...size) / 2
    if (site.parts[g.near(at)] !== site.parts[g.near(market)] || dist(at, market) < reach + (clear.market ?? 45)) return null
    if (this.taken.some(o => dist(o.at, at) < reach + Math.hypot(...o.size) / 2 + 14) || harbours.some(h => dist(h.at, at) < reach + (clear.quay ?? 45)) || nuclei.some(o => o.kind !== 'market' && dist(o.at, at) < reach + 16)) return null
    if (fort?.some(q => dist(q, at) < reach + (clear.castle ?? 40)) || entries.some(e => lineDistance(at, [e, market]) < 0.75 * reach)) return null
    for (const side of turns?.(at) ?? [degrees(at, market)]) {
      const turn = Math.round(((side + 360) % 360) * 10) / 10, a = (turn * Math.PI) / 180, door = add(at, [Math.cos(a) * (size[0] / 2 + 10), Math.sin(a) * (size[0] / 2 + 10)]), all = [at, door, ...[0, 0.5].flatMap(k => rectOf(at, turn, [size[0] * (1 - k), size[1] * (1 - k)], 4))], high = all.map(p => g.read(site.height, p))
      if (all.every(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) < g.half - 40 && shoreGap(site, p) > 14 && g.read(site.canal, p) > 14) && Math.max(...high) - Math.min(...high) < Math.max(1.6, 0.07 * reach * 2)) return turn
    }
    return null
  }
  /** Takes the first spot that is good; null when none is. */
  put(seat: Seat): HallWish | null {
    for (const p of seat.spots) {
      const at: Pt = [Math.round(p[0]), Math.round(p[1])], turn = this.turnAt(at, seat)
      if (turn === null) continue
      const { form, name, size } = seat, h: HallWish = { at, size, turn, form, name }
      this.found.push(h)
      this.taken.push(h)
      return h
    }
    return null
  }
}

/** Barracks near the castle or under the wall, and an arsenal beside them. */
export function pickMilitary(seats: Seats, site: Site, brief: Brief, { market, castle, harbours }: Anchors): void {
  const n = brief.population, said = (form: HallForm, word: RegExp) => brief.halls?.some(h => h.form === form || (h.name && word.test(h.name))), r = new Rng(brief.seed, 44), mixed = (spots: Pt[]) => spots.map(p => ({ p, k: r.next() })).sort((a, b) => a.k - b.k).map(o => o.p)
  if (brief.walls === 'none' && !castle) return
  let camp: HallWish | null = null
  if (n >= WORKS.barracks && !said('barracks', /казарм|barrack/i)) {
    const t = Math.max(0, Math.min(1, Math.log10(n / WORKS.barracks))), size = [Math.round(46 + 10 * t), Math.round(42 + 12 * t)] as const, near = castle ? castle.radius * 1.3 + glacis(n) + Math.hypot(...size) / 2 : 0
    camp = seats.put({ form: 'barracks', name: 'Казармы', size, clear: { castle: glacis(n) + 4, market: 50 }, spots: [...(castle ? mixed([8, 26, 48].flatMap(l => circle(castle.at, near + l, 14))).filter(p => dist(p, market) < Math.min(0.62 * site.R, dist(castle.at, market) + 12)) : []), ...mixed([0.4, 0.5].flatMap(k => circle(market, k * site.R, 16)))] })
  }
  if (n >= WORKS.arsenal && !said('arsenal', /арсенал|arsenal/i)) {
    const size = [17, n > 20000 ? 46 : 38] as const, by = (at: Pt, l: number[]) => mixed(l.flatMap(d => circle(at, d, 12))).filter(p => dist(p, market) < 0.55 * site.R)
    seats.put({ form: 'arsenal', name: 'Арсенал', size, clear: { castle: glacis(n) + 6, market: 40 }, spots: [...(harbours[0] ? by(harbours[0].at, [75, 95, 120]) : []), ...(camp ? by(camp.at, [70, 90, 115]) : []), ...mixed([0.32, 0.42].flatMap(k => circle(market, k * site.R, 14)))] })
  }
}

/** A leper house beside a road, away from the town. */
export function pickLeper(seats: Seats, site: Site, brief: Brief, { market, entries }: Anchors): void {
  if (brief.population < WORKS.leper || brief.halls?.some(h => h.form === 'leper' || (h.name && /лепроз|прокаж|leper|lazar/i.test(h.name)))) return
  const r = new Rng(brief.seed, 50), size = LEPER.size, roads = entries.map(e => ({ e, k: r.next() })).sort((a, b) => a.k - b.k).map(o => o.e), aside = Math.hypot(...size) * 0.375 + 14
  const spots = [1.6, 1.75, 1.48].flatMap(k => roads.flatMap(e => { const d = unit(sub(e, market)), side: Pt = [-d[1], d[0]]; return [1, -1].flatMap(s => [aside, aside + 22].map((l): Pt => add(market, add(scale(d, k * site.R), scale(side, s * l))))) }))
  // Its gate looks at the road, where the alms come from.
  seats.put({ form: 'leper', name: 'Лепрозорий', size, clear: { market: 1.15 * site.R, castle: 90 }, turns: p => entries.map(e => nearestOn(p, [e, market])).sort((a, b) => dist(a, p) - dist(b, p)).slice(0, 1).map(q => degrees(p, q)), spots })
}

/** Everything trade needs: a covered market and guild halls at the great square, a customs house at the harbour or on the road to a gate, and a granary. */
export function pickTrade(seats: Seats, site: Site, brief: Brief, { market, castle, harbours, entries }: Anchors): void {
  const n = brief.population, r = new Rng(brief.seed, 46), free = (form: HallForm, word: RegExp) => !brief.halls?.some(h => h.form === form || (h.name && word.test(h.name))), mixed = (spots: Pt[]) => spots.map(p => ({ p, k: r.next() })).sort((a, b) => a.k - b.k).map(o => o.p)
  // Beside the square, the front over it.
  const half = Math.sqrt(marketArea(n)) / 2, beside = (deep: number) => [2, 9, 18].flatMap(l => mixed(circle(market, half * 1.12 + deep / 2 + l, 20))), at = { market: half * 0.72, castle: glacis(n) + 6 }
  if (n >= WORKS.market && free('market', /крыт\S* рынок|торговы\S* ряд|market ?hall/i)) { const size = [n > 15000 ? 21 : 18, n > 15000 ? 40 : 32] as const; seats.put({ form: 'market', name: 'Крытый рынок', size, clear: at, spots: beside(size[0]) }) }
  if (n >= WORKS.guild && free('guild', /гильди|цех|guild/i)) for (const name of ['Дом гильдии', 'Дом ткачей', 'Дом кузнецов'].slice(0, n >= 24000 ? 3 : n >= 12000 ? 2 : 1)) { const size = [16, r.pick([12, 20, 20])] as const; seats.put({ form: 'guild', name, size, clear: at, spots: beside(size[0]) }) }
  if (n >= WORKS.customs && free('customs', /таможн|мытн|customs/i) && (harbours[0] || brief.walls !== 'none')) {
    const way = (e: Pt): Pt[] => { const d = unit(sub(e, market)), side: Pt = [-d[1], d[0]]; return [0.72, 0.62, 0.8, 0.5].flatMap(k => [1, -1].map((s): Pt => add(market, add(scale(d, k * site.R), scale(side, s * 24))))) }
    // It looks at the ships, or at the carts.
    const quay = harbours[0], looks = (p: Pt): number[] => { const to = quay ? quay.at : entries.map(e => nearestOn(p, [e, market])).sort((a, b) => dist(a, p) - dist(b, p))[0] ?? market; return [degrees(p, to)] }
    seats.put({ form: 'customs', name: 'Таможня', size: [18, 24], clear: { market: half * 0.8, quay: 24, castle: glacis(n) + 6 }, turns: looks, spots: quay ? [58, 72, 90].flatMap(l => mixed(circle(quay.at, l, 14))) : mixed([...entries]).flatMap(way) })
  }
  if (n >= WORKS.granary && free('granary', /амбар|зернохран|житниц|granary/i)) { const size = [15, n > 20000 ? 42 : 32] as const; seats.put({ form: 'granary', name: 'Зернохранилище', size, clear: { market: half + 10, castle: glacis(n) + 6 }, spots: [...(harbours[0] ? mixed([100, 125].flatMap(l => circle(harbours[0]!.at, l, 14))) : []), ...(castle ? mixed(circle(castle.at, castle.radius * 1.3 + glacis(n) + 40, 14)) : []), ...mixed([0.45, 0.56].flatMap(k => circle(market, k * site.R, 16)))].filter(p => dist(p, market) < 0.62 * site.R) }) }
}
