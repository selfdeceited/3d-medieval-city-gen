import type { Building, City } from '../../core/city.ts'
import { districtLook, wardIn, type Edits } from '../../core/edits.ts'
import { add, bounds, closer, centroid, inWater, dist, lerp, lineDistance, outward, pointInRing, rowsOf, scale, signedArea, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { ruinsOf } from '../../core/ruins.ts'
import type { StyleOptions } from '../../core/options.ts'
import { hash, Rng } from '../../core/random.ts'
import { PER_METRE, type MaskBox, type StreetMask } from '../../core/streets.ts'
import { circlesOf, learnModels, outlineOf, ownKind, thing, type PlacedThing, type Thing, type UsualKind } from '../../core/things.ts'
import { isLandmark, type Kind } from '../../core/trades.ts'
import type { Ward } from '../../core/wards.ts'
import { doorOf, entrance, liftOf } from '../buildings/house.ts'
import { roomBefore } from '../buildings/stoop.ts'
import { tidy } from '../buildings/plan.ts'
import { Frame } from '../environment/frame.ts'
import { campIn, tourneyIn, type Item } from '../../core/grounds.ts'
import { plantedFields } from '../../core/orchards.ts'
import { LOW } from '../result.ts'
import { AISLE, greenKind } from '../environment/graveyard.ts'
import { obstaclesOf, type Obstacles } from '../environment/obstacles.ts'
import { topOf } from '../environment/quays.ts'
import { onFloors } from '../environment/floors.ts'
import { keepFloors, towerFloors } from '../environment/walls.ts'
import { DECK, footOf, isLanding, pierHalf, pierLine, SHELTER } from '../environment/props.ts'
import type { TreeBatch } from '../result.ts'
import { localKind } from './local.ts'
import { AT_BUILDING, AT_HOME, COUNTER, GATED, RURAL, type Zone } from './rules.ts'

/** A possible thing: it stands there when the chosen amount exceeds `need`. So a slider adds and removes things but never moves them. */
interface Candidate extends Thing { kind: UsualKind; need: number }
interface Spot { at: Pt; turn: number }
type Circle = { at: Pt; r: number }

/** Copies prepared for one usual thing: enough for the highest settings. */
const SPARE = 2.5
/** So many groups of graves are enough for any graveyard. */
const GRAVES = 260
const TRIES = 7
/** Least distance between two lamps. */
const LIGHT = 9
/** Least distance between two crossings with a signpost. */
const CROSSINGS = 62
/** Number of the first list of things that came with the map; free things of the user are under 0. */
const DRAWN = 1000
const angle = (d: Pt) => Math.atan2(d[1], d[0])

/** Tells streets from closed yards. Nothing outside the mask is a street. */
export class Ways {
  private readonly m: StreetMask
  readonly box: MaskBox
  constructor(m: StreetMask, box: MaskBox) { this.m = m; this.box = box }
  private cell([x, y]: Pt): number {
    const { nx, ny } = this.m, i = Math.floor(((x - this.box.x0) / this.box.w) * nx), j = Math.floor(((y - this.box.y0) / this.box.h) * ny)
    return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i
  }
  /** Metres inside the edge of a street or a square, negative elsewhere. */
  street(p: Pt): number { const k = this.cell(p); return k < 0 ? -8 : (Math.max(this.m.zones[k * 4 + 1]!, this.m.zones[k * 4 + 2]!) - 128) / PER_METRE }
  /** Metres to the nearest building, up to 8; 0 inside. */
  toHouse(p: Pt): number { const k = this.cell(p); return k < 0 ? 8 : this.m.around[k * 4]! / 32 }
  /** Metres to the middle of the nearest main road, up to 16. */
  toRoad(p: Pt): number { const k = this.cell(p); return k < 0 ? 16 : (255 - this.m.zones[k * 4]!) / PER_METRE }
  town(p: Pt): boolean { const k = this.cell(p); return k >= 0 && this.m.around[k * 4 + 1]! > 127 }
}

/** Gathers the candidates of one place; they never overlap each other. */
class Corner {
  readonly items: Candidate[] = []
  private readonly taken: Circle[] = []
  private readonly free: (c: Circle) => boolean
  private readonly seed: readonly number[]
  private count = 0
  constructor(free: (c: Circle) => boolean, ...seed: number[]) { this.free = free; this.seed = seed }
  /** Puts in what already stands there. */
  keep(items: readonly Candidate[]): this { this.items.push(...items); this.taken.push(...items.flatMap(circlesOf)); return this }

  add(kinds: UsualKind | readonly UsualKind[], mean: number, spot: (r: Rng, kind: UsualKind, copy: number) => Spot | null, free = this.free, tries = TRIES): void {
    const rule = this.count++
    for (let copy = 0; copy < Math.ceil(mean * SPARE); copy++) {
      const r = new Rng(...this.seed, rule, copy), need = (copy + r.next()) / mean, kind = typeof kinds === 'string' ? kinds : r.pick(kinds), v = r.int(0, 999)
      for (let t = 0; t < tries; t++) {
        const s = spot(r, kind, copy)
        if (!s) continue
        const one: Candidate = { kind, x: round(s.at[0]), y: round(s.at[1]), turn: round(s.turn), v, need }, circles = circlesOf(one)
        if (circles.some(c => this.taken.some(k => closer(c.at, k.at, c.r + k.r)) || !free(c))) continue
        this.items.push(one)
        this.taken.push(...circles)
        break
      }
    }
  }
}
const nearestOf = (pts: readonly Pt[], p: Pt): { i: number } => { let i = 0; pts.forEach((q, n) => { if (dist(q, p) < dist(pts[i]!, p)) i = n }); return { i } }
const round = (v: number) => Math.round(v * 1000) / 1000

/** Too high for the arch of a bridge. */
const TALL: ReadonlySet<UsualKind> = new Set(['ship', 'cog', 'carrack', 'galley'])
/** Tells where a ship with a mast can get to from the open sea, or without a sea from the mouth of the river at the edge of the map. */
function fairway(city: City, ground: Ground): (p: Pt) => boolean {
  const { x0, y0, cell, nx, ny } = ground.grid, h = ground.heights, spans = city.bridges.filter(b => b.kind !== 'draw')
  if (!spans.length) return () => true
  const shut = new Uint8Array(nx * ny), seen = new Uint8Array(nx * ny), queue: number[] = [], at = (k: number): Pt => [x0 + (k % nx) * cell, y0 + Math.floor(k / nx) * cell], wet = (k: number) => h[k]! < WATER_LEVEL - 0.6
  for (const { path, width } of spans) {
    const b = bounds([path]), r = width / 2 + cell
    for (let j = Math.max(0, Math.floor((b.minY - r - y0) / cell)); j <= Math.min(ny - 1, Math.ceil((b.maxY + r - y0) / cell)); j++) for (let i = Math.max(0, Math.floor((b.minX - r - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((b.maxX + r - x0) / cell)); i++) if (lineDistance(at(j * nx + i), path) < r) shut[j * nx + i] = 1
  }
  const visit = (k: number) => { if (!seen[k] && !shut[k] && wet(k)) { seen[k] = 1; queue.push(k) } }
  const mouths = city.rivers.filter(r => !r.canal && r.pts.length > 1)
  for (let k = 0; k < h.length; k++) {
    const i = k % nx, j = Math.floor(k / nx)
    if (i && j && i < nx - 1 && j < ny - 1) continue
    if (city.water.length) { if (inWater(at(k), city.water)) visit(k); continue }
    const own = mouths.map(r => ({ r, d: lineDistance(at(k), r.pts) })).sort((a, b) => a.d - b.d)[0]?.r
    if (own && dist(at(k), own.pts.at(-1)!) < dist(at(k), own.pts[0]!)) visit(k)
  }
  for (let n = 0; n < queue.length; n++) { const k = queue[n]!, i = k % nx; if (i) visit(k - 1); if (i < nx - 1) visit(k + 1); if (k >= nx) visit(k - nx); if (k + nx < h.length) visit(k + nx) }
  // The sea may lie wholly inside the map.
  if (!queue.length) return () => true
  return ([x, y]) => { const k = Math.max(0, Math.min(ny - 1, Math.round((y - y0) / cell))) * nx + Math.max(0, Math.min(nx - 1, Math.round((x - x0) / cell))); return [k, k - 1, k + 1, k - nx, k + nx].some(q => seen[q] === 1) }
}

/** Market stalls: metres from one to the next in a row, between the backs of two rows with their goods in between, and for the buyers between two fronts. */
const STALL = { wide: 4.35, back: 5, lane: 8.2, bay: 4, cross: 3.6 }
/** Rows of stalls in pairs, back to back, along the longest side of the square, with lanes for the buyers. The middle fills first, block by block. */
function marketRows(ring: Ring): (Spot & { block: string })[] {
  const { c: middle, d: side, at: put } = rowsOf(ring), far = Math.max(...ring.map(p => dist(p, middle))), block = STALL.bay * STALL.wide + STALL.cross, pair = STALL.back + STALL.lane, out: (Spot & { order: number; block: string })[] = []
  for (let n = -Math.ceil(far / pair); n <= far / pair; n++) for (let m = -Math.ceil(far / block); m <= far / block; m++) for (const s of [-1, 1]) for (let i = 0; i < STALL.bay; i++) {
    const at = put(m * block + (i - (STALL.bay - 1) / 2) * STALL.wide, n * pair + (s * STALL.back) / 2)
    if (pointInRing(at, ring)) out.push({ at, turn: angle(side) + (s * Math.PI) / 2, order: Math.hypot(m * block, n * pair) * 100 + (n > 0 ? 40 : 0) + (m > 0 ? 20 : 0) + (s > 0 ? 8 : 0) + i, block: `${n} ${m}` })
  }
  return out.sort((a, b) => a.order - b.order)
}
/** Stalls along the sides of the square that look into its open middle. */
function marketRing(ring: Ring, middle: Pt): (Spot & { block: string })[] {
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!, d = unit(sub(b, a)), l = dist(a, b), n = Math.floor((l - 10) / STALL.wide), to = sub(middle, a), s = d[0] * to[1] - d[1] * to[0] > 0 ? 1 : -1, way: Pt = [-d[1] * s, d[0] * s]
    return Array.from({ length: Math.max(0, n) }, (_, k) => ({ block: '', at: add(add(a, scale(d, l / 2 + (k - (n - 1) / 2) * STALL.wide)), scale(way, 6)), turn: angle(way) }))
  })
}

interface Deck { f: Frame; length: number; half: number; z0: number }

/** Things of a city for one seed, relief and road width. Every place is worked out once. */
export class ThingLayer {
  private readonly city: City
  private readonly ground: Ground
  /** The ground with what the castle has over it. */
  private readonly over: Ground
  private readonly ways: Ways
  private readonly seed: number
  private readonly wider: number
  private readonly undercroft: number
  private readonly obstacles: Obstacles
  private readonly decks: Deck[]
  private readonly houses = new Map<number, { kind: Kind; ward: Ward; items: Candidate[]; door: Circle | null }>()
  private readonly open: [place: string, items: Candidate[]][]

  constructor(city: City, ground: Ground, ways: Ways, options: StyleOptions) {
    this.city = city
    this.ground = ground
    this.over = onFloors(ground, city.given?.things?.length ? [...keepFloors(city, ground, options), ...towerFloors(city, ground, options)] : [])
    this.ways = ways
    this.seed = options.seed
    this.undercroft = options.buildings.undercroft
    this.wider = Math.max(0, (city.roadWidth * (options.roads.width - 1)) / 2)
    this.obstacles = obstaclesOf(city)
    this.decks = city.piers.map(p => { const [land, sea] = pierLine(p, ground); return { f: new Frame(land, sub(sea, land)), length: dist(land, sea), half: pierHalf(p), z0: footOf(p, land, ground) } })
    const reached = fairway(city, ground), planted = plantedFields(city, options.environment.orchards, options.seed)
    /** Ships with masts lie only where they could sail to; beyond a low bridge and far from the sea there are barges. */
    const real = (c: Candidate): Candidate => (!TALL.has(c.kind) || reached([c.x, c.y]) ? (!city.water.length && (c.kind === 'carrack' || c.kind === 'galley') ? { ...c, kind: 'cog' } : c) : { ...c, kind: c.kind === 'ship' ? 'boat' : 'barge' })
    this.open = ([
      ...this.decks.map((d, i): [string, Candidate[]] => [`p${i}`, ground.contains(...d.f.pt(d.length, 0)) ? this.pier(d, i) : []]),
      ...city.squares.map((s, i): [string, Candidate[]] => [`s${i}`, this.square(s, i)]),
      ...city.circuits.filter(c => c.role === 'city').flatMap(c => c.gates).map((g, i): [string, Candidate[]] => [`g${g.no ?? i}`, this.gate(g.pos, g.dir, g.roadWidth, i)]),
      ...this.bridges(),
      ...this.crossings(),
      ...this.promenades(),
      ...this.shores(),
      ...city.roads.flatMap((_, i) => this.road(i)),
      ...city.greens.map((g, i): [string, Candidate[]] => [`k${i}`, this.park(g, i)]),
      ...city.fields.map((f, i): [string, Candidate[]] => [`f${i}`, this.field(f, i, planted.has(i))]),
    ] as [string, Candidate[]][]).map(([place, items]) => [place, items.map(real)])
  }

  /** Everything that stands in the city now. Places changed by the user come first and are taken as they are. */
  lay(kinds: readonly Kind[], options: StyleOptions, edits: Edits, trees: readonly Circle[]): PlacedThing[] {
    learnModels(edits.models)
    const { amount, kinds: of } = options.things, { goods } = options.environment, { kind: tale, degree: city } = options.fantasy, out: PlacedThing[] = [], room = new Room(), light = new Room()
    const put = (place: string, t: Thing) => { out.push({ kind: t.kind, x: t.x, y: t.y, turn: t.turn, v: t.v, ...(t.up === undefined ? {} : { up: t.up }), place, z: this.level(t) }) }
    const razed = new Set(this.city.houses.filter(h => h.gone).map(h => `h${h.id}`))
    for (const [place, list] of Object.entries(edits.places)) if (!razed.has(place)) for (const t of list) { put(place, t); for (const c of circlesOf(t)) room.take(c, place) }
    // What the author of a drawn map put there. The sliders thin it out, and a place changed by the user is taken from the changes.
    const { things = [] } = this.city.given ?? {}
    things.forEach((list, i) => {
      const place = `x${DRAWN + i}`
      if (!(place in edits.places)) list.forEach((t, k) => { if (new Rng(this.seed, 220, i, k).next() < amount * (of[t.kind as UsualKind] ?? 1)) { put(place, t); for (const c of circlesOf(t)) room.take(c, place) } })
    })
    for (const t of trees) room.take(t, 'tree')
    const wards = new Map<number, Ward>(), wardOf = (d: number): Ward => { let w = wards.get(d); if (!w) wards.set(d, (w = options.buildings.wards ? wardIn(this.city, d, edits) : 'plain')); return w }
    const thingsIn = (d: number): number => districtLook(options, wardOf(d), edits.districts[d]).things
    const ruins = ruinsOf(this.city, options, edits)
    const houses = this.city.houses.filter(h => !h.gone).map(h => ({ h, ...(ruins.has(h.id) ? { items: [], door: null } : this.house(h, kinds[h.id] ?? h.role, wardOf(h.district))) }))
    for (const { door } of houses) if (door) room.take(door, 'door')
    const fill = (place: string, items: readonly Candidate[], factor: number, degree = city) => {
      if (place in edits.places) return
      for (const c of items) {
        const kind = localKind(c.kind, c.x, c.y, this.seed, goods, tale, degree, options.trades.fronts), swap = edits.swaps?.[kind] ?? edits.swaps?.[c.kind === 'stall' ? 'stall' : kind]
        // What is set for market stalls holds for each sort of them.
        if (c.need >= factor * (of[kind] ?? 1) * (c.kind === 'stall' && kind !== 'stall' ? of.stall ?? 1 : 1)) continue
        const t: Thing = { ...c, kind }
        if (swap) {
          // A deeper one stands further from the wall, by the same line.
          const own = ownKind(swap), more = Math.max(0, thing(own).half[0] - thing(kind).half[0])
          Object.assign(t, { kind: own, x: round(c.x + Math.cos(c.turn) * more), y: round(c.y + Math.sin(c.turn) * more) })
        }
        const circles = circlesOf(t)
        if (circles.some(c => room.taken(c, place))) continue
        // One lamp is enough for a stretch of street.
        if (c.kind === 'lamp') { const glow = { at: [t.x, t.y] as Pt, r: LIGHT / 2 }; if (light.taken(glow, '')) continue; light.take(glow, place) }
        for (const c of circles) room.take(c, place)
        put(place, t)
      }
    }
    // Squares, jetties, shores and fields of a drawn map have only what was drawn there.
    const open = things.length ? this.open.filter(([p]) => !'psbcfk'.includes(p[0]!)) : this.open, [near, rest] = [open.filter(([p]) => 'psgwet'.includes(p[0]!)), open.filter(([p]) => !'psgwet'.includes(p[0]!))]
    for (const [place, items] of near) fill(place, items, amount)
    for (const { h, items } of houses) fill(`h${h.id}`, items, amount * thingsIn(h.district), edits.houses[h.id]?.fantasy ?? edits.districts[h.district]?.fantasy ?? city)
    for (const [place, items] of rest) fill(place, items, amount)
    return out
  }

  /** Height a thing stands on: water, the deck of a pier or the lowest ground under it. */
  private level(t: Thing): number {
    const floor = this.over.height(t.x, t.y)
    if (t.up !== undefined) return round(floor + t.up)
    if (floor > this.ground.height(t.x, t.y)) return round(floor)
    const { water, model } = thing(t.kind)
    if (water) return WATER_LEVEL
    for (const d of this.decks) {
      const a = t.x - d.f.at[0], b = t.y - d.f.at[1], x = a * d.f.dir[0] + b * d.f.dir[1], y = b * d.f.dir[0] - a * d.f.dir[1]
      if (x > 0.2 && x < d.length && Math.abs(y) < d.half) return round(d.z0 + (DECK - d.z0) * Math.min(1, x / 4))
    }
    // A building stands at the level of its front; its foot goes deep enough for the rest.
    if (model?.sort === 'building') { const all = outlineOf(t).map(p => this.ground.height(...p)), front = (all[1]! + all[2]!) / 2; return round(Math.max(Math.min(...all), Math.max(...all) - 2.4, front) + 0.05) }
    return round(Math.min(...circlesOf(t).flatMap(({ at: [x, y], r }) => (r < 0.5 ? [[0, 0]] : [[r, 0], [-r, 0], [0, r], [0, -r]]).map(([a, b]) => this.ground.height(x + a! * 0.8, y + b! * 0.8)))))
  }

  private readonly land = ({ at, r }: Circle): boolean => this.ground.contains(...at) && this.ground.slope(...at) < 0.6 && !this.obstacles.marsh.find(at) && this.obstacles.free(at, r, { wider: this.wider })

  private house(h: Building, kind: Kind, ward: Ward): { items: Candidate[]; door: Circle | null } {
    const known = this.houses.get(h.id)
    if (known?.kind === kind && known.ward === ward) return known
    const { ring, edges } = tidy(h.ring, h.edges), grand = isLandmark(kind), entry = grand ? null : doorOf(h, this.seed, kind), front = entry?.edge ?? -1, gap = grand ? 1.7 : 0.12
    const sides = edges.map((e, i) => {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!, n = outward(a, b), len = dist(a, b), out = Math.max(1, Math.min(2.5, e.clearance / 2)), street = this.ways.street(add(lerp(a, b, 0.5), scale(n, out))) > 0.2
      const yard = !street && i !== front && e.clearance > 2
      // A third of a street stays free for carts; a yard may be filled up to the middle.
      return { i, a, n, len, d: unit(sub(b, a)), yard, reach: grand ? (kind === 'castle' && e.clearance > 11 ? 24 : Math.min(11, e.clearance * 0.8)) : yard ? Math.min(6.5, e.clearance * 0.48) : street ? Math.min(2.7, e.clearance * 0.34) : Math.min(4, e.clearance * 0.4) }
    }).filter(s => s.len > 1.2 && s.reach > 0.7)
    const yards = sides.filter(s => s.yard), walls = sides.filter(s => s.i !== front), door = sides.find(s => s.i === front)
    // Without a yard its things go to a side wall, and as a last resort to the street.
    const zones: Record<Zone, typeof sides> = { front: door ? [door] : walls, yard: yards.length ? yards : walls.length ? walls : door ? [door] : [], wall: walls.length ? walls : door ? [door] : [] }
    const corner = new Corner(this.land, this.seed, h.id, 200), stoop = door && entry ? entrance(ring, entry, this.ground, roomBefore(this.city)([door.a[0] + door.d[0] * entry.x, door.a[1] + door.d[1] * entry.x], edges[front]!.clearance), h.poor ? 0 : liftOf(h, this.seed, this.undercroft, kind)).stoop : null
    /** Part of the wall behind the steps of the door. */
    const steps = stoop?.way === 'along' ? [Math.min(...stoop.steps.map(s => s.x0)), Math.max(...stoop.steps.map(s => s.x1))] as const : null
    const list = [...AT_BUILDING[kind], ...(h.district < 0 && ['house', 'mill', 'stable'].includes(kind) ? RURAL : []), ...(kind === 'house' ? AT_HOME[ward] ?? [] : [])]
    for (const { zone, kinds, mean } of list) corner.add(kinds, mean, (r, k) => {
      const from = zones[zone], s = from.length ? choose(from, r) : null, [deep, long] = thing(k).half
      if (!s || s.len < long * 2 + 0.2) return null
      const counter = s.i === front && COUNTER.has(kind) ? 0.65 : 0, near = gap + counter + deep, spare = s.reach - near - deep
      if (spare < 0) return null
      const x = r.range(long + 0.1, s.len - long - 0.1), off = near + spare * r.next() ** (kind === 'castle' ? 1 : 2)
      if (s.i === front && entry) {
        if (Math.abs(x - entry.x) < long + entry.width / 2 + 0.4) return null
        if (steps && x + long > steps[0] && x - long < steps[1]) return null
        if (GATED.has(kind) && entry.slot && Math.abs(x - (entry.slot[0] + entry.slot[1]) / 2) < long + 1.6) return null
      }
      return { at: [s.a[0] + s.d[0] * x + s.n[0] * off, s.a[1] + s.d[1] * x + s.n[1] * off], turn: angle(s.n) + r.range(-0.06, 0.06) }
    })
    const made = { kind, ward, items: corner.items, door: door && entry ? { at: [door.a[0] + door.d[0] * entry.x + door.n[0], door.a[1] + door.d[1] * entry.x + door.n[1]] as Pt, r: 0.75 } : null }
    this.houses.set(h.id, made)
    return made
  }

  private pier(d: Deck, id: number): Candidate[] {
    const { f, length: L, half } = d, corner = new Corner(this.land, this.seed, id, 201).keep(half < 1.6 || isLanding(half) ? [] : this.fleet(d, id)), sea = angle(f.dir)
    const deep = (p: Pt) => this.ground.contains(...p) && !this.city.given?.banks?.some(b => lineDistance(p, b.pts) < 2) && this.ground.height(...p) < WATER_LEVEL - 0.6 && !this.city.given?.moles?.some(m => lineDistance(p, m.pts) < m.width / 2 + 6)
    /** On the planks, with a way left along the pier. */
    const onDeck = ({ at, r }: Circle) => { const a = at[0] - f.at[0], b = at[1] - f.at[1], x = a * f.dir[0] + b * f.dir[1], y = b * f.dir[0] - a * f.dir[1]; return x > 4.2 && x + r < L && Math.abs(y) + r < half + 0.02 }
    if (isLanding(half)) return this.landing(d, id, corner, deep)
    if (half < 1.6) return this.jetty(d, corner, deep, onDeck)
    corner.add('crane', 0.7, r => ({ at: f.pt(-r.range(2.5, 7), (r.chance(0.5) ? 1 : -1) * r.range(4.4, 11)), turn: sea }), this.land, 24)
    const side = (r: Rng, kind: UsualKind) => { const s = r.chance(0.5) ? 1 : -1; return { at: f.pt(r.range(4.6, L - 0.6), s * (half - thing(kind).half[0] - 0.02)), turn: sea + (s > 0 ? -1 : 1) * (Math.PI / 2) } }
    corner.add('lamp', 0.75, () => ({ at: f.pt(L - 0.35, -half + 0.3), turn: sea }), onDeck, 1)
    corner.add('derrick', 0.35, r => ({ at: f.pt(r.range(L * 0.55, L - 1.4), half - 0.75), turn: sea + Math.PI / 2 }), onDeck)
    corner.add(['crate', 'crate', 'barrel', 'barrel', 'sacks', 'ropes', 'creels', 'baskets'], Math.min(9, L / 5), side, onDeck)
    corner.add(['boat', 'boat', 'ship'], Math.min(3, L / 14), (r, kind) => { const s = r.chance(0.5) ? 1 : -1, [w, l] = thing(kind).half; return { at: f.pt(r.range(l + 5, Math.max(l + 5.1, L + 2 - l)), s * (half + 0.45 + w)), turn: sea + Math.PI / 2 + (r.chance(0.5) ? Math.PI : 0) } }, c => deep(c.at))
    // Goods wait on the shore.
    const shore = (r: Rng): Spot => ({ at: f.pt(-r.range(1.5, 13), r.range(-13, 13)), turn: sea + r.range(-0.4, 0.4) + (r.chance(0.3) ? Math.PI / 2 : 0) })
    for (const [k, n] of [['crates', 3.4], ['bales', 2], ['barrels', 2.2], ['nets', 1], ['fishrack', 0.8], ['anchor', 0.5], ['ropes', 0.5], ['cart', 0.5], ['handcart', 0.6], ['sacks', 1], ['crate', 1.5], ['creels', 0.6], ['lamp', 0.5]] as const) corner.add(k, n, shore, this.land, 12)
    return corner.items
  }

  /** Water deep enough below all of a big hull, clear of piers, banks and chains. */
  private readonly afloat = ({ at: [x, y], r }: Circle): boolean => {
    const { ground, city } = this, g = city.given, p: Pt = [x, y], off = (l: readonly Pt[], room: number) => lineDistance(p, l) > r + room
    return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => ground.contains(x + a!, y + b!) && ground.height(x + a!, y + b!) < WATER_LEVEL - 1.1) && this.decks.every(d => off([d.f.at, d.f.pt(d.length, 0)], d.half - 0.1)) && city.bridges.every(b => off(b.path, b.width / 2 + 3)) && (g?.moles ?? []).every(m => off(m.pts, m.width / 2 + 4)) && (g?.chains ?? []).every(c => off(c.line, 5)) && (g?.forts ?? []).every(o => dist(o.at, p) > o.radius + 6 + r)
      && (g?.docks ?? []).every(o => { const a = x - o.at[0], b = y - o.at[1], u = a * o.out[0] + b * o.out[1], w = b * o.out[0] - a * o.out[1]; return u > 45 + r || Math.abs(w) > 23 + r })
      && (g?.mills ?? []).every(o => dist(o.at, p) > 13 + r)
  }

  /** Big ships of a harbour: at the pier, and at anchor in front of every second one. */
  private fleet({ f, length: L, half }: Deck, id: number): Candidate[] {
    const corner = new Corner(this.afloat, this.seed, id, 209), sea = angle(f.dir)
    corner.add(L > 34 ? ['cog', 'carrack', 'galley', 'cog'] : ['cog'], L > 34 ? 0.65 : 0.3, (r, kind) => { const s = r.chance(0.5) ? 1 : -1, [w, l] = thing(kind).half; return { at: f.pt(Math.max(L - l * r.range(0.4, 1), l * 0.4), s * (half + 0.5 + w)), turn: sea + Math.PI / 2 + (r.chance(0.5) ? Math.PI : 0) } }, this.afloat, 14)
    if (id % 2 === 0) corner.add(['carrack', 'cog', 'galley'], 0.7, r => ({ at: f.pt(L + r.range(26, 80), r.range(-45, 45)), turn: sea + r.range(-0.6, 0.6) }), this.afloat, 14)
    return corner.items
  }

  /** What stands on an embankment and lies beside it, piece by piece. */
  private promenades(): [string, Candidate[]][] {
    const out: [string, Candidate[]][] = [], PIECE = 36
    this.city.given?.banks?.forEach((b, n) => {
      const made = topOf(b.pts, b.width, this.ground)
      if (!made) return
      const { pts, inland, top } = made, run = [0]
      for (let i = 1; i < pts.length; i++) run.push(run[i - 1]! + dist(pts[i - 1]!, pts[i]!))
      const total = run.at(-1)!, count = Math.max(1, Math.round(total / PIECE)), long = total / count
      const spot = (s: number, off: number): { at: Pt; i: number } => { let i = 0; while (i + 2 < pts.length && run[i + 1]! < s) i++; const t = Math.max(0, Math.min(1, (s - run[i]!) / Math.max(0.01, run[i + 1]! - run[i]!))); return { at: add(lerp(pts[i]!, pts[i + 1]!, t), scale(inland[i]!, off)), i: t > 0.5 ? i + 1 : i } }
      const clear = ({ at, r }: Circle) => this.ground.contains(...at) && this.decks.every(d => lineDistance(at, [d.f.at, d.f.pt(d.length, 0)]) > r + d.half + 0.6) && this.city.bridges.every(o => lineDistance(at, o.path) > r + o.width / 2 + 2)
      for (let k = 0; k < count; k++) {
        const corner = new Corner(clear, this.seed, n, k, 210), from = k * long
        const beside = (kind: UsualKind, r: Rng): Spot => { const { at, i } = spot(from + r.range(0, long), -0.75 - thing(kind).half[0]); return { at, turn: angle(inland[i]!) } }
        corner.add(['cog', 'cog', 'galley', 'carrack'], 0.34, (r, kind) => beside(kind, r), this.afloat, 10)
        corner.add(['boat', 'ship', 'boat'], 0.9, (r, kind) => beside(kind, r), c => this.ground.contains(...c.at) && this.ground.height(...c.at) < WATER_LEVEL - 0.5 && clear(c))
        const put = (kinds: UsualKind | readonly UsualKind[], mean: number, off: (r: Rng, half: number) => number, face: 1 | -1) => corner.add(kinds, mean, (r, kind) => { const { at, i } = spot(from + r.range(0, long), off(r, thing(kind).half[0])); return { at, turn: angle(inland[i]!) + (face < 0 ? Math.PI : 0) } })
        put('lamp', 1.6, () => 1, -1)
        put('bench', 0.8, (_, h) => b.width - 0.5 - h, -1)
        put(['crate', 'barrel', 'ropes', 'crates', 'barrels', 'bales', 'sacks', 'creels', 'anchor'], 1.6, (r, h) => 1 + h + r.range(0, 1.2), 1)
        put('derrick', 0.22, (_, h) => 0.9 + h, -1)
        for (const c of corner.items) if (!thing(c.kind).water) { const { i } = nearestOf(pts, [c.x, c.y]); c.up = round(top[i]! - this.ground.height(c.x, c.y)) }
        if (corner.items.length) out.push([`e${n}-${k}`, corner.items])
      }
    })
    return out
  }

  /** A small jetty of fishermen: a boat or two, nets and creels, no cranes. */
  private jetty({ f, length: L, half }: Deck, corner: Corner, deep: (p: Pt) => boolean, onDeck: (c: Circle) => boolean): Candidate[] {
    const sea = angle(f.dir)
    corner.add('lamp', 0.3, () => ({ at: f.pt(L - 0.35, -half + 0.25), turn: sea }), onDeck, 1)
    corner.add(['creels', 'ropes', 'barrel', 'baskets', 'ropes'], L / 14, (r, kind) => { const s = r.chance(0.5) ? 1 : -1; return { at: f.pt(r.range(4.8, L - 0.8), s * (half - thing(kind).half[0] - 0.02)), turn: sea + (s > 0 ? -1 : 1) * (Math.PI / 2) } }, onDeck)
    corner.add(['boat', 'boat', 'boat', 'boat', 'ship'], Math.min(2, L / 11), (r, kind) => { const s = r.chance(0.5) ? 1 : -1, [w, l] = thing(kind).half; return { at: f.pt(r.range(l + 4, Math.max(l + 4.1, L + 1.5 - l)), s * (half + 0.4 + w)), turn: sea + Math.PI / 2 + (r.chance(0.5) ? Math.PI : 0) } }, c => deep(c.at))
    const shore = (r: Rng): Spot => ({ at: f.pt(-r.range(1, 6), r.range(-8, 8)), turn: sea + r.range(-0.3, 0.3) })
    for (const [k, n] of [['nets', 0.35], ['creels', 0.4], ['fishrack', 0.22], ['barrel', 0.35], ['ropes', 0.3], ['handcart', 0.12]] as const) corner.add(k, n, shore, this.land, 6)
    return corner.items
  }

  /** Where the ferry lands; every second landing has the barge. */
  private landing(d: Deck, id: number, corner: Corner, deep: (p: Pt) => boolean): Candidate[] {
    const { f, length: L, half } = d, sea = angle(f.dir), nth = this.decks.slice(0, id).filter(o => isLanding(o.half)).length
    const free = ({ at, r }: Circle) => { const a = at[0] - f.at[0], b = at[1] - f.at[1], x = a * f.dir[0] + b * f.dir[1], y = b * f.dir[0] - a * f.dir[1]; return x > 4.2 && x + r < L && Math.abs(y) + r < half + 0.02 && !(y - r < -half + SHELTER.wide + 0.6 && x + r > SHELTER.from - 0.8 && x - r < SHELTER.to + 0.8) }
    if (nth % 2 === 0) corner.add('ferry', 4, () => ({ at: f.pt(L + thing('ferry').half[1] + 0.35, 0), turn: sea + Math.PI / 2 }), c => deep(c.at), 1)
    for (const s of [1, -1]) corner.add('lamp', 1, () => ({ at: f.pt(L - 0.4, s * (half - 0.3)), turn: sea }), free, 1)
    corner.add(['crate', 'barrel', 'sacks', 'ropes', 'baskets'], 2.5, (r, kind) => ({ at: f.pt(r.range(5, L - 1.5), half - thing(kind).half[0] - 0.02), turn: sea - Math.PI / 2 }), free)
    const shore = (r: Rng): Spot => ({ at: f.pt(-r.range(2, 11), (r.chance(0.5) ? 1 : -1) * r.range(4.5, 10)), turn: sea + r.range(-0.3, 0.3) })
    for (const [k, n] of [['signpost', 0.8], ['cart', 0.7], ['bench', 0.7], ['crates', 0.7], ['hitch', 0.5], ['lamp', 0.8]] as const) corner.add(k, n, shore, this.land, 12)
    return corner.items
  }

  private square(ring: Ring, id: number): Candidate[] {
    const middle = centroid(ring), r0 = new Rng(this.seed, 202, id), room = Math.abs(signedArea(ring)) / 49
    const inside = ({ at, r }: Circle) => pointInRing(at, ring) && this.obstacles.free(at, r + 0.3, { squares: true })
    const fits = ({ at, turn }: Spot) => circlesOf({ kind: 'stall', x: at[0], y: at[1], turn, v: 0 }).every(inside), shaken = ({ at, turn }: Spot): Spot => ({ at: [at[0] + r0.range(-0.1, 0.1), at[1] + r0.range(-0.1, 0.1)], turn: turn + r0.range(-0.035, 0.035) })
    const open = room > 10 && room < 42 && r0.chance(0.35), spots = (open ? marketRing(ring, middle) : marketRows(ring)).filter(fits).filter((s, _, all) => open || all.filter(o => o.block === s.block).length > 3).map(shaken)
    const corner = new Corner(inside, this.seed, id, 202), stalls = Math.min(16 + room * 0.1, room * 0.62)
    corner.add('stall', Math.max(0.5, stalls), (_, __, copy) => spots[copy] ?? null, inside, 1)
    const placed = corner.items.slice(), usual = placed.filter(s => s.need < 1), any = (r: Rng): Spot => { const e = r.int(0, ring.length - 1), at = lerp(lerp(ring[e]!, ring[(e + 1) % ring.length]!, r.range(0.08, 0.92)), middle, r.range(0.06, 0.2)); return { at, turn: angle(sub(middle, at)) } }
    if (usual.length) {
      // Behind the stalls lies what is still to be sold.
      corner.add(['crate', 'crates', 'barrel', 'baskets', 'sacks'], usual.length * 0.6, r => { const s = r.pick(usual), d = r.range(2.15, 2.6), w = r.range(-1.5, 1.5), [x, y] = [Math.cos(s.turn), Math.sin(s.turn)]; return { at: [s.x - x * d - y * w, s.y - y * d + x * w], turn: s.turn } })
      corner.add('handcart', usual.length * 0.08, any)
    }
    const size = Math.min(3, room / 12)
    for (const [k, n] of [['board', 0.9], ['pillory', 0.6], ['lamp', 2 + size], ['bench', 1.5 + size], ['cart', 0.6 + size / 2], ['wagon', 0.4 + size / 4], ['produce', 0.6 + size / 2], ['tub', 1 + size], ['signpost', 0.9 + size / 3]] as const) corner.add(k, n, any)
    return corner.items
  }

  private gate(pos: Pt, dir: Pt, width: number, id: number): Candidate[] {
    const corner = new Corner(this.land, this.seed, id, 203), f = new Frame(pos, dir), half = width / 2 + this.wider
    /** Beside the road, facing it; `out` is the way from the gate, negative inside. */
    const beside = (from: number, to: number, away: number) => (r: Rng, k: UsualKind): Spot => { const s = r.chance(0.5) ? 1 : -1; return { at: f.pt(r.range(from, to), s * (half + 0.8 + thing(k).half[0] + r.range(0, away))), turn: angle(dir) - (s * Math.PI) / 2 + r.range(-0.15, 0.15) } }
    for (const [k, n] of [['signpost', 0.9], ['barricade', 1.2], ['wagon', 0.7], ['cart', 0.6], ['hitch', 0.5], ['trough', 0.5], ['shrine', 0.4]] as const) corner.add(k, n, beside(17.5, 36, 3))
    corner.add('tent', 1.4, beside(22, 46, 14)); corner.add('campfire', 0.8, beside(22, 46, 10)); corner.add(['haystack', 'crates', 'barrel'], 0.8, beside(22, 46, 10))
    for (const [k, n] of [['brazier', 0.8], ['weapons', 0.8], ['lamp', 1], ['barrel', 0.6], ['crates', 0.5], ['bench', 0.5], ['signpost', 1.1]] as const) corner.add(k, n, beside(-34, -17.5, 3), this.land, k === 'signpost' ? 24 : TRIES)
    return corner.items
  }

  /** A board with its name at both ends of a bridge, to the right of the one who comes. */
  private bridges(): [string, Candidate[]][] {
    return this.city.bridges.flatMap((b, i): [string, Candidate[]][] => {
      if (!b.name) return []
      const ends = [[b.path[0]!, b.path[1]!], [b.path.at(-1)!, b.path.at(-2)!]] as const, items: Candidate[] = []
      for (const [a, to] of ends) {
        const f = new Frame(a, sub(to, a)), spots = [-1.6, -3.4, -5.4, -8].flatMap(x => [0.75, 1.5, 2.6].flatMap(y => [-1, 1].map(s => f.pt(x, s * (b.width / 2 + y)))))
        const at = spots.find(p => this.ground.contains(...p) && this.obstacles.free(p, 0.35, { wider: this.wider }) && this.ways.toHouse(p) > 0.5 && this.ground.shore(...p) > 0.4)
        if (at) { const [dx, dy] = sub(f.pt(0, 0), at), side = dx * -f.dir[1] + dy * f.dir[0]; items.push({ kind: 'signpost', x: round(at[0]), y: round(at[1]), turn: round(Math.atan2(f.dir[0] * Math.sign(side), -f.dir[1] * Math.sign(side))), v: 0, need: 0.001 }) }
      }
      return items.length ? [[`t${i}`, items]] : []
    })
  }

  /** Places where at least three streets meet: a signpost and a lamp at the corners. */
  private crossings(): [string, Candidate[]][] {
    const { x0, y0, w, h } = this.ways.box, STEP = 5, found: { at: Pt; rank: number }[] = [], out: [string, Candidate[]][] = [], kept: Pt[] = []
    for (let y = y0 + STEP; y < y0 + h; y += STEP) for (let x = x0 + STEP; x < x0 + w; x += STEP) {
      const at: Pt = [x, y], wide = this.ways.street(at)
      if (wide < 1 || !this.ways.town(at)) continue
      // Streets cross a circle around a junction three times or more.
      let ways = 0, before = this.ways.street([x + 9, y]) > 0.3
      const first = before
      for (let i = 1; i < 28; i++) { const a = (i / 28) * Math.PI * 2, on = this.ways.street([x + Math.cos(a) * 9, y + Math.sin(a) * 9]) > 0.3; if (on && !before) ways++; before = on }
      if (first && !before) ways++
      if (ways >= 3) found.push({ at, rank: Math.min(ways, 4) * 2 + wide + hash(this.seed, x, y) })
    }
    found.sort((a, b) => b.rank - a.rank)
    for (const { at } of found) {
      if (kept.some(p => dist(p, at) < CROSSINGS)) continue
      const corner = new Corner(c => this.land(c) && this.ways.street(c.at) > 0.25, this.seed, Math.round(at[0]), Math.round(at[1]), 208)
      /** At the edge of the pavement, out of the way. */
      const edge = (r: Rng): Spot | null => { const a = r.range(0, 6.2832), d = r.range(2, 8), p: Pt = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d], s = this.ways.street(p); return s > 0.25 && s < 1.5 ? { at: p, turn: a + Math.PI } : null }
      corner.add('signpost', 1.2, edge, undefined, 40)
      if (!corner.items.length) continue
      corner.add('lamp', 1.2, edge, undefined, 30)
      kept.push(at)
      out.push([`w${kept.length}`, corner.items])
    }
    return out
  }

  /** Banks of rivers and the coast near houses, piece by piece. */
  private shores(): [string, Candidate[]][] {
    const out: [string, Candidate[]][] = [], PIECE = 40, piece = (key: string, id: number, q: Pt, land: Pt) => {
      if (this.obstacles.houseEdges.distance(add(q, scale(land, 6)), 38) === Infinity || !this.ground.contains(...q)) return
      const corner = new Corner(this.land, this.seed, id, 204, key.charCodeAt(0)), f = new Frame(q, land), water = angle(land) + Math.PI
      corner.add(['boat', 'boat', 'ship'], 0.45, (r, k) => ({ at: f.pt(-thing(k).half[0] - r.range(1.6, 3.4), r.range(-14, 14)), turn: water }), c => this.ground.contains(...c.at) && this.ground.height(...c.at) < WATER_LEVEL - 0.45 && this.obstacles.offLines(c.at, c.r + 0.8))
      corner.add(['nets', 'fishrack', 'creels', 'ropes', 'handcart', 'logs', 'barrel', 'bench', 'laundry'], 0.75, r => ({ at: f.pt(r.range(3, 7.5), r.range(-16, 16)), turn: water + r.range(-0.2, 0.2) }))
      if (corner.items.length) out.push([key, corner.items])
    }
    const walk = (pts: readonly Pt[], each: (q: Pt, d: Pt) => void) => { let left = PIECE / 2; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i]!, b = pts[i + 1]!, l = dist(a, b); for (; left < l; left += PIECE) each(lerp(a, b, left / l), unit(sub(b, a))); left -= l } }
    this.city.rivers.forEach((v, i) => { let n = 0; walk(v.pts, (q, d) => { for (const s of [1, -1]) { const land: Pt = [-d[1] * s, d[0] * s]; piece(`b${i}-${n}`, i * 5000 + n, add(q, scale(land, v.width / 2)), land); n++ } }) })
    this.city.water.forEach((ring, i) => { let n = 0; walk([...ring, ring[0]!], (q, d) => { piece(`c${i}-${n}`, i * 5000 + n, q, [d[1], -d[0]]); n++ }) })
    return out
  }

  private road(id: number): [string, Candidate[]][] {
    const { pts, width } = this.city.roads[id]!, out: [string, Candidate[]][] = [], PIECE = 78, half = width / 2 + this.wider
    let from = 0, piece = 0, corner = new Corner(this.land, this.seed, id, 205, 0)
    const total = pts.slice(1).reduce((s, p, i) => s + dist(p, pts[i]!), 0)
    /** Point beside the road at a distance from its start. */
    const beside = (s: number, side: number, off: number): Spot | null => {
      for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i]!, b = pts[i + 1]!, l = dist(a, b); if (s > l) { s -= l; continue } const d = unit(sub(b, a)), n: Pt = [-d[1] * side, d[0] * side]; return { at: add(lerp(a, b, s / l), scale(n, half + off)), turn: angle(n) + Math.PI } }
      return null
    }
    for (; from < total; from += PIECE, piece++) {
      corner = new Corner(this.land, this.seed, id, 205, piece)
      const start = from, mid = beside(Math.min(total, start + PIECE / 2), 1, 0)
      if (mid && this.ways.town(mid.at)) corner.add('lamp', 3, (_, __, copy) => beside(start + ((copy * 26) % PIECE) + 6, (copy + piece) % 2 ? 1 : -1, 0.78), c => this.land(c) && this.obstacles.houseEdges.distance(c.at, 0.7) === Infinity, 1)
      else {
        const any = (off: number) => (r: Rng, k: UsualKind) => beside(start + r.range(0, PIECE), r.chance(0.5) ? 1 : -1, off + thing(k).half[0])
        corner.add('milestone', 0.35, any(1)); corner.add('shrine', 0.14, any(1.6)); corner.add('signpost', 0.08, any(1.2)); corner.add(['cart', 'logs', 'haystack', 'campfire'], 0.12, any(1.8))
      }
      if (corner.items.length) out.push([`r${id}-${piece}`, corner.items])
    }
    return out
  }

  /** Rows of graves on both sides of a cross of paths. */
  private graveyard(ring: Ring, id: number): Candidate[] {
    const { d, at, box: [u0, u1, v0, v1] } = rowsOf(ring), corner = new Corner(o => pointInRing(o.at, ring) && lineDistance(o.at, ring, true) > o.r + 0.6 && this.land(o), this.seed, id, 206), spots: Pt[] = []
    // A large one has wider rows, not thousands of stones.
    const wide = Math.max(1, Math.sqrt(((u1 - u0) * (v1 - v0)) / (GRAVES * 14)))
    for (let v = AISLE + 1.5; v < Math.max(v1, -v0); v += 4 * wide) for (let u = AISLE + 1.8; u < Math.max(u1, -u0); u += 3.5 * wide) for (const [a, b] of [[u, v], [-u, v], [u, -v], [-u, -v]] as const) { const p = at(a, b); if (pointInRing(p, ring)) spots.push(p) }
    const order = spots.map(p => ({ p, by: new Rng(this.seed, 208, Math.round(p[0] * 10), Math.round(p[1] * 10)).next() })).sort((a, b) => a.by - b.by).slice(0, Math.round(spots.length * 0.86)), turn = Math.atan2(d[1], d[0])
    if (order.length) corner.add('graves', order.length, (r, _, copy) => (order[copy] ? { at: order[copy].p, turn: turn + r.range(-0.05, 0.05) } : null), undefined, 1)
    const any = (r: Rng): Spot => ({ at: at(r.range(u0, u1) * 0.8, (r.chance(0.5) ? 1 : -1) * (AISLE + 0.4)), turn: Math.atan2(d[0], -d[1]) })
    corner.add('shrine', 1, () => ({ at: at(0, 0), turn }), undefined, 1); corner.add('bench', 1.5, any); corner.add('lamp', 1, any)
    return corner.items
  }

  private meadow(ring: Ring, id: number): Candidate[] {
    const c = centroid(ring), corner = new Corner(o => pointInRing(o.at, ring) && this.land(o), this.seed, id, 206), size = Math.min(6, ring.reduce((s, p) => s + dist(p, c), 0) / ring.length / 16)
    const any = (r: Rng): Spot => ({ at: lerp(c, r.pick(ring), r.range(0, 0.85)), turn: r.range(0, 6.28) })
    for (const [k, n] of greenKind(this.city, id) === 'wood' ? [['logs', 0.6], ['woodpile', 0.4]] as const : [['haystack', 1.2], ['sheaves', 0.5], ['hives', 0.3], ['cart', 0.2], ['trough', 0.2], ['logs', 0.15]] as const) corner.add(k, n * size, any)
    return corner.items
  }

  /** What the plan of a camp or a tournament ground names, each in its place. */
  private pitched(items: readonly Item[], id: number): Candidate[] {
    const r = new Rng(this.seed, id, 208)
    return items.map(({ kind, at, turn }): Candidate => ({ kind, x: round(at[0]), y: round(at[1]), turn: round(turn), v: r.int(0, 999), need: r.range(0.05, 0.75) })).filter(c => circlesOf(c).every(this.land))
  }

  private park(ring: Ring, id: number): Candidate[] {
    const kind = greenKind(this.city, id)
    if (kind === 'camp' || kind === 'tourney') return this.pitched((campIn(this.city, id) ?? tourneyIn(this.city, id))!.items, id)
    if (kind === 'barrows') return []
    if (kind !== 'park') return kind === 'orchard' ? this.field(ring, id + 100000, true) : kind === 'meadow' || kind === 'wood' ? this.meadow(ring, id) : this.graveyard(ring, id)
    const c = centroid(ring), corner = new Corner(o => pointInRing(o.at, ring) && this.land(o), this.seed, id, 206), size = Math.min(4, ring.reduce((s, p) => s + dist(p, c), 0) / ring.length / 14)
    const any = (r: Rng): Spot => { const k = r.int(0, ring.length - 1), at = lerp(c, lerp(ring[k]!, ring[(k + 1) % ring.length]!, r.next()), r.range(0.2, 0.9)); return { at, turn: angle(sub(c, at)) } }
    for (const [k, n] of [['bench', 2], ['tub', 1], ['lamp', 1], ['hives', 0.4], ['target', 0.3], ['board', 0.2]] as const) corner.add(k, n * size, any)
    return corner.items
  }

  private field(ring: Ring, id: number, planted = false): Candidate[] {
    const c = centroid(ring), corner = new Corner(o => pointInRing(o.at, ring) && this.land(o), this.seed, id, 207)
    const any = (r: Rng): Spot => ({ at: lerp(c, r.pick(ring), r.range(0, 0.75)), turn: r.range(0, 6.28) })
    if (planted) for (const [k, n] of [['hives', 0.4], ['baskets', 0.8], ['cart', 0.25], ['crates', 0.2], ['scarecrow', 0.1]] as const) corner.add(k, n, any)
    else for (const [k, n] of [['scarecrow', 0.14], ['sheaves', 0.5], ['haystack', 0.16], ['plough', 0.06], ['cart', 0.05]] as const) corner.add(k, n, any)
    return corner.items
  }
}

/** Random side, longer ones more often. */
function choose<T extends { len: number }>(sides: readonly T[], r: Rng): T {
  let left = r.next() * sides.reduce((s, e) => s + e.len, 0)
  return sides.find(e => (left -= e.len) < 0) ?? sides[0]!
}

/** Taken circles, sorted into map cells. */
class Room {
  private readonly cells = new Map<number, (Circle & { place: string })[]>()
  private readonly size = 9
  take(c: Circle, place: string): void { const k = this.key(Math.floor(c.at[0] / this.size), Math.floor(c.at[1] / this.size)), l = this.cells.get(k), one = { ...c, place }; if (l) l.push(one); else this.cells.set(k, [one]) }
  /** True when something of another place is in the way. */
  taken(c: Circle, place: string): boolean {
    const i = Math.floor(c.at[0] / this.size), j = Math.floor(c.at[1] / this.size)
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const o of this.cells.get(this.key(a, b)) ?? []) if (o.place !== place && closer(o.at, c.at, o.r + c.r)) return true
    return false
  }
  private key(i: number, j: number): number { return (i + 32768) * 65536 + j + 32768 }
}

/** Trunks and bushes, which things keep away from. */
export const trunksOf = (trees: readonly TreeBatch[]): Circle[] => trees.filter(t => t.kind !== 'flowers').flatMap(({ kind, data }) => Array.from({ length: data.length / 6 }, (_, i): Circle => ({ at: [data[i * 6]!, data[i * 6 + 1]!], r: LOW.has(kind) ? data[i * 6 + 3]! * 0.42 : kind === 'giant' ? data[i * 6 + 3]! * 0.12 : 0.35 })))
