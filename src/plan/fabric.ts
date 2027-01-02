import { dist, lineDistance, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { layLanes, onStreet, reserved, roomOf, streetsOf, type Block, type Lane } from './blocks.ts'
import { FABRIC, huddle } from './brief.ts'
import { courtOn } from './courts.ts'
import { densities, divide, heartOf, middle } from './districts.ts'
import { boxOf, halve, isWedge, left, slice } from './faces.ts'
import { makeHouse, makeLots, placeNave, type House, type Lot } from './lots.ts'
import { ditch } from './moats.ts'
import { campGround } from './outskirts.ts'
import type { Plan } from './plan.ts'
import { roomsOf } from './port.ts'
import { areaOf, band, common, cut, edgeDistance, grow, join, pieces, simplify, type Shape } from './poly.ts'
import { BUILT } from './wards.ts'
import { villageAt } from './villages.ts'
import { yardsIn, type Yard } from './yards.ts'

/** What fills the skeleton of a town. */
export interface Fabric {
  lanes: Lane[]
  blocks: Block[]
  lots: Lot[]
  /** What the fences go around. */
  yards: Yard[]
  houses: House[]
  /** Yards of churches. */
  closes: Ring[]
  fields: Ring[]
  facts: { /** On a street. */ houses: number; /** Second houses in the yards. */ backs: number; /** People in one house on a street. */ people: number; /** Share of the land of blocks under houses. */ built: number; /** Square metres of a usual house. */ size: number }
}

/** A bank steeper than this stays green. */
const STEEP = 0.45
/** A long house has one floor, so it needs land more level than this. */
const EVEN = 0.13

export function weave(p: Plan): Fabric {
  const { brief } = p, usual = { density: Math.min(FABRIC.density[1], (brief.density ?? 1) * huddle(brief)), houses: brief.houses ?? 1, seed: brief.seed, room: roomOf(p) }, own = densities(p), { lanes, blocks: all } = layLanes(p), { blocks, closes, naves } = parishes(p, all)
  const roads = streetsOf(p, lanes.filter(l => l.own)), streets = streetsOf(p, lanes), lots: Lot[] = [], houses: House[] = [...naves], courts: Yard[] = [], closed = new Set<number>()
  const { grid: g, height } = p.site, tilt = (r: Ring): number => { const [x, y] = middle(r), z = (u: number, v: number) => g.read(height, [x + u, y + v]); return Math.hypot(z(6, 0) - z(-6, 0), z(0, 6) - z(0, -6)) / 12 }
  for (const c of p.castles) houses.unshift({ ring: c.keep, front: -1, role: 'castle', district: '' })
  if (p.castle && !p.castles.length) houses.unshift({ ring: keepOf(p.castle), front: -1, role: 'castle', district: '' })
  for (const [k, b] of blocks.entries()) {
    // Behind the gates only the road is a street; the backs look at the fields.
    // A density set by hand is the last word; the kind of a district only shifts the usual one.
    const by = BUILT[b.district.ward], habits = { ...usual, density: own.get(b.district) ?? usual.density * by.density, houses: usual.houses * by.houses, ...(b.district.own === 'village' ? { density: own.get(b.district) ?? 1, room: 1.35 } : {}) }, near = b.district.kind === 'suburb' ? (b.district.own ? streets : roads).filter(r => lineDistance(middle(b.ring), r.line) < 120) : null
    const court = brief.courts && b.district.own !== 'village' && tilt(b.ring) < EVEN ? courtOn(b, brief.courts, habits.houses, brief.seed) : null
    if (court) {
      courts.push({ ring: court.yard, street: court.yard.map(() => true), houses: [], old: false, closed: true })
      closed.add(k)
      for (const { ring, front, homes } of court.houses) {
        lots.push({ ring, street: ring.map((_, i) => i < ring.length / 2 - 1), house: houses.length, block: k })
        houses.push({ ring, front, role: 'house', district: b.district.id, homes })
      }
      continue
    }
    for (const l of makeLots(b, habits, near ? at => onStreet(at, near) : () => true)) {
      const h = tilt(l.ring) > STEEP ? null : makeHouse(l, b, habits)
      lots.push({ ...l, house: h ? houses.length : -1, block: k })
      if (!h) continue
      houses.push({ ring: h.ring, front: h.front, role: 'house', district: b.district.id })
      if (h.back) houses.push({ ring: h.back, front: -1, role: 'house', district: b.district.id, back: true })
    }
  }
  for (const c of p.camps) for (const h of c.huts) houses.push({ ring: h.ring, front: 1, role: 'house', district: '', hut: true })
  const mine = blocks.map((): Lot[] => [])
  for (const l of lots) mine[l.block]!.push(l)
  const yards = [...blocks.flatMap((b, k) => (closed.has(k) ? [] : yardsIn(brief.seed, houses, mine[k]!, b.district.kind === 'old'))), ...courts]
  const afar = new Set(p.districts.filter(d => d.own === 'village').map(d => d.id)), homes = houses.filter(h => h.role === 'house' && !h.back && !h.hut && !afar.has(h.district)), plain = homes.map(h => signedArea(h.ring)).sort((a, b) => a - b), rear = houses.filter(h => h.back), land = blocks.reduce((s, b) => s + signedArea(b.ring), 0)
  return { lanes, blocks, lots, yards, houses, closes, fields: fieldsOf(p), facts: { houses: plain.length, backs: rear.length, people: brief.population / Math.max(1, homes.reduce((s, h) => s + (h.homes ?? 1), 0)), built: (plain.reduce((a, b) => a + b, 0) + rear.reduce((a, h) => a + signedArea(h.ring), 0)) / Math.max(1, land), size: plain[plain.length >> 1] ?? 0 } }
}

/** The palace inside the castle wall. */
function keepOf(ring: Ring): Ring {
  const size = Math.sqrt(signedArea(ring))
  for (const by of [0.17, 0.13, 0.1, 0.07]) { const s = pieces(grow([ring], -Math.max(7, by * size)))[0]?.[0]; if (s && signedArea(s) > 0.22 * signedArea(ring)) return simplify(s, 1.2, true) }
  const c = middle(ring)
  return ring.map((q): Pt => [c[0] + (q[0] - c[0]) * 0.55, c[1] + (q[1] - c[1]) * 0.55])
}

/** The main church at the market and parish churches in the quarters, each in a yard cut from a block. */
function parishes(p: Plan, all: readonly Block[]): { blocks: Block[]; closes: Ring[]; naves: House[] } {
  const { population: n, seed } = p.brief, blocks = [...all], closes: Ring[] = [], naves: House[] = [], heart = p.market.length ? middle(p.market) : p.anchors.market
  if (p.brief.churches === false) return { blocks, closes, naves }
  const build = (b: Block, role: 'church' | 'cathedral', long: number, wide: number): boolean => {
    const box = boxOf(b.ring), want = (long + 11) * (wide + 13), area = signedArea(b.ring)
    let yard = b.ring, rest: Ring | null = null
    if (area > 1.75 * want) {
      // One end of the block, the one nearer to the heart of the quarter.
      const by = Math.max(wide + 11, Math.min(0.6 * box.long, want / box.wide)), side = dist(heart, [box.at[0] + box.axis[0], box.at[1] + box.axis[1]]) < dist(heart, box.at) ? 1 : -1, d: Pt = [box.axis[0] * side, box.axis[1] * side]
      const [far, near] = slice(b.ring, [box.at[0] + d[0] * (box.long / 2 - by), box.at[1] + d[1] * (box.long / 2 - by)], left(d))
      if (!far || !near) return false
      yard = near; rest = far
      if (signedArea(yard) > signedArea(b.ring) * 0.75) { yard = b.ring; rest = null }
    }
    const nave = placeNave(yard, long, wide)
    if (!nave) return false
    const k = blocks.indexOf(b)
    if (rest) blocks[k] = { ...b, ring: rest }; else blocks.splice(k, 1)
    closes.push(yard)
    naves.push({ ring: nave, front: -1, role, district: b.district.id })
    return true
  }
  const grand = n >= 3000 ? Math.min(1, 0.62 + n / 60000) : 0
  if (grand) for (const b of [...blocks].filter(o => o.district.kind !== 'suburb').sort((a, b) => edgeDistance(heart, [a.ring]) - edgeDistance(heart, [b.ring])).slice(0, 14)) if (build(b, 'cathedral', 62 * grand, 25 * grand)) break
  // One parish for about fifteen hundred people; a monastery has a church of its own.
  let wanted = Math.max(1, Math.round(n / 1500)) - (grand ? 1 : 0)
  const small = Math.min(1, 0.8 + n / 50000), r = new Rng(seed, 24), quarters = p.districts.filter(d => d.kind !== 'suburb').map(d => ({ d, at: middle(pieces(d.shape).sort((a, b) => areaOf(b) - areaOf(a))[0]![0]!), first: p.nuclei.some(o => o.kind === 'abbey' && edgeDistance(o.at, d.shape) < 40) ? 0 : 1, a: d.area * r.range(0.8, 1.2) })).sort((a, b) => a.first - b.first || b.a - a.a)
  for (let turn = 0; turn < 3 && wanted > 0; turn++) for (const { d, at } of quarters) {
    if (wanted <= 0) break
    const free = blocks.filter(b => b.district === d && signedArea(b.ring) > 650 && naves.every(o => dist(middle(o.ring), middle(b.ring)) > 95)).sort((a, b) => dist(middle(a.ring), at) - dist(middle(b.ring), at))
    for (const b of free.slice(0, 4)) if (build(b, 'church', r.range(25, 32) * small, r.range(11, 13.5) * small)) { wanted--; break }
  }
  // A village and a large suburb have a church of their own.
  for (const d of p.districts) {
    const v = d.own === 'village' ? villageAt(p.villages, heartOf(d.shape)) : undefined
    if (!d.own || (d.own === 'village' ? (v?.houses ?? 0) < 12 : d.area < 25_000)) continue
    const c = v?.at ?? heartOf(d.shape), k = d.own === 'village' ? 0.72 : 0.85
    for (const b of blocks.filter(b => b.district === d && signedArea(b.ring) > 650).sort((a, b) => edgeDistance(c, [a.ring]) - edgeDistance(c, [b.ring])).slice(0, 5)) if (build(b, 'church', 27 * k, 12 * k)) break
  }
  return { blocks, closes, naves }
}

/** Strips of ploughed land around the town, on ground that is not too steep. */
function fieldsOf(p: Plan): Ring[] {
  const { site, brief } = p, { grid: g } = site, now = p.stages.at(-1) ?? [], out: Ring[] = [], limit = g.half - 20, wide = Math.max(150, 0.62 * site.R)
  const town = join(now, ...p.districts.filter(d => d.kind === 'suburb').map(d => d.shape)), around: Shape = common(grow(town, wide), [[[-limit, -limit], [limit, -limit], [limit, limit], [-limit, limit]]])
  const land = common(cut(around, join(grow(town, 34), site.banks, site.rough, ...p.roads.map(r => band(r.line, 22, true)), ...(p.castle ? [grow([p.castle], 60)] : []), ...p.greens.map(g => grow(g.shape, 4)), ...p.ponds.map(o => grow([o.ring], 9)), ...roomsOf(p).map(r => grow([r], 6)), ditch(p.moats, 5), ...p.inns.map(o => grow([o.ring], 7)), campGround(p.camps, 7))), site.firm), goal = 7000 + 14 * site.R
  /** A field with sides as straight as the land allows: ploughs do not follow every bend. */
  const plain = (s: Ring): Ring => {
    for (const by of [11, 7, 4, 2]) { const t = simplify(s, by, true); if (t.length > 2 && signedArea(t) > 0.7 * signedArea(s) && areaOf(cut([t], land)) < 12 && out.every(o => areaOf(common([t], [o])) < 1)) return t }
    return simplify(s, 0.8, true)
  }
  for (const part of pieces(land)) {
    // A hole is opened towards the outer side, as streets do.
    const queue: Ring[] = pieces(part.length > 1 ? cut(part, band([[-limit, 0.3], [limit, 0.3]], 0.2)) : part).map(s => s[0]!)
    while (queue.length) {
      const f = queue.pop()!, a = signedArea(f), c = middle(f), r = new Rng(brief.seed, 25, Math.round(c[0]), Math.round(c[1]))
      if (a < 900) continue
      const way = a > 1.8 * goal ? divide(f, r, 'usual', (ring, path) => halve(ring, path).map(signedArea)) : null
      if (way) { queue.push(...halve(f, simplify(way, 1)).filter(o => o.length > 2)); continue }
      const slope = Math.hypot(g.read(site.height, [c[0] + 15, c[1]]) - g.read(site.height, [c[0] - 15, c[1]]), g.read(site.height, [c[0], c[1] + 15]) - g.read(site.height, [c[0], c[1] - 15])) / 30, far = edgeDistance(c, town) / wide
      if (slope > 0.16 || r.next() > 0.92 - 0.55 * far) continue
      const s = pieces(grow([f], -3.5))[0]?.[0]
      if (s && signedArea(s) > 700 && !(site.marsh.length && areaOf(common([s], site.marsh)) > 1) && boxOf(s).wide > 16) out.push(plain(s))
    }
  }
  return out
}

/** Everything that is wrong with the fabric, in plain words. */
export function flaws(p: Plan, w: Fabric): string[] {
  const out: string[] = [], name = (r: Ring) => middle(r).map(Math.round).join(), shapes = w.houses.map(h => h.ring), whole = shapes.reduce((s, r) => s + signedArea(r), 0), once = areaOf(join(...shapes.map(r => [r])))
  if (whole - once > 0.0005 * whole + 2) out.push(`Houses overlap: ${Math.round(whole - once)} m²`)
  const plain = shapes.filter((_, i) => w.houses[i]!.role !== 'castle').map(r => [r]), built = join(...plain), over = (what: string, s: Shape, most = 3) => { const a = areaOf(common(built, s)); if (a > most) out.push(`Houses ${what}: ${Math.round(a)} m²`) }
  over('on streets', join([], ...streetsOf(p, w.lanes).map(l => band(l.line, l.width - 0.3))))
  over('in the water', p.site.water)
  over('on the square', join([p.market], ...p.squares.map(s => [s])))
  if (p.greens.length) over('on greenery', join(...p.greens.map(g => grow(g.shape, -0.3))))
  if (p.ponds.length) over('in a pond', join(...p.ponds.map(o => [o.ring])))
  if (p.marsh.land.length) { over('in a marsh', p.marsh.land); if (areaOf(common(join([], ...w.fields.map(r => [r])), p.marsh.land)) > 5) out.push('Fields in a marsh') }
  if (p.inns.length) over('on an inn', join(...p.inns.map(o => [o.ring])))
  // Slivers of a few centimetres add up in a large town.
  over('on the wall or at a gate', reserved(p), Math.max(12, 0.0001 * whole))
  if (p.castle) over('in the castle', [p.castle])
  for (const h of w.houses) {
    if (signedArea(h.ring) < 20 || h.ring.some(q => !Number.isFinite(q[0]))) out.push(`House too small at ${name(h.ring)}`)
    if (h.role === 'house' && !h.back && h.front < 0) out.push(`House without a way to a street at ${name(h.ring)}`)
  }
  const homes = w.houses.filter(h => h.role === 'house' && !h.homes), wedges = homes.filter(h => isWedge(h.ring)).length
  if (wedges > 0.01 * homes.length + 1) out.push(`Wedge-shaped houses: ${wedges}`)
  const { people, built: share } = w.facts, free = p.brief.density === undefined && p.brief.houses === undefined && p.brief.lanes === undefined && !p.brief.areas
  if (free && (people < 3.5 || people > 11)) out.push(`People per house: ${people.toFixed(1)}`)
  if (free && (share < 0.17 || share > 0.7)) out.push(`Built up: ${(share * 100).toFixed(0)}% of the blocks`)
  if (p.brief.churches === false) { if (w.houses.some(h => h.role === 'cathedral' || h.role === 'church')) out.push('A church that nobody asked for'); return out }
  if (p.brief.population >= 3000 && !w.houses.some(h => h.role === 'cathedral')) out.push('No cathedral')
  if (!w.houses.some(h => h.role === 'church') && p.brief.population >= 3000) out.push('Not a single church')
  return out
}
