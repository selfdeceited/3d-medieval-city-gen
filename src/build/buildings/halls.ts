import { NO_CUSTOMS, plainly } from './customs.ts'
import type { Building, City } from '../../core/city.ts'
import { add, centroid, dist, lerp, lineDistance, pointInRing, scale, signedArea, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { Lot, type HallShape } from '../../core/halls.ts'
import { mix, rgb, shade, type MeshSink, type Rgb, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { disc, Frame, frustum } from '../environment/frame.ts'
import { drawLighthouse } from '../environment/lighthouse.ts'
import { stoneColours } from '../environment/palette.ts'
import { shining } from '../environment/glow.ts'
import { abbeyOf } from '../../core/abbey.ts'
import { leperOf } from '../../core/leper.ts'
import { drawAbbey } from './abbey.ts'
import { drawLeper } from './leper.ts'
import { drawArsenal, drawBarracks } from './military.ts'
import { drawCustoms, drawGranary, drawGuild, drawMarket } from './commerce.ts'
import { drawMeadHall } from './meadHall.ts'
import { ballCourt, pyramidTemple } from './pyramids.ts'
import { drawArena, drawDome, drawRound } from './round.ts'
import { block, Brush, facade, panel, plan as spot, type Facade } from './brush.ts'
import { turret } from './castles.ts'
import { crestLine, drawCornerTurret, drawCrest, drawCupola } from './details.ts'
import { arcade } from './fittings.ts'
import { drawHouse, hex, houseStyle, type HouseFact } from './house.ts'
import { band, bays, belltower, coverFor, drawLandmark, hall, landmarkStyle, domeOf, gabled, tip, wonder, type LandmarkStyle, type Site } from './landmarks.ts'
import { drawArchWindow, drawPortal, drawRose, drawWindow } from './openings.ts'

/** Own ids for the chance in these buildings, far from the houses. */
const IDS = 900_000
/** Limewash and stone of palaces, and their roofs; the first of each is the one of the city. */
const FACES: readonly (Rgb | null)[] = [null, [232, 216, 186], [214, 186, 166], [226, 226, 220], [204, 188, 152]], ROOFS: readonly (Rgb | null)[] = [null, [84, 96, 114], [102, 134, 120], [150, 84, 62]]
const TOPS = ['dome', 'spire', 'pavilion', 'twin', 'belfry'] as const, WATER: Rgb = [70, 98, 110]

/** Buildings of the plan without a model of their own: palaces, town halls, inns. */
export function buildHalls(city: City, ground: Ground, o: StyleOptions, sink: MeshSink): void {
  for (const h of city.given?.built ?? []) drawHall(h, city, ground, o, sink)
}

/** One of them. Tells about its door and ward when it looks like a church or a castle of the map. */
export function drawHall({ ring, form, seed }: HallShape, city: City, ground: Ground, o: StyleOptions, sink: MeshSink): HouseFact | void {
  if (!ring.every(p => ground.contains(...p))) return
  const lot = new Lot(ring), grand = o.landmarks.masonry === 'stone' ? sink : sink.swap('masonry', o.landmarks.masonry)
  if (form === 'lighthouse') { lighthouseOn(ring, lot.d, seed, ground, o, sink); return }
  // On a small plot everything is a house.
  if (form === 'inn' || form === 'manor' || Math.min(lot.D, lot.W) < (form === 'guild' ? 4.5 : 6.5)) { household(lot, form === 'inn' ? form : 'manor', seed, ground, o, new Brush(sink, lot.at)); return }
  const base = landmarkStyle(o, o.fantasy.degree, city), brush = new Brush(grand, lot.at)
  if (form === 'keep' || form === 'temple') {
    // The front has the most air, so the door goes there.
    return drawLandmark({ ...building(seed, ring), edges: ring.map((_, i) => ({ clearance: i === 1 ? 12 : 4.1, open: 1 })) }, ground, base, brush, form === 'keep' ? 'castle' : lot.D + lot.W > 32 ? 'cathedral' : 'church')
  }
  const rng = new Rng(o.seed, IDS + seed, 20), plain = o.landmarks.masonry !== 'stone' || base.degree > 0.3, face = plain ? null : FACES[seed % FACES.length]!, top = plain ? null : ROOFS[(seed >> 1) % ROOFS.length]!
  const stone = face ? mix(base.stone, face, 0.6) : base.stone, roof = top ? mix(base.roof, top, 0.7) : base.roof
  const s: LandmarkStyle = { ...base, stone, roof, rubble: shade(stone, 0.88), cover: top ? coverFor(roof, base.wooden) : base.cover }, { min, max } = ground.range(ring)
  const site: Site = { grand: true, kind: s.flavour, ring, clear: ring.map(() => 12), floor: max + (form === 'dome' ? 0.75 : form === 'abbey' || form === 'barracks' || form === 'leper' ? 0.35 : form === 'arsenal' || form === 'granary' ? 0.25 : form === 'market' || form === 'customs' || form === 'guild' ? 0.4 : 0.7), low: min - 0.6, ground, rng, s, brush }
  const house = new Mansion(site, lot, seed)
  if (form === 'abbey') { drawAbbey(site, house, abbeyOf(ring, seed), o, (r, id, front, kind, floors) => { drawHouse(building(seed + 5000 * id, r, front), ground, houseStyle(plainly(o), 90), new Brush(sink, lot.at), kind, { floors }) }); return }
  if (form === 'barracks') { drawBarracks(site, house, seed); return }
  if (form === 'leper') { drawLeper(site, leperOf(ring, seed), (r, id, front) => { drawHouse(building(seed + 5000 * id, r, front), ground, houseStyle({ ...o, buildings: { ...o.buildings, ...NO_CUSTOMS, minFloors: 1, maxFloors: 1, stone: 0, jetty: 0, turrets: 0 } }, 90, 1), new Brush(sink, lot.at), 'house', { floors: 1 }) }); return }
  if (s.temple === 'pyramid' && form === 'arena') { ballCourt(site); return }
  if (s.temple === 'pyramid' && form === 'dome') { pyramidTemple(site, true, 'crossing'); return }
  if (form === 'arena') { drawArena(site, seed); return }
  if (form === 'round') { drawRound(site, house, lot, seed); return }
  if (form === 'dome') { drawDome(site, house, lot, seed); wonder(site); return }
  if (form === 'arsenal') { drawArsenal(site, house, lot); return }
  if (form === 'granary') { drawGranary(site, house, lot); return }
  if (form === 'market') { drawMarket(site, lot, seed); return }
  if (form === 'customs') { drawCustoms(site, house, lot, seed); return }
  if (form === 'great' && o.landmarks.masonry === 'logs') { const { roofCover: straw, gables } = o.buildings; drawMeadHall(site, lot, { gables, cover: straw === 'thatch' || straw === 'turf' ? straw : s.cover }); return }
  if (form === 'great') house.great()
  else if (form === 'townhall') house.townhall()
  else if (form === 'guild') drawGuild(site, house, lot, seed)
  else house.palace(form === 'court')
  wonder(site)
}

/** A lighthouse as big as its plot allows, its door to the front. */
export function lighthouseOn(ring: Ring, out: Pt, seed: number, ground: Ground, o: StyleOptions, sink: MeshSink): HouseFact {
  const at = centroid(ring), room = Math.min(9, lineDistance(at, ring, true)), r = room * 0.62, { min, max } = ground.range(ring), c = stoneColours(o)
  const painted = o.landmarks.masonry === 'stone' && seed % 3 === 0, stone: Rgb = painted ? mix(c.stone, [240, 236, 226], 0.75) : c.stone
  sink.beacons.push(drawLighthouse((piece, draw) => {
    const b = sink.get(piece === 'glow' ? 'glow' : piece === 'wood' ? 'timber' : piece === 'roof' ? c.cover : piece === 'stone' ? (painted ? 'plaster' : 'masonry') : 'masonry', piece === 'trim' || piece === 'wood' ? 'detail' : 'base', at)
    if (piece === 'glow') shining(b, 0, 0, () => draw(b)); else draw(b)
  }, new Frame(at, out), r, max + 0.05, min - 0.8, { stone, trim: c.trim, roof: c.roof, curve: Math.max(0.35, c.curve), ...(painted ? { band: [172, 70, 54] as Rgb } : {}) }, room * 0.2))
  return { kind: 'house', floors: 7, walls: 'stone', roof: 'pyramid', cover: 'shingle', wallColour: hex(stone), roofColour: hex(c.roof) }
}

export const building = (seed: number, ring: Ring, front = 1, shared: readonly number[] = []): Building => ({ id: IDS + seed, ring, edges: ring.map((_, i) => ({ clearance: shared.includes(i) ? 0 : 12, open: shared.includes(i) ? 0 : 1, ...(i === front ? { street: true as const } : {}) })), area: signedArea(ring), centre: centroid(ring), role: 'house', district: 0, centrality: 0.8 })

/** Inns and manors are big houses of the town, around a yard when there is room for one. */
function household(l: Lot, form: 'inn' | 'manor', seed: number, ground: Ground, o: StyleOptions, brush: Brush): void {
  const { D, W } = l, s = houseStyle(plainly(o), 90), draw = (ring: Ring, front: number, kind: 'house' | 'tavern' | 'stable', id = seed, shared: readonly number[] = []) => drawHouse(building(id, ring, front, shared), ground, s, brush, kind, { floors: kind === 'stable' ? 1 : Math.max(2, Math.min(3, Math.round(o.buildings.maxFloors))) })
  const use = form === 'inn' ? 'tavern' : 'house', yard = Math.min(D, W) >= 9.5
  if (!yard) { const deep = Math.min(D, 7); draw(l.box(D - 2 * deep + 0.4, D - 0.4, -W + 0.4, W - 0.4), 1, use); return }
  const t = Math.min(9, 0.42 * D + 3), side = seed % 2 ? 1 : -1, wide = Math.min(8, 0.62 * W), stone = shade(rgb(o.buildings.stoneColour), 0.95), m = brush.base('masonry')
  // An inn turns its long side to the street and has the yard behind; a manor stands back behind a wall.
  const inn = form === 'inn', wing = side > 0 ? [W - wide, W] as const : [-W, -W + wide] as const
  // A long front is made of several houses, wall to wall, each with a roof of its own.
  const n = Math.max(1, Math.round(W / 8)), cuts = Array.from({ length: n + 1 }, (_, i) => -W + (2 * W * i) / n), heart = n >> 1
  for (let i = 0; i < n; i++) { const back = i === heart ? 0 : 0.7; draw(inn ? l.box(D - t, D - back, cuts[i]!, cuts[i + 1]!) : l.box(-D, -D + t - back, cuts[i]!, cuts[i + 1]!), 1, i === heart ? use : 'house', seed + 5000 * (i === heart ? 0 : i + 2), [...(i ? [0] : []), ...(i < n - 1 ? [2] : [])]) }
  if (inn) draw(l.box(-D, D - t - 3, wing[0], wing[1]), side > 0 ? 0 : 2, 'stable', seed + 5000)
  else draw(l.box(-D + t + 0.6, D - 5, wing[0], wing[1]), side > 0 ? 0 : 2, 'house', seed + 5000)
  const z = (p: Pt) => ground.height(...p), wall = (a: Pt, b: Pt) => { const lo = Math.min(z(a), z(b)); const d = unit(sub(b, a)), c = lerp(a, b, 0.5), long = dist(a, b); if (long < 0.6) return; m.box(c, d, long, 0.45, lo - 0.6, Math.max(z(a), z(b)) + 1.9, stone, { top: true }); m.box(c, d, long + 0.1, 0.62, Math.max(z(a), z(b)) + 1.9, Math.max(z(a), z(b)) + 2.06, shade(stone, 1.08), { top: true, bottom: true }) }
  const rim = 0.3, far = -side * (W - rim)
  if (inn) { wall(l.p(D - t, far), l.p(-D + rim, far)); wall(l.p(-D + rim, far), l.p(-D + rim, side * (W - wide))); return }
  wall(l.p(-D + t, far), l.p(D - rim, far)); wall(l.p(D - rim, far), l.p(D - rim, far + side * (W - 2.2))); wall(l.p(D - rim, far + side * (W + 2.2)), l.p(D - rim, side * (W - rim)))
  for (const v of [far + side * (W - 2.2), far + side * (W + 2.2)]) { const p = l.p(D - rim, v), at = z(p); m.box(p, l.d, 0.8, 0.8, at - 0.6, at + 2.7, shade(stone, 1.05), { top: true }); frustum(m, p, 0.52, at + 2.7, 0, at + 3.5, 4, shade(stone, 1.1), Math.PI / 4 + Math.atan2(l.d[1], l.d[0])) }
}

interface Solid { ring: Ring; top: number }
/** One storey: how high it is and what its windows are like. */
export type Storey = readonly [number, 'low' | 'tall' | 'small']

type Skip = (x: number, storey: number) => boolean
const none: Skip = () => false, low: Skip = (_, j) => j === 0
/** Leaves the ground floor and the middle of the storey above it to a door and a great window. */
const centre = (half: number, room: number): Skip => (x, j) => j === 0 || (j === 1 && Math.abs(x - half) < room)

/** Big stone buildings, made of wings, pavilions and towers. */
export class Mansion {
  private readonly solids: Solid[] = []
  private readonly site: Site
  private readonly l: Lot
  private readonly seed: number
  /** Pointed windows, or round ones. */
  private readonly pointed: boolean
  constructor(site: Site, l: Lot, seed: number) { this.site = site; this.l = l; this.seed = seed; this.pointed = site.rng.chance(0.4) }

  /** No other part of the building stands before this piece of a wall. */
  private seen(f: Facade, x: number, z: number, half: number): boolean {
    return [x - half, x, x + half].every(t => { const p = spot(f, t, 0.35); return !this.solids.some(s => s.top > z && pointInRing(p, s.ring)) })
  }
  /** Rows of windows between flat pilasters. */
  private windows(f: Facade, storeys: readonly Storey[], pilasters: boolean, skip: (x: number, storey: number) => boolean = () => false): void {
    const { brush, s, floor, rng } = this.site, n = Math.max(1, Math.round((f.len - 1.6) / 3.7)), w = (f.len - 1.6) / n, m = brush.base('masonry'), high = storeys.reduce((t, [h]) => t + h, 0), light = shade(s.stone, 1.07)
    if (f.len < 3) return
    if (pilasters) for (let i = 0; i <= n; i++) { const x = 0.8 + i * w; if (this.seen(f, x, floor + 1, 0.4) && !skip(x, 0)) block(m, f, x - 0.3, x + 0.3, floor, floor + high - 0.5, 0.2, light) }
    if (!s.windows) return
    let z = floor
    for (const [j, [h, kind]] of storeys.entries()) {
      for (let i = 0; i < n; i++) {
        const x = 0.8 + (i + 0.5) * w
        if (!this.seen(f, x, z + h * 0.6, 0.9) || skip(x, j)) continue
        if (kind === 'tall') drawArchWindow(brush, f, x, z + 1, Math.min(1.7, w * 0.46), h - 1.9, s.stone, rng, this.pointed)
        else drawWindow(brush, f, x, z + h * 0.32, { frame: light, shutters: null, width: Math.min(1.3, w * 0.36), height: h * (kind === 'low' ? 0.46 : 0.44), ...(kind === 'low' ? { head: this.pointed ? 'pointed' as const : 'round' as const } : {}) }, rng.chance(0.3))
      }
      z += h
    }
  }
  /** A part with walls, bands between the storeys and a roof. */
  wing(ring: Ring, storeys: readonly Storey[], slope: number, opt: { type?: 'hip' | 'gable' | 'pyramid'; rise?: number; pilasters?: boolean; /** Gables rise above the roof. */ crest?: 'stepped' | 'bell'; skip?: (edge: number) => (x: number, storey: number) => boolean } = {}): number {
    const { site } = this, { floor, brush, s } = site, eave = floor + storeys.reduce((t, [h]) => t + h, 0), light = shade(s.stone, 1.07)
    brush.base('masonry').prism(ring, site.low, floor, shade(s.stone, 0.8), { top: true })
    const crested = (i: number) => !!opt.crest && s.crests && facade(ring, i).len < facade(ring, (i + 1) % ring.length).len, { profiles } = hall(site, ring, floor, eave, { type: opt.type ?? 'hip', slope, maxRise: opt.rise ?? 12 }, i => (crested(i) ? 0 : 0.5))
    profiles.forEach((p, i) => { if (crested(i) && p.length > 2) drawCrest(brush, facade(ring, i), crestLine(p, facade(ring, i).len, opt.crest!), eave, 'masonry', s.stone, light) })
    let z = floor
    for (const [h] of storeys.slice(0, -1)) { z += h; band(brush, ring, z - 0.22, 0.3, 0.16, light) }
    band(brush, ring, eave - 0.55, 0.4, 0.3, light)
    ring.forEach((_, i) => this.windows(facade(ring, i), storeys, opt.pilasters ?? false, opt.skip?.(i)))
    return eave
  }
  /** A window with a gable of its own that rises from the wall into the roof. */
  private lucarne(f: Facade, x: number, eave: number): void {
    const { site } = this, half = 0.95
    if (!gabled(site.s) || !this.seen(f, x, eave, half)) return
    const ring = [spot(f, x - half, 0.02), spot(f, x + half, 0.02), spot(f, x + half, -2.6), spot(f, x - half, -2.6)], g = facade(ring, 0)
    hall(site, ring, eave - 0.2, eave + 1.9, { type: 'gable', slope: 1.5, maxRise: 2 }, () => 0.12)
    if (site.s.windows) drawWindow(site.brush, g, half, eave + 0.3, { frame: shade(site.s.stone, 1.1), shutters: null, width: 0.85, height: 1.25 }, site.rng.chance(0.3))
  }
  lucarneAt(f: Facade, x: number, eave: number): void { this.lucarne(f, x, eave) }
  /** Another part of the building stands here, up to this height: no windows behind it. */
  stands(ring: Ring, top: number): void { this.solids.push({ ring, top }) }
  lucarnes(f: Facade, eave: number, every = 7.4): void { const n = Math.floor((f.len - 5) / every); for (let i = 0; i < n; i++) this.lucarne(f, f.len / 2 + (i - (n - 1) / 2) * every, eave) }
  chimney(p: Pt, z0: number, z1: number): void {
    const { brush, s } = this.site, m = brush.base('masonry'), c = shade(s.stone, 0.92)
    if (s.flat) return
    m.box(p, this.l.d, 0.9, 1.6, z0, z1, c, { top: true }); m.box(p, this.l.d, 1.1, 1.8, z1 - 0.35, z1 - 0.1, shade(c, 1.1), { top: true, bottom: true })
  }
  /** The great door of a front, with steps down to the ground. */
  door(f: Facade, x: number, width: number, height: number): void {
    const { site } = this, p = spot(f, x, 2)
    drawPortal(site.brush, f, x, site.floor, Math.min(site.floor, site.ground.height(...p)), Math.min(width, f.len * 0.5), height, site.s.stone, site.s.wood, this.pointed)
  }

  /** Wings around a yard: open to the front behind a railing, or closed by a fourth wing with the gate. */
  palace(closed: boolean): void {
    const { site, l, seed } = this, { D, W } = l, { s, floor, brush, rng } = site, k = s.scale, trim = shade(s.stone, 1.07), small = Math.min(D, W) < 17
    const storeys: Storey[] = small ? [[4.4 * k, 'low'], [5.2 * k, 'tall']] : [[4.8 * k, 'low'], [6.2 * k, 'tall'], [3.8 * k, 'small']], slope = rng.range(0.8, 1.15), top = s.flat ? (seed % 3 ? 'dome' as const : 'belfry' as const) : !domeOf(s) && seed % TOPS.length === 0 ? 'pavilion' as const : TOPS[seed % TOPS.length]!, corner = (['round', 'square', 'none'] as const)[(seed >> 1) % 3]!, pilasters = seed % 2 === 0
    const t = Math.max(7, Math.min(15, W * 0.44)), b = Math.max(9, Math.min(17, D * (closed ? 0.46 : 0.62))), r = Math.max(2.6, Math.min(4.4, t * 0.32)), open = 2 * (W - t) > 9 && 2 * D - b > 9
    // Towers stand out of the walls, so the walls stand back a little.
    const g = corner === 'none' ? 0.4 : corner === 'round' ? r * 0.55 : 0.9, X = D - g, Y = W - g, back = -X + b, front = closed ? X - b * 0.5 : X
    const ring = !open ? l.box(-X, X - 1.5, -Y, Y) : l.ring([-X, -Y], [front, -Y], [front, -Y + t], [back, -Y + t], [back, Y - t], [front, Y - t], [front, Y], [-X, Y]), face = open ? 3 : 1, at = facade(ring, face), high = floor + storeys.reduce((n, [h]) => n + h, 0)
    // The middle of the main wing stands out and up.
    const half = Math.max(4.5, Math.min(8, at.len * 0.2)), u0 = (open ? back : X - 1.5) - 7.5, u1 = u0 + 9, mid = l.box(u0, u1, -half, half), tall: Storey[] = [...storeys, [3.6 * k, 'small']], gateway = closed && open ? l.box(X - b * 0.86, X, -Y, Y) : null, lodge = gateway && l.box(X - b * 0.86 - 0.8, X + 0.8, -half * 0.9, half * 0.9)
    const ends: [number, number][] = [[X, -Y], [X, Y], [-X, Y], [-X, -Y]], towers = corner === 'none' ? [] : ends.map(([u, v]) => (corner === 'round' ? [u - 0.45 * r, v - Math.sign(v) * 0.45 * r] : [u - Math.sign(u) * (r - 0.7), v - Math.sign(v) * (r - 0.7)]) as [number, number])
    this.solids.push({ ring, top: high - 0.5 }, { ring: mid, top: high + 3 }, ...(gateway ? [{ ring: gateway, top: high - storeys.at(-1)![0] }, { ring: lodge!, top: high + 2 }] : []), ...towers.map(([u, v]) => ({ ring: l.box(u - r, u + r, v - r, v + r), top: high + 4 })))
    const loggia = !small && open && seed % 3 !== 2, eave = this.wing(ring, storeys, slope, { pilasters, skip: i => (loggia && i === face ? low : none) })
    if (loggia) for (const [a, e] of [[0.6, at.len / 2 - half - 0.3], [at.len / 2 + half + 0.3, at.len - 0.6]] as const) if (e - a > 3) arcade(brush, at, a, e, floor, storeys[0]![0] - 0.7, s.stone, shade(s.stone, 0.42))
    for (const i of open ? [0, 3, 6, 7] : [0, 1, 2, 3]) this.lucarnes(facade(ring, i % ring.length), eave)
    for (const v of [-0.62, -0.24, 0.24, 0.62]) this.chimney(l.p(-X + b * 0.32, v * Y), eave, eave + Math.min(12, b * 0.5 * slope) + 1.8)

    const crown = this.wing(mid, tall, top === 'twin' ? 1.5 : 1, { type: top === 'twin' ? 'gable' : 'hip', skip: i => (i === 1 ? centre(half, 1.9) : low) }), door = facade(mid, 1)
    this.door(door, door.len / 2, 2.8, 4.1 * k)
    if (s.windows) { drawArchWindow(brush, door, door.len / 2, floor + storeys[0]![0] + 0.9, 2.4, storeys[1]![0] - 1.4, s.stone, rng, this.pointed) }
    // A balcony over the door.
    block(brush.base('masonry'), door, door.len / 2 - 2.4, door.len / 2 + 2.4, floor + storeys[0]![0] + 0.05, floor + storeys[0]![0] + 0.35, 1.3, trim, true); for (let i = 0; i <= 8; i++) { const x = door.len / 2 - 2.3 + i * 0.575; block(brush.detail('masonry'), door, x - 0.09, x + 0.09, floor + storeys[0]![0] + 0.35, floor + storeys[0]![0] + 1.2, 1.25, trim, false, 1.07) }
    block(brush.detail('masonry'), door, door.len / 2 - 2.4, door.len / 2 + 2.4, floor + storeys[0]![0] + 1.2, floor + storeys[0]![0] + 1.36, 1.3, trim, true, 1.02)
    const heart = l.p((u0 + u1) / 2 - 0.4, 0), size = Math.min(half * 1.5, 8.4)
    if (top === 'dome') drawCupola(brush, heart, Math.min(half * 0.82, 4.4), crown + 1.4, 3.4 * k, domeOf(s) ?? 'half', { wall: trim, body: 'masonry', roof: s.roof, metal: s.metal, windows: s.windows })
    else if (top === 'spire') belltower(site, heart, l.d, size, crown - 1, crown + 7 * k, 'spire', size * 2.2 * k, this.pointed)
    else if (top === 'belfry') belltower(site, heart, l.d, size * 0.9, crown - 1, crown + 10 * k, seed % 2 ? 'battlements' : 'cupola', size, this.pointed)
    else if (top === 'twin') for (const v of [-half, half]) turret(site, l.p(u1 - 0.6, v), 1.9, site.low, crown + 3.4 * k, true)
    else tip(site, heart, crown + Math.min(half, 4.5) * s.pitch + 0.6)

    for (const [i, [u, v]] of towers.entries()) {
      if (corner === 'round') { turret(site, l.p(u, v), r, site.low, eave + (i < 2 ? 2 : 3.4) * k, true); continue }
      const box = l.box(u - r, u + r, v - r, v + r), e = this.wing(box, [...storeys, [2.8 * k, 'small']], 1.7, { type: 'pyramid', rise: 11 })
      if (!s.flat) tip(site, l.p(u, v), e + Math.min(11, r * 1.7 * s.pitch) - 0.2)
    }
    if (!open) return
    if (gateway) {
      const under = storeys.slice(0, -1).concat(small ? [] : [[1.4, 'low'] as Storey]).filter(([h]) => h > 2), e = this.wing(gateway, under, slope, { pilasters }), z = this.wing(lodge!, [...under, [3.4 * k, 'small']], 1.5, { type: 'hip', rise: 10, skip: i => (i % 2 ? centre(half * 0.9, 1.7) : low) })
      this.lucarnes(facade(gateway, 1), e)
      for (const i of [1, 3]) { const f = facade(lodge!, i); this.door(f, f.len / 2, 3.6, 4.6); if (s.windows && under[1]) drawArchWindow(brush, f, f.len / 2, floor + under[0]![0] + 1.4, 2, under[1][0] - 1.6, s.stone, rng, this.pointed) }
      if (!s.flat) tip(site, l.p(X - b * 0.43, 0), z + Math.min(10, half * 1.3 * s.pitch))
    } else this.railing(X, Y - t)
    this.yard(back + 1.5 + (u1 - back), front, Y - t)
  }

  /** Paving of the yard with a fountain in the middle. */
  private yard(u0: number, u1: number, half: number): void {
    const { site, l } = this, { brush, s, ground } = site, z = ground.range(l.box(u0, u1, -half, half)).max + 0.06, at = l.p((u0 + u1) / 2, 0), r = Math.min(3.4, half * 0.34, (u1 - u0) * 0.24), m = brush.base('masonry'), c = shade(s.stone, 1.02)
    brush.base('paving').polygon(l.box(u0 - 4, u1, -half, half).map(([x, y]): V3 => [x, y, z]), mix(s.stone, [150, 142, 126], 0.5))
    if (r < 1.2) return
    frustum(m, at, r, z - 0.3, r, z + 0.7, 16, c); disc(m, at, r, z + 0.7, 16, c); disc(brush.base('plaster'), at, r * 0.86, z + 0.72, 16, WATER)
    frustum(m, at, 0.34, z, 0.24, z + 2, 8, c); frustum(m, at, 0.3, z + 1.7, r * 0.42, z + 2.1, 12, c); disc(brush.base('plaster'), at, r * 0.4, z + 2.1, 12, WATER); frustum(m, at, 0.18, z + 2.1, 0.05, z + 3.3, 8, c)
  }
  /** A low wall with iron bars between the ends of two wings, and a gate in the middle. */
  private railing(u: number, half: number): void {
    const { site, l } = this, { brush, s, ground } = site, m = brush.base('masonry'), iron = brush.detail('metal'), c = shade(s.stone, 1.04), gap = Math.min(2.6, half * 0.4), dark: Rgb = [46, 46, 50], x = u - 0.6
    const z = (v: number) => ground.height(...l.p(x, v)), pier = (v: number, h: number) => { const p = l.p(x, v); m.box(p, l.d, 0.75, 0.75, z(v) - 0.5, z(v) + h, c, { top: true }); m.box(p, l.d, 0.95, 0.95, z(v) + h - 0.2, z(v) + h, shade(c, 1.06), { top: true, bottom: true }); frustum(m, p, 0.44, z(v) + h, 0, z(v) + h + 0.75, 6, c) }
    for (const side of [-1, 1]) {
      const a = side * gap, b = side * half, n = Math.max(1, Math.round((half - gap) / 4.2))
      for (let i = 0; i <= n; i++) pier(a + ((b - a) * i) / n, i ? 2.5 : 3.4)
      const mid = (a + b) / 2, long = half - gap, base = Math.max(z(a), z(b))
      m.box(l.p(x, mid), l.d, 0.4, long, Math.min(z(a), z(b)) - 0.5, base + 0.75, c, { top: true })
      iron.box(l.p(x, mid), l.d, 0.07, long, base + 2, base + 2.08, dark, { top: true, bottom: true })
      for (let v = 0.35; v < long; v += 0.42) iron.box(l.p(x, a + side * v), l.d, 0.05, 0.05, base + 0.75, base + 2.3, dark)
    }
  }

  /** A high hall with its gable to the front, aisles beside it and two slender towers. */
  great(): void {
    const { site, l, seed } = this, { D, W } = l, { s, floor, brush, rng } = site, k = s.scale, w = Math.max(5, Math.min(11, W * 0.52)), eave = floor + Math.min(17, 7 + w * 0.95) * k, r = Math.max(1.8, w * 0.26), X = D - 1, aisle = W - w > 4, high = floor + 7.2 * k
    const nave = l.box(-X, X, -w, w), spots: [number, number][] = [[X - r * 0.4, -w], [X - r * 0.4, w]]
    this.solids.push(...spots.map(([u, v]) => ({ ring: l.box(u - r, u + r, v - r, v + r), top: eave + 9 })))
    brush.base('masonry').prism(nave, site.low, floor, shade(s.stone, 0.8), { top: true })
    const { roof } = hall(site, nave, floor, eave, { type: 'gable', slope: 1.35, maxRise: 15 }, i => (i % 2 ? 0.2 : 0.5))
    if (aisle) for (const [v0, v1] of [[-W + 0.5, -w - 0.02], [w + 0.02, W - 0.5]] as const) { const side = l.box(-X + 1.5, X - 3.5, v0, v1); this.solids.push({ ring: side, top: high }); this.wing(side, [[7.2 * k, 'tall']], 0.6, { rise: 5, pilasters: true }) }
    for (const i of [0, 2]) bays(site, facade(nave, i), aisle ? high + 1.2 : floor, eave, 5.2, { depth: aisle ? 0.5 : 1.3, base: aisle ? high : site.low, pointed: this.pointed })
    for (const i of [1, 3]) {
      const f = facade(nave, i), mid = f.len / 2
      if (i === 1) this.door(f, mid, 3.2, 5)
      if (!s.windows) continue
      const rose = Math.min(3, w * 0.36), steep = gabled(s) && s.pitch === 1
      drawRose(brush, f, mid, steep ? eave - 0.4 : eave - rose - 0.7, rose, s.stone, true)
      if (steep) drawArchWindow(brush, f, mid, eave + roof.rise * 0.42, 1.2, Math.min(3, roof.rise * 0.26), s.stone, rng, this.pointed)
      for (const x of [-1, 0, 1]) if (i === 3 || x) drawArchWindow(brush, f, mid + x * w * 0.56, floor + (i === 1 ? 2.4 : 3), 1.3, (eave - floor) * (steep ? 0.42 : 0.34), s.stone, rng, this.pointed)
    }
    for (const [u, v] of spots) turret(site, l.p(u, v), r, site.low, eave + (seed % 2 ? 4.5 : 2) * k, true)
    // A lantern on the ridge lets the smoke out.
    const at = l.p(-X * 0.15, 0), z = eave + roof.rise, shape = domeOf(s)
    if (shape) drawCupola(brush, at, s.flat ? Math.min(w * 0.62, 5) : 1.5, s.flat ? eave : z - 1.2, s.flat ? 2.2 : 3, shape, { wall: shade(s.stone, 1.05), body: 'masonry', roof: s.roof, metal: s.metal, windows: true })
  }

  /** A block with an arcade below, a steep roof with gables and a belfry over the door. */
  townhall(): void {
    const { site, l, seed } = this, { D, W } = l, { s, floor, brush } = site, k = s.scale, side = Math.max(4.6, Math.min(8.5, W * 0.42)), X = D - 1.4, Y = W - 0.8, b = Math.min(2 * X, 17), storeys: Storey[] = [[4.6 * k, 'low'], [5.6 * k, 'tall'], ...(W > 11 ? [[3.6 * k, 'small'] as Storey] : [])]
    const deep = 2 * X - b > 7, t = Math.max(6, Math.min(10, Y * 0.55)), ring = deep && 2 * (Y - t) > 6 ? l.ring([X - b, -Y], [X, -Y], [X, Y], [X - b, Y], [-X, Y], [-X, Y - t], [X - b, Y - t], [X - b, -Y + t], [-X, -Y + t], [-X, -Y]) : l.box(X - b, X, -Y, Y), v = W > 12 && seed % 3 === 0 ? (seed % 2 ? 1 : -1) * (Y - side / 2) : 0
    // Two corners on one line are one wall.
    const whole = ring.length > 4 ? l.ring([X, -Y], [X, Y], [-X, Y], [-X, Y - t], [X - b, Y - t], [X - b, -Y + t], [-X, -Y + t], [-X, -Y]) : ring, face = ring.length > 4 ? 0 : 1, f = facade(whole, face), high = floor + storeys.reduce((n, [h]) => n + h, 0), tower = l.box(X - side + 1.2, X + 1.2, v - side / 2, v + side / 2)
    this.solids.push({ ring: whole, top: high - 0.5 }, { ring: tower, top: high + 20 })
    const x = f.len / 2 + v, eave = this.wing(whole, storeys, 1.3, { rise: 13, skip: i => (i === face ? low : none) })
    for (const [a, e] of [[0.7, x - side / 2 - 0.3], [x + side / 2 + 0.3, f.len - 0.7]] as const) if (e - a > 2.4) arcade(brush, f, a, e, floor, storeys[0]![0] - 0.7, s.stone, shade(s.stone, 0.42))
    whole.forEach((_, i) => this.lucarnes(facade(whole, i), eave, 5.6))
    if (gabled(s)) for (const e of [-1, 1]) if (Math.abs(v - e * Y) > side) drawCornerTurret(brush, { at: l.p(X, e * Y), out: unit(add(l.d, scale(l.n, e))) }, 1.35, floor + storeys[0]![0] + 1, eave + 1.8, { wall: s.stone, body: 'masonry', roof: s.roof, cover: s.cover, curve: 0.3, tip: 1.2, head: this.pointed ? 'pointed' : 'round', metal: s.metal })
    brush.base('masonry').prism(tower, site.low, floor, shade(s.stone, 0.8), { top: true })
    belltower(site, l.p(X + 1.2 - side / 2, v), l.d, side, floor, eave + (9 + side) * k, (['spire', 'pyramid', 'cupola', 'battlements'] as const)[seed % 4]!, side * 2.3 * k, this.pointed)
    this.door(facade(tower, 1), side / 2, 2.4, 3.9)
    // A clock face with its hand.
    const g = facade(tower, 1), z = eave + 3.4 * k, plaster = brush.detail('plaster'), dial = (r: number, off: number, c: Rgb) => plaster.polygon(Array.from({ length: 18 }, (_, i): V3 => { const a = (i / 18) * Math.PI * 2, p = spot(g, side / 2 + Math.cos(a) * r, off); return [p[0], p[1], z + Math.sin(a) * r] }), c), r = Math.min(1.5, side * 0.24)
    dial(r * 1.14, 0.1, s.metal); dial(r, 0.13, [232, 226, 208]); panel(brush.detail('metal'), g, side / 2 - 0.06, side / 2 + 0.06, z, z + r * 0.85, 0.17, [40, 40, 46]); panel(brush.detail('metal'), g, side / 2, side / 2 + r * 0.6, z - 0.06, z + 0.06, 0.17, [40, 40, 46])
  }
}
