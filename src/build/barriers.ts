import { fenceLook, fencesOf } from '../core/walling.ts'
import type { Building, City } from '../core/city.ts'
import { add, bounds, dist, lerp, outward, scale, signedArea, sub, unit, type Pt, type Ring } from '../core/geom.ts'
import type { Barriers, Door } from '../core/foundry.ts'
import { campIn } from '../core/grounds.ts'
import { Lot } from '../core/halls.ts'
import { MeshSink } from '../core/mesh.ts'
import { ruinsOf } from '../core/ruins.ts'
import { isLandmark } from '../core/trades.ts'
import { band, common, cut, join, swell, type Shape } from '../plan/poly.ts'
import { drawHall } from './buildings/halls.ts'
import { doorEdge, doorOf, type HouseFact } from './buildings/house.ts'
import { buildBuildings } from './buildings/index.ts'
import { tidy } from './buildings/plan.ts'
import { gatePlan } from './environment/gate.ts'
import { buildBarrows } from './environment/barrows.ts'
import { buildCamps } from './environment/camps.ts'
import { buildMills } from './environment/mills.ts'
import { buildPort } from './environment/port.ts'
import { buildWalls } from './environment/walls.ts'
import type { Built } from './index.ts'
import { sectionOf, tidied } from './section.ts'

/** The cut goes above plinths and steps and below windows and arches. */
const CUT = 1.3
/** Ruins have holes of windows, so they are cut below them; what is lower can be stepped over. */
const LOW = 0.8
/** Big buildings stand on a base of this height. */
const PLINTH = 0.5
/** Thickness of the walls around the ward of a castle, metres. */
const WALL = 1.2
/** Nobody passes a narrower gap between two houses, metres. */
const GAP = 0.6

/** Everything of that kind that touches the frame. Big buildings are cut from their models, so that yards and passages stay open. */
export function barriersOf(city: City, { ground, options, edits, kinds }: Built, frame: Ring): Barriers {
  const box = bounds([frame]), near = (r: readonly Pt[], by = 0) => { const b = bounds([r]); return b.maxX + by > box.minX && b.minX - by < box.maxX && b.maxY + by > box.minY && b.minY - by < box.maxY }
  const solids: Shape[] = [], doors: Door[] = [], gates: (readonly [Pt, Pt])[] = [], big: { ring: Ring; at: Pt; out: Pt }[] = []
  const level = (z: number, sink: MeshSink) => sectionOf(base(sink), () => z, CUT)
  /** A model and what it tells: a castle has open ground on top of its lower walls. */
  const stand = (ring: Ring, front: { at: Pt; out: Pt }, sink: MeshSink, fact: HouseFact | undefined) => {
    const outer = level(ground.range(ring).max + PLINTH, sink), door = fact?.door
    if (fact?.deck === undefined) solids.push(outer)
    else {
      const f = door && facadeOf(door), way = f ? [f(-0.5, 0.5), f(0.5, 0.5), f(0.5, -WALL - 0.5), f(-0.5, -WALL - 0.5)] : []
      solids.push(cut(join(cut(outer, swell(outer, -WALL)), level(fact.deck, sink)), way.length ? [counterClockwise(way)] : []))
      if (f) gates.push([f(-0.5, -WALL / 2), f(0.5, -WALL / 2)])
      return
    }
    if (door) doors.push(door); else big.push({ ring, ...front })
  }
  const ruins = ruinsOf(city, options, edits)
  for (const h of city.houses) {
    if (h.gone || !near(h.ring)) continue
    // One walks into a ruin through its gaps. Charred posts are no walls.
    if (ruins.has(h.id)) { const sink = new MeshSink(); buildBuildings(city, ground, options, sink, { edits, kinds, only: id => id === h.id }); solids.push(sectionOf(base(sink), (x, y) => ground.height(x, y), LOW).filter(r => Math.abs(signedArea(r)) > 0.3)); continue }
    const kind = kinds[h.id] ?? h.role
    if (!isLandmark(kind) && !edits.houses[h.id]?.model) {
      const { ring } = tidy(h.ring, h.edges), door = doorOf(h, options.seed, kind)
      solids.push([ring])
      if (door) { const a = ring[door.edge]!, b = ring[(door.edge + 1) % ring.length]!; doors.push({ at: lerp(a, b, door.x / dist(a, b)), out: outward(a, b), width: door.width }) }
      continue
    }
    const sink = new MeshSink()
    stand(h.ring, frontOf(h), sink, buildBuildings(city, ground, options, sink, { edits, kinds, only: id => id === h.id }).get(h.id))
  }
  for (const h of city.given?.built ?? []) {
    if (!near(h.ring)) continue
    const sink = new MeshSink(), lot = new Lot(h.ring)
    stand(h.ring, { at: lot.p(lot.D, 0), out: lot.d }, sink, drawHall(h, city, ground, options, sink) ?? undefined)
  }
  const works = new MeshSink()
  buildWalls(city, ground, options, works)
  buildMills(city, ground, options, works)
  buildPort(city, ground, options, works)
  buildCamps(city, ground, options, works)
  buildBarrows(city, ground, options, works)
  // The logs of a palisade are thinner than anything a cut keeps.
  city.greens.forEach((r, i) => { const wall = near(r) && campIn(city, i)?.wall; if (wall) solids.push(common(band(wall, 0.8), [grown(frame)])) })
  // A gatehouse or a tower may stand in a neighbouring cell of the map, so the cut is limited by place, not by cell.
  solids.push(common(sectionOf(base(works).filter(p => touches(p.positions, box)), (x, y) => ground.height(x, y), CUT), [grown(frame)]))
  const whole = tidied(join(...solids), GAP, 1.5)
  for (const { ring, at, out } of big) { const door = greatDoor(whole, ring, at, out); if (door) doors.push(door) }
  return {
    solids: whole, doors,
    gates: [...gates, ...city.circuits.flatMap(c => c.gates).filter(g => near([g.pos], 12)).map(g => { const { frame: f, half } = gatePlan(g, 0); return [f.pt(0, half), f.pt(0, -half)] as const })],
    fences: fencesOf(city).filter(f => fenceLook(f, options)).map(f => f.pts).filter(l => near(l)),
  }
}

/** Places by a door: shares of its width along the wall and metres out of it. */
const facadeOf = ({ at, out, width }: Door) => (along: number, off: number): Pt => [at[0] - out[1] * along * width + out[0] * off, at[1] + out[0] * along * width + out[1] * off]
const counterClockwise = (r: Ring): Ring => (signedArea(r) < 0 ? [...r].reverse() : r)
const base = (s: MeshSink) => s.finish().filter(p => p.layer === 'base')
const touches = (p: Float32Array, b: ReturnType<typeof bounds>): boolean => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!) }
  return x1 > b.minX && x0 < b.maxX && y1 > b.minY && y0 < b.maxY
}
/** The frame with some room around it. */
function grown(ring: Ring): Ring {
  const b = bounds([ring]), by = 5
  return [[b.minX - by, b.minY - by], [b.maxX + by, b.minY - by], [b.maxX + by, b.maxY + by], [b.minX - by, b.maxY + by]]
}

function frontOf(h: Building): { at: Pt; out: Pt } {
  const { ring, edges } = tidy(h.ring, h.edges), k = Math.max(0, doorEdge(ring, edges)), a = ring[k]!, b = ring[(k + 1) % ring.length]!
  return { at: lerp(a, b, 0.5), out: outward(a, b) }
}

/** The first wall on the way in from the street. None where the way leads into an open yard. */
function greatDoor(s: Shape, ring: Ring, at: Pt, out: Pt): Door | null {
  const from = add(at, scale(out, 2)), b = bounds([ring]), deep = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) * 0.6
  let best: Door | null = null, first = deep
  for (const r of s) r.forEach((a, i) => {
    const c = r[(i + 1) % r.length]!, d = sub(c, a), l = Math.hypot(...d), det = d[0] * out[1] - d[1] * out[0]
    if (l < 1.2 || Math.abs(det) < l * 0.5) return
    const v = sub(from, a), t = (v[0] * out[1] - v[1] * out[0]) / det, far = (v[0] * d[1] - v[1] * d[0]) / -det
    if (t < 0 || t > 1 || far < 0 || far >= first) return
    first = far
    best = { at: lerp(a, c, t), out: outward(a, c), width: Math.min(2.4, l * 0.8) }
  })
  return best && unitTo(best, out)
}
/** Only a wall that faces the street has its door there. */
const unitTo = (d: Door, out: Pt): Door | null => { const u = unit(d.out); return u[0] * out[0] + u[1] * out[1] > 0.5 ? d : null }
