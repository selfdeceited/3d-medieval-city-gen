import { tr } from './lang.ts'
import type { TowerRoof } from './options.ts'
import type { City, Gate, WallCircuit } from './city.ts'
import { bounds, centroid, dist, inWater, lerp, lineDistance, pointInRing, type Pt, type Ring } from './geom.ts'
import type { Terrain } from './relay.ts'
import type { Walling } from './walling.ts'

/** A house in another place: its middle there, and degrees counterclockwise from how it stood on the map. */
export interface Moved { at: Pt; turn: number }
export type LandHow = 'smooth' | 'level' | 'raise' | 'lower'
/** Land put right by the user. `by` metres up or down, `to` metres above the water. */
export interface LandPatch { ring: Pt[]; how: LandHow; by?: number; to?: number }
/** What one tower of a wall has of its own. Height, reach and steepness of the roof are against the usual ones. */
export interface TowerLook { at: Pt; height?: number; size?: number; roof?: TowerRoof; pitch?: number }
export const TOWER_HEIGHT = [0.5, 2.5] as const, TOWER_SIZE = [0.6, 1.8] as const, PITCH = [0.4, 2] as const, MOST_LOOKS = 500
/** Changes to the place itself, on top of the map. Towers are known by their middle: `towers` are gone, `looks` are changed. */
export interface SiteEdits { moved: Record<string, Moved>; towers: Pt[]; land: LandPatch[]; looks?: TowerLook[]; /** Walls and fences, see walling.ts. */ walls?: Walling }
export const noSite = (): SiteEdits => ({ moved: {}, towers: [], land: [] })
export const siteCount = (s: SiteEdits | undefined): number => (s ? Object.keys(s.moved).length + s.towers.length + s.land.length + (s.looks?.length ?? 0) + Object.keys(s.walls ?? {}).length : 0)
export const MOST_PATCHES = 60, PATCH = [4, 150] as const, LIFT = [0.5, 40] as const

export interface Tower { at: Pt; r: number; of: 'city' | 'citadel' | 'gate'; /** What the map gives this one of its own. */ look?: TowerLook }
/** Middle of the towers beside a gate, as metres along the road and to its side, and their radius. */
export const gateTower = (city: Pick<City, 'towerRadius'>, roadWidth: number, strong: boolean) => { const r = city.towerRadius * (strong ? 0.6 : 0.5); return { r, along: 1, side: roadWidth / 2 + 0.35 + r + 0.15 } }
export const towerSize = (city: Pick<City, 'towerRadius'>, c: Pick<WallCircuit, 'role' | 'slim'>): number => c.slim ?? city.towerRadius * (c.role === 'citadel' ? 0.86 : 0.7)
/** Both towers of a gate, each with the side that it stands on. */
export const flanks = (city: Pick<City, 'towerRadius'>, g: Pick<Gate, 'pos' | 'dir' | 'roadWidth'>, strong: boolean): { way: 1 | -1; at: Pt; r: number }[] => { const { r, along, side } = gateTower(city, g.roadWidth, strong); return ([1, -1] as const).map(way => ({ way, r, at: [g.pos[0] + g.dir[0] * along - g.dir[1] * way * side, g.pos[1] + g.dir[1] * along + g.dir[0] * way * side] })) }
const here = (a: Pt, b: Pt): boolean => dist(a, b) < 0.6
export const lookAt = (looks: readonly TowerLook[] | undefined, at: Pt): TowerLook | undefined => looks?.find(l => here(l.at, at))
/** All towers of the walls. A tower of the castle building itself is a part of that house. */
export function towersOf(city: Pick<City, 'circuits' | 'towerRadius'>): Tower[] {
  return city.circuits.flatMap(c => {
    const strong = c.role === 'citadel'
    return [
      ...c.towers.map((at): Tower => ({ at, r: towerSize(city, c) * (lookAt(c.looks, at)?.size ?? 1), of: c.role, ...(lookAt(c.looks, at) ? { look: lookAt(c.looks, at)! } : {}) })),
      ...c.gates.flatMap(g => flanks(city, g, strong).filter(f => !g.bare?.includes(f.way)).map(({ at, r }): Tower => ({ at, r, of: 'gate' }))),
    ]
  })
}
export const towerName = (t: Tower): string => ({ city: tr('tower of the city wall'), citadel: tr('tower of the castle wall'), gate: tr('gate tower') })[t.of]
export const nearestTower = (at: Pt, towers: readonly Tower[]): { tower: Tower; away: number } | null => towers.map(tower => ({ tower, away: Math.max(0, dist(at, tower.at) - tower.r) })).sort((a, b) => a.away - b.away || dist(at, a.tower.at) - dist(at, b.tower.at))[0] ?? null
/** The walls without some of their towers, and with others changed. */
export function without(city: City, gone: readonly Pt[], looks: readonly TowerLook[] = []): City['circuits'] {
  if (!gone.length && !looks.length) return city.circuits
  const off = (p: Pt) => gone.some(q => dist(p, q) < 0.6), strong = (r: string) => r === 'citadel'
  return city.circuits.map(c => ({
    ...c, towers: c.towers.filter(t => !off(t)), ...(looks.length ? { looks: [...(c.looks ?? []).filter(l => !lookAt(looks, l.at)), ...looks.map(l => ({ ...lookAt(c.looks, l.at), ...l }))] } : {}),
    gates: c.gates.map(g => { const bare = flanks(city, g, strong(c.role)).filter(f => g.bare?.includes(f.way) || off(f.at)).map(f => f.way); return bare.length ? { ...g, bare } : g }),
  }))
}

const fine = (v: number) => Math.round(v * 1000) / 1000
/** The outline of a house of the map after its move. */
export function placed(ring: Ring, m: Moved | undefined): Ring {
  if (!m) return ring
  const [x, y] = centroid(ring), a = (m.turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return ring.map(([u, v]): Pt => [fine(m.at[0] + (u - x) * c - (v - y) * s), fine(m.at[1] + (u - x) * s + (v - y) * c)])
}

const around = (r: Ring, step: number): Pt[] => r.flatMap((a, i) => { const b = r[(i + 1) % r.length]!, n = Math.max(1, Math.ceil(dist(a, b) / step)); return Array.from({ length: n }, (_, k) => lerp(a, b, k / n)) })
/** Two outlines share land; walls that touch do not count. */
export function overlap(a: Ring, b: Ring): boolean {
  const p = bounds([a]), q = bounds([b])
  if (p.minX > q.maxX || p.maxX < q.minX || p.minY > q.maxY || p.maxY < q.minY) return false
  const into = (x: Ring, y: Ring) => [centroid(x), ...around(x, 0.5)].some(t => pointInRing(t, y) && lineDistance(t, y, true) > 0.15)
  return into(a, b) || into(b, a)
}

type Test = (ring: Ring) => string | null
/** Tells why an outline cannot stand somewhere within `reach` of a point, or null. `id` is the house itself, -1 for a new building; `others` stand there as well. */
function tester(t: Terrain, id: number, at: Pt, reach: number, others: readonly Ring[] = []): Test {
  const near = (pts: readonly Pt[], by: number) => { const b = bounds([pts]); return b.minX - by < at[0] + reach && b.maxX + by > at[0] - reach && b.minY - by < at[1] + reach && b.maxY + by > at[1] - reach }
  const houses = t.houses.map((h, k) => ({ ...h, k })).filter(h => h.k !== id && !h.gone && near(h.ring, 0)), pick = (l: Terrain['streets']) => l.filter(s => s.pts.length > 1 && near(s.pts, s.width))
  const streets = pick(t.streets), walls = pick(t.walls), rivers = pick(t.rivers), bridges = pick(t.bridges), water = t.water.filter(w => near(w, 1)), towers = (t.towers ?? []).filter(o => near([o.at], o.r)), own = t.houses[id]?.ring, built = others.filter(r => near(r, 0))
  // A house of the castle stays in there, all others stay out.
  const yard = t.citadel && near(t.citadel, 0) && !(own && pointInRing(centroid(own), t.citadel)) ? t.citadel : null
  return ring => {
    const edge = around(ring, 0.7), hits = (l: { pts: readonly Pt[]; width: number }, spare: number) => edge.some(p => lineDistance(p, l.pts) < l.width / 2 + spare) || l.pts.some(p => pointInRing(p, ring))
    const other = houses.find(h => overlap(ring, h.ring))
    if (other) return tr('house #{0} stands there', other.k)
    if (built.some(r => overlap(ring, r))) return tr('another building of yours stands there')
    if (rivers.some(l => hits(l, 0.5)) || (water.length && edge.some(p => inWater(p, water) || water.some(w => lineDistance(p, w, true) < 0.5)))) return tr('there is water')
    if (walls.some(l => hits(l, 0.3)) || towers.some(o => edge.some(p => dist(p, o.at) < o.r + 0.3) || pointInRing(o.at, ring))) return tr('the city wall is there')
    if (bridges.some(l => hits(l, 0.5))) return tr('a bridge is there')
    if (yard && edge.some(p => pointInRing(p, yard))) return tr('the castle yard is there')
    if (streets.some(l => hits(l, -0.25))) return tr('a street is there')
    return t.box && edge.some(p => p[0] < t.box!.minX + 2 || p[0] > t.box!.maxX - 2 || p[1] < t.box!.minY + 2 || p[1] > t.box!.maxY - 2) ? tr('that is the edge of the map') : null
  }
}

/** Direction from the nearest street to a point, square to the street, in degrees; null far from any street. */
function sideOf(p: Pt, streets: Terrain['streets']): number | null {
  let best = 25, out: number | null = null
  for (const { pts, width } of streets) for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, d = lineDistance(p, [a, b]) - width / 2
    if (d < best && dist(a, b) > 0.05) { best = d; out = ((Math.atan2(b[1] - a[1], b[0] - a[0]) + ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0]) ? 1 : -1) * (Math.PI / 2)) * 180) / Math.PI }
  }
  return out
}
const turned = (d: number) => { const t = ((d % 360) + 540) % 360 - 180; return Math.round(t * 10) / 10 + 0 }

const REACH = 14
/**
 * Where a house stands when it is moved to a point: at the point or on the nearest free land. `t` is the town as it is now, `was` the last move of the house.
 * Without a turn it keeps to its new street the side it kept to the old one.
 */
export function settle(t: Terrain, id: number, was: Moved | undefined, to: Pt, turn?: number, others: readonly Ring[] = []): { move: Moved; ring: Ring; /** Metres from the point asked for. */ off: number } | { why: string } {
  const now = t.houses[id]!.ring, from = centroid(now), old = sideOf(from, t.streets), next = sideOf(to, t.streets), more = turned(turn ?? (old === null || next === null ? 0 : next - old))
  const shape = placed(now, { at: [0, 0], turn: more }), size = Math.max(...shape.map(p => Math.hypot(...p))), test = tester(t, id, to, REACH + size + 1, others)
  const done = (p: Pt) => { const at: Pt = [fine(p[0]), fine(p[1])], move = { at, turn: turned((was?.turn ?? 0) + more) }; return { move, ring: shape.map(([u, v]): Pt => [fine(u + at[0]), fine(v + at[1])]), off: dist(to, at) } }
  const found = nearest(test, shape, to, from)
  return 'why' in found ? found : done(found.at)
}
/** The point itself or the nearest one where an outline around 0, 0 may stand; the search starts on the side of `from`. */
function nearest(test: Test, shape: Ring, to: Pt, from: Pt): { at: Pt } | { why: string } {
  const at = ([x, y]: Pt): Ring => shape.map(([u, v]): Pt => [u + x, v + y]), why = test(at(to))
  if (!why) return { at: to }
  for (let r = 1; r <= REACH; r++) for (let k = 0; k < 16; k++) {
    // Starts on the side the house came from.
    const a = Math.atan2(from[1] - to[1], from[0] - to[0]) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8), p: Pt = [to[0] + Math.cos(a) * r, to[1] + Math.sin(a) * r]
    // Its own place is no answer when it should go elsewhere.
    if ((dist(p, from) < 1.5 && dist(to, from) > 2) || test(at(p))) continue
    // Moves up to whatever is in the way.
    let bad = 0, good = 1
    for (let i = 0; i < 5; i++) { const m = (bad + good) / 2; if (test(at(lerp(to, p, m)))) bad = m; else good = m }
    return { at: lerp(to, p, good) }
  }
  return { why }
}

/** Where a new building of the given half depth and length stands: at the point or on the nearest free land. Without a turn its front looks at the nearest street. */
export function settleNew(t: Terrain, [deep, long]: readonly [number, number], to: Pt, turn: number | undefined, others: readonly Ring[]): { at: Pt; /** Degrees from east to north. */ turn: number; off: number } | { why: string } {
  const side = sideOf(to, t.streets), a = turn ?? (side === null ? 270 : side + 180), c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180)
  const shape = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): Pt => [c * x * deep - s * y * long, s * x * deep + c * y * long]), found = nearest(tester(t, -1, to, REACH + deep + long + 1, others), shape, to, [to[0] - c * 5, to[1] - s * 5])
  return 'why' in found ? found : { at: [fine(found.at[0]), fine(found.at[1])], turn: turned(a), off: dist(to, found.at) }
}
