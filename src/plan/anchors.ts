import { add, dist, pointInRing, scale, sub, unit, type Pt } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { PINNED, sideAngle, type Brief, type Pin, type Pinned } from './brief.ts'
import { travel } from './field.ts'
import { inShape, walkLine } from './poly.ts'
import { SETBACK, type Site } from './site.ts'

/** A condition of the brief that could not be met. */
export interface Issue { what: Pinned; reason: string; /** False for a wish. */ hard: boolean }
export interface Anchors {
  market: Pt
  castle: { at: Pt; radius: number } | null
  /** `out` points from the quay to open water. */
  harbour: { at: Pt; out: Pt } | null
  /** Points on the border of the map where roads come in. */
  entries: Pt[]
  issues: Issue[]
}

const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const angle = ([x, y]: Pt) => Math.atan2(y, x)
export const riverGap = (s: Site, p: Pt): number => (s.river ? s.grid.read(s.bank, p) : Infinity)
const slopeAt = ({ grid: g, height }: Site, [x, y]: Pt): number => {
  const d = g.cell * 1.5, h = (a: number, b: number) => g.read(height, [x + a, y + b])
  return Math.hypot(h(d, 0) - h(-d, 0), h(0, d) - h(0, -d)) / (2 * d)
}

export const marketArea = (population: number): number => Math.min(15000, 1600 + population * 0.42)

/** Decides why the town stands here: the places everything else grows around. */
export function chooseAnchors(site: Site, brief: Brief): Anchors {
  const { grid: g, R, height, sea, cliff } = site, issues: Issue[] = [], r = new Rng(brief.seed, 2)
  const pinsOf = (what: Pinned) => brief.pins.filter(p => p.what === what && p.strength !== 'free')
  const fail = (p: Pin, reason: string) => issues.push({ what: p.what, reason, hard: p.strength === 'must' })
  const cells: Pt[] = []
  for (let y = -1.1 * R; y <= 1.1 * R; y += R / 22) for (let x = -1.1 * R; x <= 1.1 * R; x += R / 22) cells.push([x, y])
  const jitter = cells.map(() => r.next())
  /** The best cell; a pinned point wins, a pinned side leaves only its sector. */
  const pick = (what: 'market' | 'castle', from: Pt, room: number, score: (p: Pt) => number): Pt | null => {
    const pin = pinsOf(what)[0], half = g.half - room
    if (pin?.at) {
      const p = pin.at
      if (Math.abs(p[0]) > half || Math.abs(p[1]) > half) fail(pin, 'место за краем карты.')
      else if (g.read(sea, p) < 0 || riverGap(site, p) < 0) fail(pin, 'там вода.')
      else if (what === 'market' && (g.read(sea, p) < room || riverGap(site, p) < room)) fail(pin, `до воды меньше ${Math.round(room)} м, площадь не поместится.`)
      else return p
    }
    let best: Pt | null = null, top = -Infinity
    cells.forEach((p, i) => {
      if (pin?.side && (dist(p, from) < 0.12 * R || turnBetween(angle(sub(p, from)), sideAngle(pin.side)) > 0.62)) return
      const s = score(p) + jitter[i]! * 0.12
      if (s > top) { top = s; best = p }
    })
    if (!best && pin?.side) { fail(pin, 'с этой стороны нет подходящей суши.'); cells.forEach((p, i) => { const s = score(p) + jitter[i]! * 0.12; if (s > top) { top = s; best = p } }) }
    return best
  }

  const off = r.range(0.05, 0.4)
  const market = pick('market', [0, 0], 45, p => {
    const d = Math.hypot(...p) / R, shore = g.read(sea, p), bank = riverGap(site, p)
    if (d > 0.75 || shore < 60 || bank < 50) return -Infinity
    // The market is rarely in the very middle.
    return -0.9 * Math.max(0, d - off) - 7 * slopeAt(site, p) - Math.max(0, bank < 1e4 ? bank / R - 0.35 : 0)
  }) ?? [0, 0]

  let castle: Anchors['castle'] = null
  if (brief.castle) {
    const radius = Math.max(26, Math.min(80, 22 + Math.sqrt(brief.population) * 0.42)), room = radius * 0.8
    const free = cells.filter(p => g.read(sea, p) > room && riverGap(site, p) > room), hs = free.map(p => g.read(height, p)), low = Math.min(...hs), span = Math.max(6, Math.max(...hs) - low)
    // Never on top of the market, even in a village.
    const apart = radius * 1.45 + Math.sqrt(marketArea(brief.population)) * 0.8, most = Math.max(0.98 * R, apart * 1.3)
    const at = pick('castle', market, 20, p => {
      const d = dist(p, market) / R, shore = g.read(sea, p) - radius * g.read(cliff, p)
      if (d < 0.3 || d * R < apart || d * R > most || shore < room * 0.7 || riverGap(site, p) < room) return -Infinity
      // High, near the edge of a cliff, and not in the middle of the town.
      return (1.5 * (g.read(height, p) - low)) / span + 0.7 * g.read(cliff, p) * Math.exp(-Math.max(0, shore - radius) / 60) - 0.8 * Math.abs(d - 0.68) - 1.5 * Math.max(0, slopeAt(site, p) - 0.16)
    })
    if (at) castle = { at, radius }
  }

  let harbour: Anchors['harbour'] = null
  const pin = pinsOf('harbour')[0]
  if (brief.harbour || pin) {
    const quays: { at: Pt; out: Pt; score: number }[] = []
    const consider = (at: Pt, out: Pt) => {
      let sheltered = 0
      const ray = 0.9 * R, n = 14
      for (let i = 0; i < n; i++) { const a = angle(out) + ((i + 0.5) / n - 0.5) * Math.PI; for (let t = 30; t < ray; t += 25) if (g.read(sea, add(at, [Math.cos(a) * t, Math.sin(a) * t])) > 4) { sheltered += 1 / n; break } }
      const d = dist(at, market) / R, off = castle ? dist(at, castle.at) / castle.radius : 9
      if (off < 1.8) return
      quays.push({ at, out, score: (site.river ? 0 : 0.9 * sheltered) - 1.1 * d - 1.6 * g.read(cliff, at) + r.next() * 0.1 })
    }
    if (site.river) for (const [i, p] of site.river.line.entries()) {
      const b = site.river.line[i + 1]
      if (!b || dist(p, market) > 1.3 * R) continue
      const across = unit([p[1] - b[1], b[0] - p[0]]), toTown = (across[0] * (market[0] - p[0]) + across[1] * (market[1] - p[1])) > 0 ? 1 : -1
      consider(add(p, scale(across, (toTown * site.river.width) / 2)), scale(across, -toTown))
    } else for (const ring of site.water) for (const p of walkLine([...ring, ring[0]!], 24)) {
      if (dist(p, market) > 1.3 * R) continue
      const d = 12, out = unit([g.read(sea, [p[0] - d, p[1]]) - g.read(sea, [p[0] + d, p[1]]), g.read(sea, [p[0], p[1] - d]) - g.read(sea, [p[0], p[1] + d])])
      consider(p, out)
    }
    let fit = quays
    if (pin?.at) {
      fit = quays.filter(q => dist(q.at, pin.at!) < 130).sort((a, b) => dist(a.at, pin.at!) - dist(b.at, pin.at!)).slice(0, 1)
      if (!fit.length) fail(pin, 'рядом нет берега, до воды больше 130 м.')
    } else if (pin?.side) {
      fit = quays.filter(q => turnBetween(angle(sub(q.at, market)), sideAngle(pin.side!)) < 0.62)
      if (!fit.length) fail(pin, 'с этой стороны от рынка нет берега.')
    } else if (!quays.length && site.water.length) issues.push({ what: 'harbour', reason: 'не нашлось пологого берега рядом с городом.', hard: false })
    const best = fit.sort((a, b) => b.score - a.score)[0]
    if (best) harbour = { at: best.at, out: best.out }
  }

  // Roads come from the land border, as far from each other as they can.
  const edge: { p: Pt; a: number; s: number }[] = [], e = g.half - g.cell
  for (let t = -0.94; t < 1; t += 0.06) for (const p of [[e, t * e], [-e, t * e], [t * e, e], [t * e, -e]] as Pt[]) if (g.read(sea, p) > 60 && riverGap(site, p) > 60) edge.push({ p, a: angle(sub(p, market)), s: r.next() })
  // A cape may leave some of the border out of reach.
  const reach = travel(g, [[g.near(market), 0]], (_, to, l) => (sea[to]! < 8 ? Infinity : l)).cost, open = edge.filter(o => reach[g.near(o.p)]! < Infinity)
  const wanted = brief.entries ?? (brief.population < 1500 ? 2 : brief.population < 7000 ? 3 : brief.population < 20000 ? 4 : 5), entries: Pt[] = [], used: number[] = []
  const take = (o: { p: Pt; a: number }) => { entries.push(o.p); used.push(o.a) }
  for (const p of pinsOf('entry')) {
    const goal = p.side ? sideAngle(p.side) : angle(sub(p.at!, market)), near = open.filter(o => turnBetween(o.a, goal) < 0.45).sort((a, b) => turnBetween(a.a, goal) - turnBetween(b.a, goal))[0]
    if (near) take(near); else fail(p, `с этой стороны к городу нет пути по суше.`)
  }
  while (entries.length < wanted) {
    const gap = (o: { a: number }) => Math.min(Math.PI, ...used.map(a => turnBetween(o.a, a))), best = open.map(o => ({ o, s: Math.min(gap(o), 1.9) + o.s * 1.1 })).filter(({ o }) => gap(o) > 0.5).sort((a, b) => b.s - a.s)[0]
    if (!best) break
    take(best.o)
  }
  return { market, castle, harbour, entries, issues }
}

export const describeIssue = (i: Issue): string => `${PINNED[i.what][0]!.toUpperCase()}${PINNED[i.what].slice(1)}: ${i.reason}`
/** The point lies on land where one can build. */
export const onFirm = (s: Site, p: Pt): boolean => inShape(p, s.firm) && riverGap(s, p) > SETBACK
export const inAny = (p: Pt, rings: readonly (readonly Pt[])[]): boolean => rings.some(r => pointInRing(p, r))
