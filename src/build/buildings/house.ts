import { armsFor, type Arms } from '../../core/arms.ts'
import { bodyOf, bodyRadius, type Crown, type Shape, type Turret } from '../../core/crowns.ts'
import type { Building } from '../../core/city.ts'
import type { Door } from '../../core/foundry.ts'
import { add, cross, dist, dot, lerp, lineDistance, outward, pointInRing, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Footing } from '../../core/ground.ts'
import { mix, rgb, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import type { HouseEdit, WallKind } from '../../core/edits.ts'
import type { Fronts, Gables, Openings, RoofCover, RoofType, StyleOptions, Temple, TemplePlan, CastlePlan } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import type { Ruin } from '../../core/ruins.ts'
import type { Kind } from '../../core/trades.ts'
import { STRAW, woodless } from '../../core/wards.ts'
import { block, facade, panel, plan, plate, point, strip, walls, type Brush, type Facade } from './brush.ts'
import { apexOf, clothFor, crestLine, drawCornerTurret, drawCrest, drawCupola, drawFinials, drawHoist, drawLattice, drawTerrace, openCorner } from './details.ts'
import { drawCrown, drawTurret, type CrownLook } from './crowns.ts'
import { drawSpell, spellOf, ziggurat, type Magic } from './enchant.ts'
import { hood, innermost } from './fittings.ts'
import { drawDoor, drawWindow, type WindowLook } from './openings.ts'
import { stoopOf, type Stoop } from './stoop.ts'
import { PROFILES, type Profile } from './profile.ts'
import { mainAxis, Plan, safeOffset, tidy } from './plan.ts'
import { bend, makeRoof, ridgeOf, roofHeight, wallProfiles, type Roof } from './roof.ts'
import { drawBalcony, drawBargeboards, drawBeasts, drawCarving, drawHorses, drawRidge, drawRoofStones, logEnds } from './timber.ts'
import { drawTrade } from './trade.ts'
import { courtIn, drawCourt, drawFamilyTower, drawFlight, drawVaults, outerFlight } from './customs.ts'
import { drawGables, drawParapet, drawRoof, profileAt, TUCK } from './roofMesh.ts'

const STOREY = 2.8
const OVERHANG = 0.35
/** Windows and doors need this much air in front of them. */
const AIR = 1.6
/** Above this rise the pitch is reduced progressively: MFCG plots are often 15 m deep. */
const EASY_RISE = 5
const TOP_RISE = 9

/** Independent random streams, so that one option never shifts another choice. */
const STREAM = { floors: 1, kind: 2, colour: 3, roof: 4, windows: 5, frame: 6, chimney: 7, door: 8, dormer: 9, brick: 12, lattice: 13, top: 14, turret: 15, wood: 16, carve: 17, balcony: 18, straw: 19, crown: 20, ridge: 21, court: 22, stairs: 23, lift: 24, walk: 25, tower: 26, bay: 27, crest: 28, band: 29 } as const
/** Straw and wooden shingles keep their own colour among tiled roofs. */
const STRAWS = STRAW.map(rgb), SHINGLES = ['#7d6a55', '#6e5f50', '#8a7359', '#74695c'].map(rgb)

export interface HouseStyle {
  /** Of the town; its public houses show them. */
  arms: Arms
  options: StyleOptions['buildings']
  seed: number
  medianArea: number
  walls: Rgb[]
  roofs: Rgb[]
  /** Share of houses under straw instead of the usual cover. */
  thatch: number
  bricks: Rgb[]
  timber: Rgb
  stone: Rgb
  magic: Magic
  fronts: Fronts
}

export function houseStyle(options: StyleOptions, medianArea: number, thatch = 0, arms: Arms = armsFor(options.seed)): HouseStyle {
  const b = options.buildings
  return {
    arms, options: b, seed: options.seed, medianArea, thatch, timber: rgb(b.timberColour), stone: rgb(b.stoneColour), fronts: options.trades.fronts,
    magic: options.fantasy, bricks: b.brickColours.map(rgb), walls: b.wallColours.map(rgb), roofs: b.roofColours.map(rgb),
  }
}

export interface Doorway { edge: number; x: number; width: number; slot: [number, number] | null }

/** Where the door is. A trade moves it aside and takes the rest of the wall. */
function doorway(ring: Ring, edges: readonly { clearance: number; open: number }[], r: Rng, trade: boolean): Doorway | null {
  const edge = doorEdge(ring, edges), place = r.range(0.35, 0.65)
  if (edge < 0) return null
  const len = dist(ring[edge]!, ring[(edge + 1) % ring.length]!), width = r.range(0.95, 1.25)
  if (!trade || len <= 3.6) return { edge, x: len * place, width, slot: null }
  const side = width / 2 + 0.55, left = place < 0.5, x = left ? side : len - side
  let slot: [number, number] = left ? [x + side + 0.05, len - 0.45] : [0.45, x - side - 0.05]
  // Very long walls keep ordinary windows at the far end.
  const most = 9
  if (slot[1] - slot[0] > most) slot = left ? [slot[0], slot[0] + most] : [slot[1] - most, slot[1]]
  return { edge, x, width, slot }
}
/** The same door for those who only need its place. */
export const doorOf = (h: Building, seed: number, use: Kind): Doorway | null => { const { ring, edges } = tidy(h.ring, h.edges); return doorway(ring, edges, new Rng(seed, h.id, STREAM.door), PROFILES[use]?.front === true) }

/** How far the living rooms of a house stand over a cellar floor, metres. */
export const liftOf = (h: Pick<Building, 'id'>, seed: number, share: number, use: Kind): number => { if (use !== 'house' || !share) return 0; const r = new Rng(seed, h.id, STREAM.lift); return r.next() < share ? r.range(1.2, 1.9) : 0 }

/** A floor is this much above the street where the land allows it, and never deeper in the hill than this. */
const SILL = 0.38, DUG = 2.6
/** The floor of a house and the way up to its door. On a slope the floor follows the door and the uphill wall goes into the ground. */
export function entrance(ring: Ring, entry: Doorway | null, ground: Footing, room: number, lift = 0): { floor: number; stoop: Stoop | null; /** Lowest ground under the steps. */ low: number; /** Height of the cellar floor under the rooms. */ lift: number } {
  const { max } = ground.range(ring)
  if (!entry) return { floor: max + 0.32, stoop: null, low: max, lift: 0 }
  const f = facade(ring, entry.edge), level = (x: number, off: number) => ground.height(...plan(f, x, off)), at = level(entry.x, 1)
  // The street comes first: the house is dug into the hill behind it, or its door would hang high over the pavement.
  const floor = Math.max(max - DUG, Math.min(max + 0.32, at + SILL)) + lift, stoop = stoopOf(f, entry, floor, level, room)
  // Without room for the steps the rooms stay down.
  if (lift && stoop.way === 'low') return entrance(ring, entry, ground, room)
  const under = stoop.way === 'along' ? [at, ...stoop.steps.flatMap(s => [level(s.x0, stoop.deep), level(s.x1, stoop.deep)])] : [at]
  return { floor, stoop, low: Math.min(floor, ...under), lift }
}

export type Custom = 'bays' | 'court' | 'vaults' | 'stairs' | 'tower' | 'cellar' | 'galleries'
/** What the interface shows about a finished building. */
export interface HouseFact { kind: Kind; /** Nothing but ruins. */ ruin?: Ruin; /** Form of a church or a castle. */ temple?: TemplePlan; style?: Temple; castle?: CastlePlan; floors: number; /** Height of the eaves above the water. */ eave?: number; walls: WallKind; roof: RoofType; cover: RoofCover; openings?: Openings; gables?: Gables; fantasy?: number; wallColour: string; roofColour: string; /** What stands on the roof. */ turret?: Crown | 'none'; turretSize?: number; turretPitch?: number; /** The whole building is a tower. */ tower?: true; /** What the custom of the land added. */ customs?: Custom[]; /** Ground under the stairs outside, which stays free. */ steps?: { at: Pt; r: number }[]; smoke?: V3; /** Of big buildings only. */ door?: Door; /** Height of the paved ward of a castle. */ deck?: number; /** An own model stands here; `tight` when the plot is too small for it. */ model?: { id: string; title: string; scale: number; tight: boolean } }

export const hex = (c: Rgb): string => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')

/** Trades that usually build of boards or under a pitched roof do as the others do where there is no wood or every roof is flat. */
function local(p: Profile, o: StyleOptions['buildings']): Profile {
  const { gable, hip, pyramid, flat } = o.roofs, level = flat > 0.8 * (gable + hip + pyramid + flat)
  return { ...p, ...(woodless(o) && (p.walls === 'planks' || p.walls === 'timber') ? { walls: 'plaster' as const } : {}), ...(level && p.roof ? { roof: 'flat' as const } : {}) }
}

export function floorsOf(h: Building, s: HouseStyle): number {
  const { minFloors, maxFloors, centreBias } = s.options, lo = Math.max(1, Math.round(minFloors)), hi = Math.max(lo, Math.round(maxFloors))
  const r = new Rng(s.seed, h.id, STREAM.floors), size = Math.log2(h.area / s.medianArea)
  let t = 0.45 + centreBias * (h.centrality - 0.5) * 1.5 + r.range(-0.26, 0.26) + Math.max(-0.2, Math.min(0.12, size * 0.14))
  if (h.district < 0) t -= 0.25
  return lo + Math.max(0, Math.min(hi - lo, Math.round(t * (hi - lo))))
}

export function vary(c: Rgb, r: Rng, amount: number): Rgb {
  const light = 1 + r.range(-0.16, 0.12) * amount, warm = r.range(-0.07, 0.07) * amount
  return [c[0] * light * (1 + warm), c[1] * light, c[2] * light * (1 - warm)].map(v => Math.max(0, Math.min(255, Math.round(v)))) as unknown as Rgb
}

function pickRoof(weights: Record<RoofType, number>, t: number): RoofType {
  const types: RoofType[] = ['gable', 'hip', 'pyramid', 'flat'], total = types.reduce((s, k) => s + Math.max(0, weights[k]), 0)
  let left = t * total
  for (const k of types) if (total > 0 && (left -= Math.max(0, weights[k])) < 0) return k
  return 'gable'
}

export function easeRise(run: number): number { return run <= EASY_RISE ? run : Math.min(TOP_RISE, EASY_RISE + (run - EASY_RISE) * 0.45) }

export function drawHouse(h: Building, ground: Footing, s: HouseStyle, brush: Brush, use: Kind = 'house', edit: HouseEdit = {}, roomAt: (at: Pt, clearance: number) => number = () => Infinity, own: readonly Turret[] = []): HouseFact {
  const lone = own.find(t => t.whole), scaled = lone ? edit.turretSize ?? 1 : 1
  // A tower grows with its walls, not only with its roof.
  if (lone && scaled !== 1) h = { ...h, area: h.area * scaled ** 2, ring: h.ring.map(([x, y]): Pt => [lone.at[0] + (x - lone.at[0]) * scaled, lone.at[1] + (y - lone.at[1]) * scaled]) }
  const o = s.options, dry = woodless(o), profile = local(PROFILES[use] ?? {}, o), rng = (k: number) => new Rng(s.seed, h.id, k), straw = !edit.cover && rng(STREAM.straw).next() < s.thatch, cover = edit.cover ?? (straw ? 'thatch' : o.roofCover)
  const { ring, edges } = tidy(h.ring, h.edges), n = ring.length
  const free = edges.map(e => e.clearance > 0.9), airy = edges.map(e => e.clearance > AIR)

  const kind = rng(STREAM.kind), stoneRoll = kind.next(), timberRoll = kind.next(), baseRoll = kind.next()
  const spell = spellOf(s.magic, edit.fantasy, s.seed, h.id), br = rng(STREAM.brick), brickRoll = br.next()
  const look0 = edit.walls ?? (spell?.stone ? 'stone' : profile.walls === 'stone' && brickRoll < o.brick ? 'brick' : profile.walls), boards = look0 === 'planks'
  const ashlar = look0 ? look0 === 'stone' : stoneRoll < o.stone, brick = look0 ? look0 === 'brick' : !ashlar && brickRoll < o.brick, stone = ashlar || brick
  // What a trade asks for in timber may be built of logs or boards as well.
  const woodRoll = rng(STREAM.wood).next(), wooden = !stone && !edit.walls && (!look0 || look0 === 'timber'), logs = look0 === 'logs' || (wooden && woodRoll < o.logs), boarded = wooden && !logs && woodRoll < o.logs + (1 - o.logs) * o.planks, planked = boards || boarded
  // The city slider still removes every beam, except from a house whose owner asked for them.
  const framed = !stone && !planked && !logs && (edit.walls ? edit.walls === 'timber' : spell?.plain ? false : profile.walls === 'timber' ? o.timber > 0 : profile.walls !== 'plaster' && timberRoll < o.timber)
  const tint = rng(STREAM.colour), v = o.colourVariation
  const ownPlaster = vary(tint.pick(s.walls), tint, v), ownRoof = vary(tint.pick(straw || (edit.cover === 'thatch' && o.roofCover !== 'thatch') ? STRAWS : edit.cover === 'shingle' && o.roofCover !== 'shingle' ? SHINGLES : s.roofs), tint, v), dyed = profile.tint ? mix(ownPlaster, profile.tint, 0.5) : ownPlaster
  const toned = edit.walls === 'logs' ? mix(dyed, [158, 116, 76], 0.7) : boards ? mix(dyed, [128, 98, 70], 0.72) : (logs || boarded) && Math.min(...dyed) > 135 ? mix(dyed, logs ? [150, 108, 70] : [132, 96, 66], 0.72) : dyed
  const plaster = edit.wallColour ? rgb(edit.wallColour) : spell ? spell.wall(toned) : toned, roofColour = edit.roofColour ? rgb(edit.roofColour) : spell ? spell.roof(ownRoof) : ownRoof
  const ownRubble = vary(mix(s.stone, ownPlaster, o.logs + o.planks > 0.6 ? 0 : 0.35), tint, v), fired = brick ? vary(br.pick(s.bricks), br, v) : ownRubble
  const bare = profile.tint ? mix(fired, profile.tint, brick ? 0.15 : 0.4) : fired, rubble = edit.wallColour ? plaster : spell ? spell.wall(bare) : bare
  const plinthColour = shade(vary(s.stone, tint, v), 0.86)
  const body: MaterialId = brick ? 'brick' : stone ? 'masonry' : logs ? 'logs' : planked ? 'planks' : 'plaster', wall = stone ? rubble : plaster

  const { min } = ground.range(ring), usual = floorsOf(h, s), floors = edit.floors ?? (profile.floors ? Math.max(profile.floors[0], Math.min(profile.floors[1], usual)) : usual), storey = STOREY * o.heightScale
  const dr = rng(STREAM.door), entry = doorway(ring, edges, dr, profile.front === true), doorAt = entry?.edge ?? -1
  const { floor: floor0, stoop, low, lift } = entrance(ring, entry, ground, entry ? roomAt(plan(facade(ring, doorAt), entry.x), edges[doorAt]!.clearance) : 0, liftOf(h, s.seed, o.undercroft, use))
  const foot = safeOffset(ring, i => (free[i] ? 0.09 : 0)) ?? ring
  walls(brush.base('masonry'), foot, min - 0.5, floor0 - lift, plinthColour)
  if (lift) walls(brush.base(body), foot, floor0 - lift, floor0, shade(wall, 0.9))
  ring.forEach((a, i) => {
    const k = (i + 1) % n, b = ring[k]!, c = foot[i]!, d = foot[k]!
    if (lift && airy[i]) { const f = facade(foot, i), many = Math.floor(f.len / 3.4); for (let j = 0; j < many; j++) { const x = ((j + 0.5) * f.len) / many; if (i !== doorAt || Math.abs(x - entry!.x) > 1.6) { panel(brush.detail('planks'), f, x - 0.38, x + 0.38, floor0 - 0.85, floor0 - 0.4, 0.03, shade(wall, 0.7)); panel(brush.detail('plaster'), f, x - 0.27, x + 0.27, floor0 - 0.76, floor0 - 0.49, 0.045, [40, 36, 34]) } } }
    if (free[i] && foot !== ring) plate(brush.base('masonry'), [c[0], c[1], floor0], [d[0], d[1], floor0], [b[0], b[1], floor0], [a[0], a[1], floor0], plinthColour)
  })

  // Every upper storey steps out over the street, at most twice.
  const rings: Ring[] = [ring]
  for (let k = 1; k < floors; k++) {
    const step = stone || k > 2 ? 0 : o.jetty, prev = rings[k - 1]!
    // On a slope an upper storey may lie as low as a head over the street: there it does not step out.
    const clear = (i: number) => { const a = prev[i]!, b = prev[(i + 1) % n]!, out = scale(outward(a, b), 1); return [0, 0.5, 1].every(t => { const p = add(lerp(a, b, t), out); return floor0 + k * storey - ground.height(p[0], p[1]) > HEADROOM }) }
    rings.push((step > 0.02 && safeOffset(prev, i => (edges[i]!.clearance > 2.4 && clear(i) ? step : 0))) || prev)
  }
  const eave = floor0 + floors * storey
  // A bare stone ground floor under plastered storeys.
  const stoneBase = !stone && !boards && floors > 1 && baseRoll < o.base
  for (let k = 0, from = 0; k < floors; k++) {
    const masonry = stoneBase && k === 0, last = k === floors - 1
    if (!last && rings[k + 1] === rings[k] && !masonry) continue
    const r = rings[k]!, z1 = floor0 + (k + 1) * storey
    walls(brush.base(masonry ? 'masonry' : body), r, floor0 + from * storey, z1, masonry ? rubble : wall, i => (last && free[i] ? TUCK : 0))
    if (!last && rings[k + 1] !== r) jetty(brush, r, rings[k + 1]!, z1, shade(s.timber, 1.25))
    from = k + 1
  }
  if (logs) for (let k = stoneBase ? 1 : 0; k < floors; k++) if (k === (stoneBase ? 1 : 0) || rings[k] !== rings[k - 1]) { let end = k; while (end + 1 < floors && rings[end + 1] === rings[k]) end++; logEnds(brush, rings[k]!, i => free[i]!, floor0 + k * storey, floor0 + (end + 1) * storey - (end === floors - 1 ? 0.3 : 0), wall) }

  const top = rings[floors - 1]!, rr = rng(STREAM.roof), rolled = pickRoof(o.roofs, rr.next()), stepped = !edit.roof && !profile.bareRoof && spell?.ziggurat === true, whole = edit.turret === 'none' ? undefined : own.find(t => t.whole), type = whole ? 'flat' : edit.roof ?? (stepped ? 'flat' : profile.roof ?? rolled)
  const pitch = Math.max(15, Math.min(65, o.roofPitch + rr.range(-4, 4))), slope = Math.tan((pitch * Math.PI) / 180), half = halfSpan(ring)
  const curve = Math.max(o.roofCurve, spell?.curve ?? 0), tall = 1 + 0.3 * (spell?.curve ?? 0), gables = edit.gables ?? (spell?.gables && o.gables === 'plain' ? spell.gables : o.gables), crest = gables === 'stepped' || gables === 'bell' || (gables === 'horsehead' && (edit.gables || rng(STREAM.crest).next() < 0.65)) ? gables : null, fireproof = crest === 'horsehead'
  let yard: Ring | null = null, vaulting = false
  // Most houses keep to the custom of their street.
  const line = doorAt >= 0 && o.ridges !== 'free' && rng(STREAM.ridge).next() < 0.88 ? facade(ring, doorAt) : null, along = line ? { along: o.ridges === 'gables' ? line.n : line.d } : {}
  const roof = bend(makeRoof(top, {
    type, ...along, slope: slope * tall * (easeRise(half * slope) / (half * slope)), maxRise: TOP_RISE * tall, shared: edges.map(e => e.clearance < 0.9),
    clip: rr.chance(0.22) && cover !== 'slate' && gables === 'plain' && !o.corners ? rr.range(0.25, 0.45) : 0,
  }), curve)
  const crested = !crest || roof.type !== 'gable' ? ring.map(() => false) : wallProfiles(roof).map((p, i) => apexOf(p)[1] > 1.4 && (fireproof || (free[i]! && apexOf(p)[1] > 1.6)) && (fireproof || !line || i === doorAt || edges[i]!.clearance > 7))
  let profiles: [number, number][][] = ring.map(() => [])
  const flat = roof.type === 'flat', thickness = cover === 'thatch' || cover === 'turf' ? 0.34 : 0.17, eaves = reachOf(top, edges, free, o.eaves)
  const cv = rng(STREAM.carve), carved0 = cv.next() < o.carving, lace: Rgb = cv.chance(0.6) ? [238, 234, 222] : cv.pick(LACE), beast = edit.gables === 'dragon' || edit.gables === 'horses' || cv.chance(0.6), stones = cv.next() < o.roofStones
  const corner = new Rng(s.seed, h.id, STREAM.turret), towered = corner.next() < Math.max(o.turrets, spell?.turrets ?? 0), spiked = corner.next() < Math.max(o.finials, spell?.finials ?? 0)
  const nook = towered && floors > 1 && use !== 'mill' && !whole ? openCorner(top, edges.map(e => e.clearance), 3) : null
  const cw = rng(STREAM.crown), large = h.area / s.medianArea, chosen = cw.next() < o.crowns * (large > 1.3 ? 2.2 : large > 0.8 ? 1 : 0) && use === 'house' && floors > 1 && !flat && !nook && !spell?.ziggurat
  const crowns = crownsOn(roof, top, own.filter(t => !t.whole), edit, chosen, cw, o.corners > 0.3), crownLook: CrownLook = { wall, body: body === 'logs' ? 'planks' : body, roof: roofColour, cover: cover === 'thatch' || cover === 'turf' ? 'shingle' : cover, pointed: (edit.openings ?? (o.openings === 'square' ? spell?.openings : undefined) ?? o.openings) === 'pointed', windows: o.windows, pitch: edit.turretPitch ?? o.crownPitch, ...(framed ? { timber: s.timber } : {}), ...(spell?.metal ? { metal: spell.metal } : {}) }
  // The tower of a family stands in the middle of its house.
  const tw = rng(STREAM.tower), keep = tw.next() < o.towers && use === 'house' && !own.length && !crowns.length && floors > 1 ? innermost(top) : null, shaft = keep && keep.r > 2.2 ? { at: keep.at, side: Math.min(6.4, keep.r * 1.3) } : null
  const tonedLook = (t: Shape): CrownLook => (!t.tone || edit.roofColour ? crownLook : { ...crownLook, roof: mix(roofColour, LEAD, t.tone === 'pale' ? 0.8 : 0.42) })
  if (whole) {
    const form = edit.turret && edit.turret !== 'none' ? edit.turret : whole.form
    drawCrown(brush, { ...whole, form, r: whole.r * (bodyRadius(whole) / bodyRadius({ form, r: whole.r })) * (edit.turretSize ?? 1) }, eave - TUCK, tonedLook(whole))
  } else if (flat) {
    const rim = drawParapet(brush, top, eave - TUCK, eave + 0.55, 0.3, body, wall, shade(s.stone, 1.02))
    const plain = !shaft && !stepped && !crowns.length && !profile.bareRoof && !own.length, yr = rng(STREAM.court), yardly = yr.next() < o.courts, vaulted = yr.next() < o.vaults, deck = mix(plaster, s.stone, 0.5)
    yard = plain && yardly ? courtIn(top) : null
    if (yard) drawCourt(brush, rim, yard, Math.max(floor0, ground.range(ring).max) + 0.06, eave, storey, body, wall, deck, look0Head(edit, o) === 'pointed', yr)
    else brush.base('paving').polygon(rim.map(([x, y]): V3 => [x, y, eave + 0.04]), deck)
    const tr = rng(STREAM.top), domed = tr.next() < o.domes, shaded = tr.next() < o.terraces, room = domed && !profile.bareRoof && !stepped ? innermost(top) : null
    if (yard || shaft) { /* Open to the sky, or taken by the tower. */ } else if (plain && vaulted) vaulting = drawVaults(brush, top, eave, wall)
    else if (stepped) ziggurat(brush, top, eave, wall, roofColour, body)
    else if (crowns.length) { /* The turret takes the place. */ } else if (room && room.r > 1.7) drawCupola(brush, room.at, Math.min(4.2, room.r * 0.72), eave, 0.8, spell?.vault ?? 'half', { wall, body, roof: roofColour })
    else if (shaded && !profile.bareRoof) drawTerrace(brush, top, eave, tr, tr.chance(o.openings === 'round' ? 0.3 : 0.8) ? clothFor(tr) : null)
    else if (h.area > 110 && !profile.bareRoof) roofHut(brush, top, eave, rng(STREAM.dormer), body, wall, cover, roofColour)
  } else {
    drawRoof(brush, roof, eave, {
      cover: cover, colour: roofColour, ridge: true, thickness, overhang: i => (free[i] && !crested[i] ? eaves : 0), corners: o.corners > 0 ? o.corners * Math.min(0.75, eaves * 0.6) : 0,
    })
    if (o.corners > 0.3) drawRidge(brush, roof, eave, shade(roofColour, 0.82))
    if (gables === 'dragon' && beast && roof.type === 'gable') drawBeasts(brush, roof, eave, eaves, 0.75 + Math.min(0.35, half * 0.05), shade(s.timber, 1.15))
    if (gables === 'horses' && beast && roof.type === 'gable') drawHorses(brush, roof, eave, eaves, 0.8 + Math.min(0.35, half * 0.05), shade(s.timber, 1.3))
    if (stones && slope < 0.75 && !profile.bareRoof && !crowns.length) drawRoofStones(brush, roof, eave)
    profiles = drawGables(brush, roof, eave, body, wall, i => free[i]! && !crested[i])
    crested.forEach((yes, i) => {
      if (!yes || !crest) return
      const f = facade(top, i), line = crestLine(profiles[i]!, f.len, crest), [x, z] = apexOf(profiles[i]!)
      // The wall below ends a little lower, as it does under eaves.
      if (free[i]) panel(brush.base(body), f, 0, f.len, eave - TUCK, eave, 0, wall)
      drawCrest(brush, f, line, eave, body, wall, fireproof ? shade(roofColour, 1.05) : shade(mix(wall, s.stone, 0.55), 1.05), fireproof ? 0.22 : 0)
      if (o.brick > 0 && z > 3 && airy[i] && edges[i]!.clearance > 2.5 && h.id % 2 === 0) drawHoist(brush, f, x, eave + z - 0.35)
    })
  }

  const wr = rng(STREAM.windows), fr = rng(STREAM.frame)
  const accents: Rgb[] = [[92, 60, 42], [70, 88, 78], [104, 52, 44], [76, 84, 104], [120, 96, 66]]
  const look: WindowLook = {
    head: edit.openings ?? (spell?.openings && o.openings === 'square' ? spell.openings : o.openings), frame: wr.chance(0.5) ? shade(mix(wall, [255, 250, 240], 0.5), 1) : [96, 72, 52],
    shutters: wr.chance(0.42) ? vary(wr.pick(accents), wr, 0.6) : null, width: wr.range(0.85, 1.05), height: Math.min(storey - 1.25, wr.range(1.1, 1.3) * Math.min(1.25, o.heightScale) * (profile.tall ?? 1)),
  }
  const bay = wr.range(2.9, 3.5), sill = 0.95 * o.heightScale
  // Deep eaves would cover the heads of the top windows.
  const headroom = storey - thickness - (eaves * roof.rise) / Math.max(1, half) - look.height - 0.2, topSill = flat ? sill : Math.max(0.5, Math.min(sill, headroom))
  const street = entry ? facade(ring, doorAt) : null
  const door = entry ? { x: entry.x, width: entry.width, wood: vary(dr.pick(accents), dr, 0.5) } : null
  // Nobody buys at a window high above the street.
  const slot = stoop?.way === 'low' ? null : entry?.slot ?? null
  if (door) drawDoor(brush, facade(ring, doorAt), door.x, floor0, stoop!, low, door.width, door.wood, look.frame, plinthColour, look.head, lift > 0)
  if (door && lift && stoop!.way !== 'low') {
    const f = facade(ring, doorAt), half = door.width / 2 + 0.45, deep = stoop!.way === 'along' ? stoop!.deep : 1, z = floor0 + 2.7
    hood(brush, f, door.x - half, door.x + half, z, deep + 0.25, cover === 'tile' || cover === 'slate' ? cover : 'shingle', shade(roofColour, 0.95), 0.35)
    for (const x of [door.x - half + 0.12, door.x + half - 0.12]) brush.detail('planks').beam(point(f, x, low - 0.2, deep - 0.06), point(f, x, z - 0.35 * deep, deep - 0.06), 0.13, 0.13, shade(s.timber, 1.4))
  }
  const more = profile.shaft || profile.bareRoof ? [] : furtherDoors(ring, edges, entry, slot, ground, floor0)
  for (const d of more) { const f = facade(ring, d.edge); drawDoor(brush, f, d.x, floor0, d.stoop, Math.min(floor0, ground.height(...plan(f, d.x, 1))), d.width, door!.wood, look.frame, plinthColour, look.head) }

  // A balcony takes the street side of the top floor. Shops keep the first floor free for their signs.
  const bl = rng(STREAM.balcony), balcony = bl.next() < o.balconies && doorAt >= 0 && floors > (use === 'house' ? 1 : 2) && !profile.shaft && edges[doorAt]!.clearance > 3.2
  if (balcony) {
    const f = facade(top, doorAt), deep = Math.min(1.15, eaves + 0.2), z = floor0 + (floors - 1) * storey + 0.1
    if (f.len > 3.4) drawBalcony(brush, f, 0.25, f.len - 0.25, z, Math.max(0.8, deep), shade(vary(s.timber, bl, 0.5), 1.35), bl.chance(0.6) ? bl.pick(BLOOMS) : null)
  }

  // A flight of steps along a free wall leads to the upper floor.
  const flight = rng(STREAM.stairs).next() < o.stairs && use === 'house' && floors > 1 ? outerFlight(ring, edges, doorAt, more.map(d => d.edge), floor0 + storey, ground) : null
  if (flight) drawFlight(brush, facade(ring, flight.edge), flight, floor0 + storey, wall, door?.wood ?? accents[0]!, look, plinthColour)
  // Closed bays of the upper floors look along the street from under the eaves.
  const by = rng(STREAM.bay), jutting = new Map<number, readonly [number, number, number]>(), first = o.jetty && !stone ? floors - 1 : 1
  if (by.next() < o.bays && use !== 'mill' && floors > 1 && !balcony && !profile.shaft) edges.forEach((e, i) => {
    const f = facade(top, i), wide = Math.min(f.len * by.range(0.4, 0.62), 5.2), deep = Math.min(0.85, e.clearance * 0.2, flat ? 0.85 : Math.max(0.3, eaves - 0.08))
    if (!airy[i] || e.clearance < 2 || f.len < 4 || wide < 2 || flight?.edge === i || (i !== doorAt && by.next() > 0.45)) return
    const x0 = (f.len - wide) * by.range(0.3, 0.7), x1 = x0 + wide, z0 = floor0 + first * storey - 0.05, z1 = flat ? eave - 0.1 : eave - deep * slope - 0.06, m = brush.base('plaster'), wood = brush.detail('planks'), dark = shade(s.timber, 1), rim: Facade = { ...f, a: plan(f, 0, deep) }
    jutting.set(i, [x0, x1, deep])
    block(m, f, x0, x1, z0, z1, deep, stone ? shade(plaster, 1.02) : wall, true)
    for (const x of [x0 + 0.08, x1 - 0.08]) panel(wood, rim, x - 0.08, x + 0.08, z0, z1, 0.03, dark)
    for (let k = first; k < floors; k++) panel(wood, rim, x0, x1, floor0 + k * storey - 0.05, floor0 + k * storey + 0.13, 0.035, dark)
    const legs = Math.max(2, Math.round(wide / 1.6))
    for (let j = 0; j < legs; j++) { const x = x0 + 0.15 + ((wide - 0.3) * j) / (legs - 1); wood.beam(point(f, x, z0 - deep * 1.1, 0.02), point(f, x, z0, deep - 0.08), 0.12, 0.12, dark) }
    if (o.windows) for (let k = first; k < floors; k++) {
      const n = Math.max(2, Math.round((wide - 0.3) / (look.width + 0.45))), w = (wide - 0.3) / n, low = k === floors - 1 ? topSill : sill, z = floor0 + k * storey + low
      if (z + look.height + 0.1 < z1) for (let j = 0; j < n; j++) drawWindow(brush, rim, x0 + 0.15 + (j + 0.5) * w, z, { ...look, shutters: null }, by.chance(0.2))
    }
  })
  let walked = false
  const walkway = rng(STREAM.walk).next() < o.galleries && floors > 1 && !profile.shaft
  if (walkway) edges.forEach((e, i) => {
    const f = facade(top, i)
    if (i === doorAt || !airy[i] || e.clearance < 2.2 || f.len < 5) return
    const deep = Math.min(1, e.clearance * 0.32), wood = shade(s.timber, 1.5)
    walked = true
    for (let k = 1; k < floors; k++) {
      const z = floor0 + k * storey + 0.05
      drawBalcony(brush, f, 0.15, f.len - 0.15, z, deep, wood, null)
      const n = Math.max(1, Math.round(f.len / 3))
      for (let j = 0; j <= n; j++) { const x = 0.25 + ((f.len - 0.5) * j) / n; brush.detail('planks').beam(point(f, x, z + 0.9, deep - 0.1), point(f, x, z + storey - 0.2, deep - 0.1), 0.12, 0.12, shade(wood, 0.8)) }
      brush.detail('planks').beam(point(f, 0.15, z + storey - 0.2, deep - 0.1), point(f, f.len - 0.15, z + storey - 0.2, deep - 0.1), 0.14, 0.14, shade(wood, 0.75))
    }
  })

  // A painted band along the foot of the walls, interrupted by doors and counters.
  const nr = rng(STREAM.band)
  if (nr.next() < o.bands && body === 'plaster' && !framed && !stoneBase) {
    const c = rgb(nr.pick(o.bandColours.length ? o.bandColours : ['#a8432f'])), high = nr.range(0.7, 1.05), paint = brush.detail('plaster'), second = flat && nr.chance(0.5)
    airy.forEach((yes, i) => {
      const f = facade(ring, i)
      if (!yes || f.len < 0.7) return
      const gaps = [...(i === doorAt && door ? [[door.x - door.width / 2 - 0.16, door.x + door.width / 2 + 0.16]] : []), ...more.filter(d => d.edge === i).map(d => [d.x - d.width / 2 - 0.16, d.x + d.width / 2 + 0.16]), ...(i === doorAt && slot ? [[slot[0], slot[1]]] : [])].sort((a, b) => a[0]! - b[0]!)
      let from = 0
      for (const [a, b] of [...gaps, [f.len, f.len]] as [number, number][]) { if (a - from > 0.1) panel(paint, f, from, Math.min(a, f.len), floor0, floor0 + high, 0.025, c); from = Math.max(from, b) }
      if (second) panel(paint, facade(top, i), 0, facade(top, i).len, eave - 0.25, eave + 0.12, 0.03, c)
    })
  }

  const lr = rng(STREAM.lattice), carved: Rgb = vary([112, 74, 46], lr, 0.8)
  const timber: Timbering = { colour: shade(vary(s.timber, fr, v), 1), style: o.framing === 'posts' ? POSTS : fr.int(0, 3), off: 0.04 }
  for (let i = 0; i < n; i++) {
    if (!airy[i]) continue
    for (let k = 0; k < floors; k++) {
      const f = facade(rings[k]!, i), low = k === floors - 1 ? topSill : sill, z = floor0 + k * storey, bays = Math.max(1, Math.round(f.len / bay)), w = f.len / bays
      if (f.len < 0.7) continue
      const frame = framed && !(stoneBase && k === 0), open: boolean[] = []
      for (let b = 0; b < bays; b++) {
        const x = (b + 0.5) * w, beside = (d: { x: number; width: number }) => Math.abs(x - d.x) < look.width * (look.shutters ? 1 : 0.5) + d.width / 2 + 0.35, blocked = k === 0 && ((i === doorAt && door && beside(door)) || more.some(d => d.edge === i && beside(d)))
        const front = i === doorAt && slot !== null
        const taken = front && (k === 0 ? x + look.width > slot![0] && x - look.width < slot![1] : profile.shaft === true && Math.abs(x - (slot![0] + slot![1]) / 2) < 1 + look.width)
        const has = wr.chance((k ? 0.86 : 0.7 * o.lowWindows) * (profile.windows ?? 1)) && w > 1.75 && !blocked && !taken && !(k >= first && jutting.has(i) && x > jutting.get(i)![0] - look.width / 2 && x < jutting.get(i)![1] + look.width / 2) && !(flight?.edge === i && k < 2 && x > flight.x0 - 0.5 && x < flight.x1 + 0.5), lit = wr.chance(0.22), closed = !look.shutters || w > look.width * 2 + 0.45
        open.push(has || taken)
        const [px, py] = plan(f, x, 0.3)
        const veiled = lr.next() < o.lattice && (k > 0 || floors === 1)
        if (has && o.windows && veiled && w > look.width + 0.7) drawLattice(brush, f, x, z + low, look.width, look.height, edges[i]!.clearance > 2.6 ? 0.55 : 0.14, carved)
        else if (has && o.windows && z + low > ground.height(px, py) + 0.15) { if (carved0) drawCarving(brush, f, x, z + low, look.width, look.height, lace); drawWindow(brush, f, x, z + low, closed && !carved0 ? look : { ...look, shutters: null }, lit) }
      }
      if (frame) drawFrame(brush, f, z, storey, low, open, timber, k ? [] : [...(i === doorAt && door ? [door] : []), ...more.filter(d => d.edge === i)])
    }
    const p = profiles[i]!, f = facade(top, i), apex = p.reduce((a, q) => (q[1] > a[1] ? q : a), [0, 0] as [number, number])
    if (apex[1] < 1.6) continue
    if (carved0 && free[i] && !crested[i]) drawBargeboards(brush, f, p, apex, eave, eaves, thickness, lace)
    if (framed) drawGableFrame(brush, f, p, apex, eave, timber)
    const lit = wr.chance(0.2)
    if (o.windows && apex[1] > 3) {
      const z = eave + 0.75, pair = apex[1] > 5 && f.len > 9
      for (const dx of pair ? [-1.3, 1.3] : [0]) if (profileAt(p, apex[0] + dx + 0.7 * Math.sign(dx || 1)) > 2.3) drawWindow(brush, f, apex[0] + dx, z, { ...look, shutters: null }, lit, 0.85)
      if (apex[1] > 5.6) drawWindow(brush, f, apex[0], z + 2.5, { ...look, shutters: null }, false, 0.6)
    }
  }

  const fact: HouseFact = {
    kind: use, floors, eave, walls: brick ? 'brick' : stone ? 'stone' : logs ? 'logs' : planked ? 'planks' : framed ? 'timber' : 'plaster', roof: roof.type, cover, wallColour: hex(wall), roofColour: hex(roofColour), openings: look.head!, gables: gables === 'horsehead' && !crested.includes(true) ? 'plain' : gables, fantasy: spell?.degree ?? 0,
    turret: whole || crowns.length ? (edit.turret && edit.turret !== 'none' ? edit.turret : (whole ?? crowns[0]!.t).form) : 'none', turretSize: edit.turretSize ?? 1, turretPitch: edit.turretPitch ?? o.crownPitch, ...(whole ? { tower: true as const } : {}),
  }
  if (use !== 'house') drawTrade(use, {
    arms: s.arms,
    front: street, bay, clearance: doorAt >= 0 ? edges[doorAt]!.clearance : 0, room: street && slot ? roomAt(plan(street, (slot[0] + slot[1]) / 2), edges[doorAt]!.clearance) : Infinity, upper: rings.map(r => (doorAt >= 0 ? facade(r, doorAt) : null)), slot, door, floor: floor0, storey, floors, eave,
    roof, top, body, wall, stone: vary(s.stone, new Rng(s.seed, h.id, 30), v), roofColour, cover, windows: o.windows, chimneys: o.chimneys, rooftops: o.rooftops, thickness, fronts: s.fronts, clay: dry ? shade(mix(plaster, s.stone, 0.4), 0.92) : mix([158, 92, 70], s.stone, o.brick > 0 ? 0 : o.roofCover === 'tile' ? 0.35 : 0.7), pointed: look.head === 'pointed', profile: doorAt >= 0 ? profiles[doorAt]! : [],
  }, brush, p => ground.height(p[0], p[1]), new Rng(s.seed, h.id, 31))
  const metal = spell?.metal
  if (nook) {
    const r = Math.min(1.7, corner.range(1.15, 1.6)), from = floor0 + Math.max(1, floors - 2) * storey + 0.4
    drawCornerTurret(brush, nook, r, from, eave + Math.max(1.2, Math.min(3.2, roof.rise * 0.45)), { wall, body, roof: roofColour, cover, curve, tip: (2.6 + (o.roofPitch / 65) * 1.4 + 1.6 * (spell?.curve ?? 0)) * o.crownPitch, head: look.head!, metal: metal ?? [58, 58, 62] })
  }
  if (shaft) drawFamilyTower(brush, shaft.at, shaft.side, mainAxis(top), eave - 1, eave + roof.rise + tw.range(8, 19), rubble, tw)
  for (const { t, sticks } of crowns) {
    const heights = [t.at, ...bodyOf(t)].map(p => roofHeight(roof, p)?.z ?? 0), high = Math.max(...heights), b = bodyRadius(t)
    drawTurret(brush, t, sticks > 0.02 ? eave - 1.2 : eave + Math.max(0, Math.min(...heights) - 0.4), eave + high + 1.3 + b * 0.5 + (t.form === 'star' ? t.r * 0.2 : 0), sticks, { ...tonedLook(t), ...(spell?.metal ? {} : { metal: [58, 58, 62] as const }) }, p => eave + (roofHeight(roof, p)?.z ?? -9))
  }
  if (spiked && !flat) drawFinials(brush, roof, eave, metal ? 2 : 1.5, metal)
  if (spell) drawSpell(brush, spell, {
    front: street, door, floor: floor0, storey, floors, eave, roof, top, wall, roofColour, cover, body, windows: o.windows,
    faces: ring.flatMap((_, i) => (airy[i] ? [{ low: facade(ring, i), high: facade(top, i), door: i === doorAt }] : [])), bare: use === 'house',
  })
  const customs = ([['court', yard], ['vaults', vaulting], ['stairs', flight], ['tower', shaft], ['cellar', lift], ['galleries', walked], ['bays', jutting.size]] as const).flatMap(([k, v]): Custom[] => (v ? [k] : []))
  if (customs.length) fact.customs = customs
  if (flight) { const f = facade(ring, flight.edge), from = flight.x0 - (flight.up ? 1.2 : 0), long = flight.x1 - flight.x0 + 1.2, many = Math.ceil(long / 0.9); fact.steps = Array.from({ length: many + 1 }, (_, i) => ({ at: plan(f, from + (long * i) / many, 0.6), r: 0.6 })) }
  const smoking = () => { if (brush.smoke[0]) fact.smoke = brush.smoke[0] }
  smoking()
  if (flat || profile.bareRoof) return fact
  const cr = rng(STREAM.chimney), clear = (p: Pt, r: number) => (!shaft || dist(shaft.at, p) > shaft.side * 0.72 + r) && crowns.every(c => dist(c.t.at, p) > bodyRadius(c.t) + r)
  if (o.chimneys) drawChimneys(brush, roof, eave, cr, chimneysOn(roof, h.area > s.medianArea * 1.3 ? 2 : 1), stone ? shade(rubble, 0.92) : mix(plinthColour, [150, 92, 72], o.roofCover === 'tile' ? 0.55 : 0.18), clear)
  smoking()
  if (o.rooftops && o.windows && roof.rise > 4 && slope > 0.7 && curve < 0.02) dormers(brush, roof, edges.map(e => e.clearance > 3), eave, rng(STREAM.dormer), { ...look, shutters: null }, body, wall, cover, roofColour, clear)
  return fact
}

const LACE: readonly Rgb[] = [[118, 158, 184], [126, 160, 122], [196, 122, 84]], BLOOMS: readonly Rgb[] = [[204, 58, 52], [226, 112, 138], [236, 186, 74]]

/** Overhang that the outline and the neighbours leave room for. One value for the whole roof, so that its corners meet. */
function reachOf(ring: Ring, edges: readonly { clearance: number }[], free: readonly boolean[], wish: number): number {
  if (wish <= OVERHANG) return wish
  let most = wish
  edges.forEach((e, i) => { if (free[i]) most = Math.min(most, e.clearance * 0.42) })
  // Sharp corners would stick out far into the street.
  ring.forEach((p, i) => { const n = ring.length, k = (i + n - 1) % n; if (free[i] && free[k]) { const t = cross(unit(sub(p, ring[k]!)), unit(sub(ring[(i + 1) % n]!, p))); if (t > 0 && dot(unit(sub(p, ring[k]!)), unit(sub(ring[(i + 1) % n]!, p))) < -0.2) most = Math.min(most, 0.6) } })
  for (let v = Math.max(OVERHANG, most); v > OVERHANG; v -= 0.2) if (safeOffset(ring, i => (free[i] ? v : 0))) return v
  return OVERHANG
}

const look0Head = (edit: HouseEdit, o: StyleOptions['buildings']): Openings => edit.openings ?? o.openings

/** Stair head on a flat roof: a small room with a lean-to roof and a door. */
function roofHut(brush: Brush, ring: Ring, z: number, r: Rng, body: MaterialId, wall: Rgb, cover: MaterialId, roofColour: Rgb): void {
  const p = new Plan(ring, mainAxis(ring)), w = r.range(2.8, 3.8), l = r.range(3.6, 5.2), mid = (p.v[0] + p.v[1]) / 2, dv = (p.v[1] - p.v[0]) * 0.25
  const slot = p.bestBand(w, false, 1.2, mid - dv, mid + dv)
  if (!slot || slot.u1 - slot.u0 < l) return
  const u0 = r.range(slot.u0, slot.u1 - l), box = p.rect({ ...slot, u0, u1: u0 + l }), roof = makeRoof(box, { type: r.chance(0.5) ? 'gable' : 'hip', slope: 0.4, maxRise: 1.5 })
  walls(brush.base(body), box, z, z + 2.5, wall, () => TUCK)
  drawRoof(brush, roof, z + 2.5, { cover, colour: roofColour, thickness: 0.15, overhang: () => 0.3, ridge: false })
  drawGables(brush, roof, z + 2.5, body, wall)
  panel(brush.detail('planks'), facade(box, r.chance(0.5) ? 0 : 2), l / 2 - 0.5, l / 2 + 0.5, z + 0.04, z + 2, 0.05, [104, 74, 52])
}

/** Mean half-depth of the outline, the run of a typical rafter. */
function halfSpan(ring: Ring): number {
  let area = 0, around = 0
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!; area += cross(a, b) / 2; around += dist(a, b) })
  const p = around / 2
  return Math.max(1, (p - Math.sqrt(Math.max(0, p * p - 4 * area))) / 4)
}

/** The door is where the map says, or else faces the widest street; longer walls win ties. */
export function doorEdge(ring: Ring, edges: readonly { clearance: number; open: number; street?: true }[]): number {
  const known = edges.findIndex(e => e.street)
  if (known >= 0) return known
  let best = -1, top = 0
  edges.forEach((e, i) => {
    const l = dist(ring[i]!, ring[(i + 1) % ring.length]!), score = e.clearance + Math.min(l, 12) * 0.05
    if (l > 1.9 && e.clearance > 1 && score > top) { top = score; best = i }
  })
  return best
}

/** Metres of wall for a door of its own. */
const HOUSEHOLD = 10.5
/** Long houses hold several families, so their long walls have more doors, wherever the ground lies right before them. */
export function furtherDoors(ring: Ring, edges: readonly { clearance: number }[], entry: Doorway | null, slot: readonly [number, number] | null, ground: Pick<Footing, 'height'>, floor: number): { edge: number; x: number; width: number; stoop: Stoop }[] {
  if (!entry) return []
  return edges.flatMap((e, edge) => {
    const f = facade(ring, edge), n = Math.floor(f.len / HOUSEHOLD)
    if (f.len < 1.6 * HOUSEHOLD || e.clearance < 1.9) return []
    return Array.from({ length: n }, (_, k) => ((k + 0.5) * f.len) / n).flatMap(x => {
      if (edge === entry.edge && (Math.abs(x - entry.x) < 0.6 * HOUSEHOLD || (slot && x > slot[0] - 1 && x < slot[1] + 1))) return []
      const width = 1, stoop = stoopOf(f, { x, width }, floor, (u, off) => ground.height(...plan(f, u, off)), e.clearance), rise = floor - ground.height(...plan(f, x, 1))
      return stoop.way === 'out' && rise > 0.02 && rise < 0.9 ? [{ edge, x, width, stoop }] : []
    })
  })
}

/** Free height under a storey that steps out, with its joists. */
const HEADROOM = 2.4

function jetty(brush: Brush, lower: Ring, upper: Ring, z: number, wood: Rgb): void {
  const m = brush.base('planks'), d = brush.detail('planks')
  lower.forEach((a, i) => {
    const k = (i + 1) % lower.length, b = lower[k]!, ua = upper[i]!, ub = upper[k]!, f = facade(lower, i), g = facade(upper, i)
    const deep = (g.a[0] - a[0]) * f.n[0] + (g.a[1] - a[1]) * f.n[1]
    if (deep < 0.02) return
    plate(m, [a[0], a[1], z], [b[0], b[1], z], [ub[0], ub[1], z], [ua[0], ua[1], z], shade(wood, 0.6))
    // Bressummer and joist ends.
    panel(d, g, 0, g.len, z - 0.02, z + 0.2, 0.06, wood)
    const joists = Math.floor(f.len / 2.1)
    for (let j = 0; j < joists; j++) { const x = ((j + 0.5) * f.len) / joists; panel(d, f, x - 0.1, x + 0.1, z - 0.22, z, deep - 0.02, shade(wood, 0.85)); plate(d, point(f, x - 0.1, z - 0.4, 0), point(f, x + 0.1, z - 0.4, 0), point(f, x + 0.1, z - 0.22, deep - 0.02), point(f, x - 0.1, z - 0.22, deep - 0.02), shade(wood, 0.6)) }
  })
}

/** Frame style without slanting braces. */
const POSTS = 9
interface Timbering { colour: Rgb; style: number; off: number }

function drawFrame(brush: Brush, f: Facade, z: number, h: number, sill: number, open: readonly boolean[], t: Timbering, doors: readonly { x: number; width: number }[]): void {
  const m = brush.detail('timber'), n = open.length, w = f.len / n, c = t.colour, half = 0.11, clear = (x: number) => doors.every(d => Math.abs(x - d.x) > d.width / 2 + 0.3)
  const beam = (x0: number, z0: number, x1: number, z1: number, width: number) => strip(m, f, x0, z0, x1, z1, width, t.off, c)
  // Kept clear of the wall top, where the eaves slope down through the beam's plane.
  beam(-t.off, z + h - 0.22, f.len + t.off, z + h - 0.22, 0.24)
  let from = -t.off
  for (const d of [...doors].sort((a, b) => a.x - b.x)) { beam(from, z + 0.1, d.x - d.width / 2 - 0.14, z + 0.1, 0.2); from = d.x + d.width / 2 + 0.14 }
  beam(from, z + 0.1, f.len + t.off, z + 0.1, 0.2)
  const rail = z + sill - 0.2, whole = !doors.length
  // One long rail just behind the posts instead of a piece per bay.
  if (whole) strip(m, f, 0, rail, f.len, rail, 0.17, t.off - 0.01, c)
  for (let i = 0; i <= n; i++) {
    const x = i === 0 ? half - t.off : i === n ? f.len - half + t.off : i * w
    if (clear(x)) beam(x, z + 0.2, x, z + h - 0.34, 0.22)
  }
  for (let i = 0; i < n; i++) {
    const a = i * w + half, b = (i + 1) * w - half, low = z + 0.2, high = z + h - 0.34, mid = rail
    if (doors.some(d => d.x + d.width / 2 + 0.2 > a && d.x - d.width / 2 - 0.2 < b)) continue
    if (b - a < 0.7) continue
    if (!whole) beam(a, mid, b, mid, 0.17)
    if (open[i]) { if (t.style === 1) { beam(a, low, b, mid - 0.08, 0.14); beam(a, mid - 0.08, b, low, 0.14) } continue }
    if (t.style === POSTS) { beam((a + b) / 2, mid + 0.09, (a + b) / 2, high, 0.14); continue }
    // Braces stiffen the bays without windows.
    if (t.style === 2) { beam(a, low, b, high, 0.17); beam(a, high, b, low, 0.17) } else if (i < n / 2) beam(a, low, b, high, 0.18)
    else beam(a, high, b, low, 0.18)
  }
}

function drawGableFrame(brush: Brush, f: Facade, p: readonly [number, number][], apex: readonly [number, number], eave: number, t: Timbering): void {
  const m = brush.detail('timber'), beam = (x0: number, z0: number, x1: number, z1: number, w: number) => strip(m, f, x0, eave + z0, x1, eave + z1, w, t.off, t.colour)
  /** Span of the wall at a height, a little inside the roof line. */
  const span = (z: number): [number, number] => {
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i + 1 < p.length; i++) {
      const [x0, z0] = p[i]!, [x1, z1] = p[i + 1]!
      if (Math.max(z0, z1) < z) continue
      for (const [x, y] of [p[i]!, p[i + 1]!]) if (y >= z) { lo = Math.min(lo, x); hi = Math.max(hi, x) }
      if ((z0 - z) * (z1 - z) < 0) { const x = x0 + ((x1 - x0) * (z - z0)) / (z1 - z0); lo = Math.min(lo, x); hi = Math.max(hi, x) }
    }
    return [lo, hi]
  }
  const rails: number[] = []
  for (let z = 2.4; z < apex[1] - 0.7; z += 2.4) { const [a, b] = span(z + 0.1); beam(a, z, b, z, 0.2); rails.push(z) }
  const n = Math.max(2, Math.round(f.len / 2.6)), first = rails[0] ?? apex[1]
  for (let i = 1; i < n; i++) {
    const x = (f.len * i) / n, top = Math.min(profileAt(p, x) - 0.12, first - 0.1)
    if (top > 0.5 && Math.abs(x - apex[0]) > 0.75) beam(x, -0.12, x, top, 0.18)
  }
  // Rafters along the roof line.
  for (let i = 0; i + 1 < p.length; i++) {
    const [x0, z0] = p[i]!, [x1, z1] = p[i + 1]!, l = Math.hypot(x1 - x0, z1 - z0)
    if (l < 0.5 || Math.max(z0, z1) < 0.3) continue
    const nx = ((z1 - z0) / l) * 0.2, nz = (-(x1 - x0) / l) * 0.2
    beam(x0 + nx, Math.max(0.05, z0 + nz), x1 + nx, Math.max(0.05, z1 + nz), 0.2)
  }
  if (rails.length > 1 && t.style !== POSTS) { const [a, b] = span(rails[1]!), z = rails[0]!; beam(lerp([a, 0], [b, 0], 0.5)[0] - 1.4, z, a + (b - a) * 0.3, rails[1]!, 0.16); beam((a + b) / 2 + 1.4, z, b - (b - a) * 0.3, rails[1]!, 0.16) }
}

/** What the light roofs of drawn towers go towards. */
const LEAD: Rgb = [200, 196, 180]
/** A turret may reach this far over a wall, on a corbel. */
const CORBEL = 1.1
/** Turrets on the roof of one house: those of the map, or one of its own. A turret too wide for its house is made smaller. */
function crownsOn(roof: Roof, top: Ring, own: readonly Turret[], edit: HouseEdit, chosen: boolean, r: Rng, eastern: boolean): { t: Shape; sticks: number }[] {
  if (edit.turret === 'none') return []
  const size = edit.turretSize ?? 1, rolled = r.next(), place = r.next(), wide = r.range(0.52, 0.78), depth = (p: Pt) => (pointInRing(p, top) ? lineDistance(p, top, true) : 0)
  const fit = (t: Shape): { t: Shape; sticks: number } => { const d = depth(t.at), b = bodyRadius(t), k = Math.min(1, (d + CORBEL) / b); return { t: { ...t, r: t.r * k }, sticks: Math.max(0, b * k - d) } }
  if (own.length) return own.map(t => { const form = edit.turret && edit.turret !== 'none' ? edit.turret : t.form; return fit({ ...t, form, r: (form === t.form ? t.r : t.r * Math.min(1.4, bodyRadius(t) / bodyRadius({ form, r: t.r }))) * size }) })
  if (!edit.turret && !chosen) return []
  const form = edit.turret ?? (eastern ? 'tiers' : rolled < 0.32 ? 'cone' : rolled < 0.6 ? 'tent' : rolled < 0.8 ? 'peak' : 'dome'), line = ridgeOf(roof), l = line ? dist([line[0][0], line[0][1]], [line[1][0], line[1][1]]) : 0
  const on = line && l > 1 ? lerp([line[0][0], line[0][1]], [line[1][0], line[1][1]], l < 6 || place < 0.45 ? 0.5 : place < 0.72 ? 0.2 : 0.8) : innermost(top).at, d = depth(on), axis = mainAxis(top)
  const b = Math.max(0.95, Math.min(3.3, d * wide)) * (form === 'star' ? 0.6 : 1), t: Shape = { at: on, r: (b / bodyRadius({ form, r: 1 })) * size, turn: Math.atan2(axis[1], axis[0]), form }
  // A house of a hand's breadth has no room for it by chance, but its owner may insist.
  return d < 1.9 && !edit.turret ? [] : [fit(t)]
}

/** Many families live under a long roof, each at its own hearth. */
function chimneysOn(roof: Roof, usual: number): number { const l = ridgeOf(roof); return l ? Math.max(usual, Math.min(6, Math.floor(dist([l[0][0], l[0][1]], [l[1][0], l[1][1]]) / 11))) : usual }

function drawChimneys(brush: Brush, roof: Roof, eave: number, r: Rng, count: number, colour: Rgb, clear: (p: Pt, r: number) => boolean): void {
  const line = ridgeOf(roof)
  if (!line) return
  const [p, q] = line, d = unit(sub([q[0], q[1]], [p[0], p[1]])), first = r.range(0.14, 0.32)
  for (let k = 0; k < count; k++) {
    const t = k > 1 ? (k - 1) / (count - 1) : k ? 1 - first * r.range(0.6, 1.1) : first, side = r.range(0.7, 1.3) * (r.chance(0.5) ? 1 : -1), w = r.range(0.75, 1), l = r.range(0.8, 1.4)
    // Where a turret stands, the chimney goes to the other half of the ridge.
    const on = (t: number): Pt => [p[0] + (q[0] - p[0]) * t - d[1] * side, p[1] + (q[1] - p[1]) * t + d[0] * side], along = [t, 1 - t].find(x => clear(on(x), 0.9))
    if (along === undefined) continue
    const at = on(along), here = roofHeight(roof, at)
    if (!here) continue
    const z = eave + here.z, head = Math.max(z + 1.3, eave + p[2] + (q[2] - p[2]) * along + r.range(0.5, 1)), m = brush.base('masonry')
    m.box(at, d, l, w, z - 1.6, head, colour, { top: false })
    m.box(at, d, l + 0.2, w + 0.2, head, head + 0.18, shade(colour, 0.85), { top: true, bottom: true })
    brush.smoke.push([at[0], at[1], head + 0.7])
    const pots = l > 1.1 ? [-0.28, 0.28] : [0]
    for (const s of pots) brush.detail('tile').box([at[0] + d[0] * s, at[1] + d[1] * s], d, 0.3, 0.3, head + 0.18, head + 0.6, [150, 84, 62])
  }
}

function dormers(brush: Brush, roof: Roof, airy: readonly boolean[], eave: number, r: Rng, look: WindowLook, body: MaterialId, wall: Rgb, cover: MaterialId, roofColour: Rgb, clear: (p: Pt, r: number) => boolean): void {
  if (!r.chance(0.4)) return
  const w = 0.95, front = 1.25, peak = 0.9
  for (const face of roof.faces) face.tags.forEach((t, i) => {
    const a = face.pts[i]!, b = face.pts[(i + 1) % face.pts.length]!
    if (t < 0 || !airy[t] || a[2] > 0.01 || b[2] > 0.01) return
    const f = facade(roof.ring, t), x0 = (a[0] - f.a[0]) * f.d[0] + (a[1] - f.a[1]) * f.d[1], l = dist([a[0], a[1]], [b[0], b[1]])
    const inset = 1.1, tan = Math.hypot(face.normal[0], face.normal[1]) / face.normal[2], count = Math.min(3, Math.floor(l / 4.2))
    const sill = tan * inset, back = inset + (front + peak) / tan, cheek = inset + front / tan
    if (sill + front + peak > roof.rise - 0.3 || count < 1) return
    for (let k = 0; k < count; k++) {
      const x = x0 + ((k + 0.5) * l) / count, fits = (dx: number, s: number) => { const here = roofHeight(roof, plan(f, x + dx, -s)); return here !== null && here.face === face }
      if (!fits(-w - 0.2, inset) || !fits(w + 0.2, inset) || !fits(-w - 0.2, cheek) || !fits(w + 0.2, cheek) || !fits(0, back) || !clear(plan(f, x, -(inset + back) / 2), 1.6)) continue
      const z = eave + sill, p = (dx: number, h: number, s: number) => point(f, x + dx, z + h, -s), m = brush.detail(body), g = brush.detail(cover)
      m.polygon([p(-w, -0.15, inset), p(w, -0.15, inset), p(w, front, inset), p(0, front + peak, inset), p(-w, front, inset)], wall)
      m.polygon([p(-w, front, inset), p(-w, front, cheek), p(-w, -0.15, inset)], wall)
      m.polygon([p(w, -0.15, inset), p(w, front, cheek), p(w, front, inset)], wall)
      const e = 0.18, drop = (e * peak) / w, lip = inset - 0.25, along: V3 = [f.n[0], f.n[1], 0], deep = 0.12 / tan
      g.polygon([p(-w - e, front - drop, lip), p(0, front + peak, lip), p(0, front + peak, back + deep), p(-w - e, front - drop, cheek - drop / tan + deep)], roofColour, along)
      g.polygon([p(0, front + peak, lip), p(w + e, front - drop, lip), p(w + e, front - drop, cheek - drop / tan + deep), p(0, front + peak, back + deep)], roofColour, along)
      for (const s of [-1, 1]) {
        const outerZ = front - drop, rim = [p(s * (w + e), outerZ - 0.14, lip), p(0, front + peak - 0.14, lip), p(0, front + peak, lip), p(s * (w + e), outerZ, lip)]
        brush.detail('planks').polygon(s < 0 ? rim : rim.reverse(), look.frame)
      }
      const inner: Facade = { ...f, a: plan(f, 0, -inset) }
      drawWindow(brush, inner, x, z + 0.15, look, r.chance(0.2), 0.85)
    }
  })
}
