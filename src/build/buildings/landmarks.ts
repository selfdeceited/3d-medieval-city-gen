import { basilica } from './basilica.ts'
import { armsFor, armsOf, numberOf, type Arms } from '../../core/arms.ts'
import type { Building, BuildingRole } from '../../core/city.ts'
import type { HouseEdit } from '../../core/edits.ts'
import { add, cross, dist, dot, lerp, pointInRing, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, mix, rectangle, rgb, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import { grown, LOOKS, type Flavour } from '../../core/fantasy.ts'
import type { CastlePlan, StyleOptions, Temple, TemplePlan } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { block, facade, plan as planPoint, plate, point, walls, type Brush, type Facade } from './brush.ts'
import { hex, type HouseFact } from './house.ts'
import { archOutline, drawArchWindow, drawPortal, drawRose } from './openings.ts'
import { mainAxis, Plan, safeOffset, tidy, type Slot } from './plan.ts'
import { runes } from './enchant.ts'
import { crystal } from '../environment/glow.ts'
import { vault } from '../environment/frame.ts'
import { castle } from './castles.ts'
import { domedTemple } from './temples.ts'
import { pyramidTemple } from './pyramids.ts'
import { whiteTemple } from './whiteTemples.ts'
import { pagodaTemple, staveTemple, tentedTemple } from './timberTemples.ts'
import { drawRidge } from './timber.ts'
import { bend, makeRoof, roofHeight, type Roof, type RoofSpec } from './roof.ts'
import { innermost } from './fittings.ts'
import { drawGables, drawParapet, drawRoof, profileAt, TUCK, type RoofLook } from './roofMesh.ts'

export interface LandmarkStyle { stone: Rgb; roof: Rgb; cover: MaterialId; scale: number; wood: Rgb; windows: boolean; seed: number; rubble: Rgb
  temple: Temple
  /** Which temples are of white stone with onion domes. The rest of the city is as with tent-roofed ones. */
  white: 'none' | 'great' | 'all'
  /** Their walls. */
  lime: Rgb
  /** Form of all pointed roofs. */
  tops: 'cone' | 'swept' | 'stepped' | 'dome' | 'pagoda'
  /** Basilicas show courses of two colours. */
  striped: boolean
  /** Built of wood: roofs are shingled. */
  wooden: boolean
  /** The castle is a stockade. */
  stockade: boolean
  flavour: Flavour
  metal: Rgb
  /** Light of the fairy tale, or null in an ordinary city. */
  light: Rgb | null
  degree: number
  /** Flat roofs with a parapet, as on the houses around. */
  flat: boolean
  /** The same of the roofs of castle towers alone. */
  towerPitch: number
  /** How steep roofs are against the usual ones: less than 1 in the south and in the mountains. */
  pitch: number
  /** Gables that rise above the roof belong here. */
  crests: boolean
  /** Number of the town, so that each gets a cathedral and a castle of its own. */
  town: number
  arms: Arms
  temples: TemplePlan | 'auto'
  castles: CastlePlan | 'auto'
}

/** Reddish roofs are clay, the rest slate. */
export const coverFor = (roof: Rgb, wooden: boolean): MaterialId => (wooden ? 'shingle' : roof[0] > roof[2] * 1.35 ? 'tile' : 'slate')

/** Limewashed stone. */
const LIME: Rgb = [238, 233, 220]

export function landmarkStyle(o: StyleOptions, degree = 0, city?: Parameters<typeof armsOf>[0]): LandmarkStyle {
  const { kind } = o.fantasy, chosen = o.landmarks.temple, white = chosen === 'whitestone' ? 'all' as const : chosen === 'whitecathedral' ? 'great' as const : 'none' as const, temple = white === 'none' ? chosen : 'tented', wooden = o.landmarks.masonry === 'logs' || temple === 'stave', look = LOOKS[kind], much = degree * 0.8, roof = mix(rgb(o.landmarks.roofColour), rgb(look.roof), much), stone = mix(rgb(o.landmarks.stoneColour), rgb(look.stone), much)
  return {
    temple, white, lime: mix(o.landmarks.masonry === 'logs' ? LIME : mix(rgb(o.landmarks.stoneColour), LIME, 0.75), rgb(look.stone), much), wooden, stockade: o.landmarks.masonry === 'logs', flavour: kind, degree, light: degree > 0 ? rgb(look.light) : null, metal: degree > 0 ? rgb(look.metal) : [214, 176, 88],
    tops: kind === 'elven' && degree > 0.25 || kind === 'arcane' && degree > 0.5 ? 'swept' : kind === 'dwarven' && degree > 0.45 ? 'stepped' : temple === 'pagoda' ? 'pagoda' : temple === 'domed' || temple === 'minarets' ? 'dome' : 'cone',
    stone, rubble: shade(stone, 0.88), roof, scale: o.landmarks.heightScale * (kind === 'elven' ? 1 + 0.25 * grown(degree, 0.3, 1) : 1),
    towerPitch: o.walls.towerPitch, flat: o.buildings.roofs.flat > 0.5, pitch: o.buildings.roofPitch < 36 ? Math.max(0.45, Math.tan((o.buildings.roofPitch * Math.PI) / 180) / Math.tan(Math.PI / 4.6)) : 1,
    striped: o.landmarks.masonry === 'stone', crests: temple === 'gothic' && o.buildings.roofs.flat <= 0.5 && o.buildings.roofPitch >= 36, town: city ? numberOf(city) : 0, arms: city ? armsOf(city) : armsFor(o.seed), temples: o.landmarks.cathedral, castles: o.landmarks.castle,
    cover: coverFor(roof, wooden), wood: [92, 62, 42], windows: o.buildings.windows, seed: o.seed,
  }
}

export interface Site { grand: boolean; kind: Flavour; ring: Ring; clear: number[]; floor: number; low: number; ground: Ground; rng: Rng; s: LandmarkStyle; brush: Brush }

export function drawLandmark(h: Building, ground: Ground, base: LandmarkStyle, brush: Brush, kind: Exclude<BuildingRole, 'house'>, edit: HouseEdit = {}): HouseFact {
  const white = kind !== 'castle' && (base.white === 'all' || (base.white === 'great' && kind === 'cathedral')), stone = edit.wallColour ? rgb(edit.wallColour) : white ? base.lime : base.stone, roof = edit.roofColour ? rgb(edit.roofColour) : base.roof
  const s: LandmarkStyle = { ...base, stone, roof, rubble: shade(stone, 0.88), cover: roof === base.roof ? base.cover : coverFor(roof, base.wooden) }, temple = edit.temple ?? templePlan(s, kind, h.id), fort = edit.castle ?? castlePlan(s)
  const { ring, edges } = tidy(h.ring, h.edges), { min, max } = ground.range(ring)
  const site: Site = { grand: kind !== 'church', kind: s.flavour, ring, clear: edges.map(e => e.clearance), floor: max + 0.5, low: min - 0.6, ground, rng: new Rng(s.seed, h.id, 20), s, brush }
  const foot = safeOffset(ring, i => (site.clear[i]! > 0.9 ? 0.25 : 0)) ?? ring
  ;(white ? brush.pure('masonry') : brush).base('masonry').prism(foot, site.low, site.floor, shade(s.stone, 0.78), { top: foot !== ring })
  if (white) {
    // Real stone even in a city of logs.
    const own = brush.pure('masonry')
    whiteTemple({ ...site, brush: own }, kind === 'cathedral', temple, edit.roofColour ? roof : null)
    brush.door = own.door
  } else if (kind === 'castle') castle(site, fort)
  else if (s.temple === 'tented') tentedTemple(site, kind === 'cathedral', temple)
  else if (s.temple === 'stave') staveTemple(site, kind === 'cathedral', temple)
  else if (s.temple === 'pagoda') pagodaTemple(site, kind === 'cathedral', temple)
  else if (s.temple === 'pyramid') pyramidTemple(site, kind === 'cathedral', temple)
  else if (s.temple === 'basilica') basilica(site, kind === 'cathedral', temple)
  else if (s.temple !== 'gothic') domedTemple(site, kind === 'cathedral', temple)
  else if (kind === 'cathedral') cathedral(site, temple)
  else church(site, temple)
  // A pyramid has no wall over its door for the signs.
  if (kind === 'castle' || s.temple !== 'pyramid') wonder(site)
  return { kind, floors: 0, walls: s.wooden && !white ? 'logs' : 'stone', roof: 'gable', cover: s.cover as HouseFact['cover'], wallColour: hex(stone), roofColour: hex(roof), fantasy: s.degree, ...(kind === 'castle' ? { castle: fort } : { temple, style: white ? 'whitestone' as const : s.temple }), ...(brush.door ? { door: brush.door } : {}), ...(brush.deck === null ? {} : { deck: brush.deck }) }
}

/** One of a list by weights and a number that stays the same for a town. */
function drawn<T extends string>(rng: Rng, list: readonly (readonly [T, number])[]): T {
  let left = rng.next() * list.reduce((n, [, w]) => n + w, 0)
  for (const [name, w] of list) if ((left -= w) < 0) return name
  return list[0]![0]
}

/** What the great church of a town, or one of its small ones, is like. Every land prefers some forms to others. */
export function templePlan(s: LandmarkStyle, kind: string, id: number): TemplePlan {
  if (kind !== 'church' && s.temples !== 'auto') return s.temples
  const rng = new Rng(s.seed, s.town, kind === 'church' ? 41 + id : 40)
  if (kind === 'church') return drawn(rng, [['west', 5], ['crossing', 2], ['hall', 3], ['twin', 1]])
  if (s.temple === 'pyramid') return drawn(rng, [['twin', 3], ['west', 3], ['crossing', 3], ['hall', 1]])
  if (s.temple === 'basilica') return drawn(rng, [['west', 3], ['crossing', 3], ['twin', 2], ['hall', 1]])
  if (s.temple !== 'gothic') return drawn(rng, [['crossing', 3], ['west', 2], ['hall', 2], ['twin', 2]])
  return s.pitch < 1 ? drawn(rng, [['west', 3], ['crossing', 3], ['twin', 1], ['hall', 1]]) : drawn(rng, [['twin', 3], ['west', 2], ['crossing', 2], ['hall', 2]])
}
export function castlePlan(s: LandmarkStyle): CastlePlan {
  if (s.castles !== 'auto') return s.castles
  const rng = new Rng(s.seed, s.town, 39)
  return s.temple === 'pyramid' ? drawn(rng, [['court', 3], ['shell', 1]]) : s.stockade ? drawn(rng, [['shell', 3], ['keep', 2], ['court', 1]]) : s.flat ? drawn(rng, [['shell', 3], ['court', 2], ['keep', 2]]) : s.temple === 'pagoda' ? drawn(rng, [['keep', 4], ['shell', 2]]) : drawn(rng, [['keep', 3], ['donjon', 3], ['court', 3], ['shell', 2]])
}

const box = (ring: Ring, i: number) => ring[(i + ring.length) % ring.length]!

/** Roofs that show a gable, so that windows and hoists may stand in it. */
export const gabled = (s: LandmarkStyle): boolean => !s.flat && s.temple !== 'pagoda'
/** Small domes for the tops of public buildings, or null where nobody builds any. */
export const domeOf = (s: LandmarkStyle): 'half' | 'pointed' | 'onion' | null => (s.temple === 'stave' || s.temple === 'pagoda' || s.temple === 'pyramid' ? null : s.temple === 'tented' ? 'onion' : s.temple === 'minarets' ? 'pointed' : 'half')

/** Walls with a roof on an own rectangle or outline; returns the roof for further placement. */
export function hall(site: Site, ring: Ring, z0: number, eave: number, spec: RoofSpec, overhang: (i: number) => number, wall = site.s.stone): { roof: Roof; profiles: [number, number][][] } {
  if (site.s.flat) {
    walls(site.brush.base('masonry'), ring, z0, eave, wall)
    const rim = drawParapet(site.brush, ring, eave, eave + 0.85, 0.35, 'masonry', wall, shade(site.s.stone, 1.06))
    terrace(site.brush, rim, eave + 0.05, mix(wall, site.s.stone, 0.5))
    return { roof: makeRoof(ring, { ...spec, type: 'flat' }), profiles: ring.map(() => []) }
  }
  walls(site.brush.base('masonry'), ring, z0, eave, wall, i => (overhang(i) > 0 ? TUCK : 0))
  spec = { ...spec, slope: spec.slope * site.s.pitch }
  const eastern = site.s.temple === 'pagoda', roof = eastern ? bend(makeRoof(ring, { ...spec, type: 'hip', slope: spec.slope * 0.7 }), 0.7) : makeRoof(ring, spec), wide = eastern ? (i: number) => overhang(i) * 2.4 : overhang
  drawRoof(site.brush, roof, eave, { cover: site.s.cover, colour: site.s.roof, thickness: 0.25, overhang: wide, ridge: true, corners: eastern ? 0.5 : 0 })
  if (eastern) drawRidge(site.brush, roof, eave, shade(site.s.roof, 0.8))
  return { roof, profiles: drawGables(site.brush, roof, eave, 'masonry', wall, i => overhang(i) > 0) }
}

/** Sloped-top pier against a wall. */
function buttress(site: Site, f: Facade, x: number, z0: number, z1: number, width: number, depth: number): void {
  const m = site.brush.base('masonry'), c = shade(site.s.stone, 0.95), a = x - width / 2, b = x + width / 2, half = z0 + (z1 - z0) * 0.5
  block(m, f, a, b, z0, half, depth, c)
  block(m, f, a, b, half, z1 - depth, depth * 0.62, c)
  plate(m, point(f, a, z1 - depth, depth * 0.62), point(f, b, z1 - depth, depth * 0.62), point(f, b, z1, 0), point(f, a, z1, 0), shade(c, 1.05))
  const [p, q, r] = [(t: number) => point(f, t, z1 - depth, 0), (t: number) => point(f, t, z1 - depth, depth * 0.62), (t: number) => point(f, t, z1, 0)]
  m.polygon([p(a), q(a), r(a)], c)
  m.polygon([q(b), p(b), r(b)], c)
}

/** Buttresses and tall windows in regular bays along a wall. */
export function bays(site: Site, f: Facade, z0: number, z1: number, spacing: number, opt: { depth: number; base: number; skip?: (x: number) => boolean; pointed?: boolean; fill?: number }): void {
  const n = Math.max(1, Math.round(f.len / spacing)), w = f.len / n, h = z1 - z0
  if (opt.depth) for (let i = f.len > 5 ? 0 : 1; i <= (f.len > 5 ? n : n - 1); i++) {
    const x = Math.max(0.55, Math.min(f.len - 0.55, i * w))
    if (!opt.skip?.(x)) buttress(site, f, x, opt.base, z1 - h * 0.08, 0.95, opt.depth)
  }
  if (site.s.windows && w > 2.2) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * w
    if (!opt.skip?.(x)) drawArchWindow(site.brush, f, x, z0 + h * 0.24, Math.min(w * (opt.fill ?? 0.44), h * 0.4), h * 0.6, site.s.stone, site.rng, opt.pointed ?? true)
  }
}

/** Parapet with merlons along a closed outline. */
export function battlements(brush: Brush, ring: Ring, z: number, colour: Rgb, opt: { wall: number; merlon: number; thickness: number; pitch: number; stakes?: boolean }): Ring {
  const inner = drawParapet(brush, ring, z, z + opt.wall, opt.thickness, 'masonry', colour), m = brush.base('masonry')
  ring.forEach((_, i) => {
    const f = facade(ring, i), n = Math.max(1, Math.round(f.len / opt.pitch)), w = f.len / n
    if (f.len < 0.8) return
    if (opt.stakes) {
      // Sharpened logs instead of merlons.
      const wood = brush.base('planks'), count = Math.max(2, Math.round(f.len / 0.62)), step = f.len / count, z0 = z + opt.wall - 0.1, z1 = z + opt.wall + opt.merlon
      for (let k = 0; k < count; k++) {
        const a = k * step + 0.03, b = (k + 1) * step - 0.03, m2 = (a + b) / 2, c = shade(colour, 0.9 + ((k * 7) % 5) * 0.05), tip = point(f, m2, z1 + 0.5, -0.2), at = (x: number, h: number, o: number) => point(f, x, h, o)
        block(wood, { ...f, a: planPoint(f, 0, -0.4) }, a, b, z0, z1, 0.4, c); plate(wood, at(b, z0, -0.4), at(a, z0, -0.4), at(a, z1, -0.4), at(b, z1, -0.4), c)
        wood.polygon([at(a, z1, 0), at(b, z1, 0), tip], shade(c, 1.2)); wood.polygon([at(b, z1, -0.4), at(a, z1, -0.4), tip], shade(c, 1.2)); wood.polygon([at(b, z1, 0), at(b, z1, -0.4), tip], shade(c, 1.2)); wood.polygon([at(a, z1, -0.4), at(a, z1, 0), tip], shade(c, 1.2))
      }
      return
    }
    const inside: Facade = { ...f, a: planPoint(f, 0, -opt.thickness) }
    for (let k = 0; k < n; k++) {
      // Pairs of half gaps keep the corners symmetrical.
      const x0 = (k + 0.22) * w, x1 = (k + 0.78) * w
      block(m, inside, x0, x1, z + opt.wall, z + opt.wall + opt.merlon, opt.thickness, colour)
      plate(m, point(inside, x1, z + opt.wall, 0), point(inside, x0, z + opt.wall, 0), point(inside, x0, z + opt.wall + opt.merlon, 0), point(inside, x1, z + opt.wall + opt.merlon, 0), colour)
    }
  })
  return inner
}

export function terrace(brush: Brush, ring: Ring, z: number, c: Rgb): void { brush.base('paving').polygon(ring.map(([x, y]): V3 => [x, y, z]), c) }

export function cone(site: Site, ring: Ring, z0: number, z1: number, flare = 0.25): void {
  const m = site.brush.base(site.s.cover), n = ring.length, c: Pt = scale(ring.reduce((a, b) => add(a, b), [0, 0] as Pt), 1 / n)
  if (site.s.tops !== 'cone') { crownWith(site, ring, c, z0, z1, flare); return }
  const wide = ring.map((p): Pt => add(p, scale(unit(sub(p, c)), flare)))
  wide.forEach((a, i) => {
    const b = box(wide, i + 1)
    m.polygon([[a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z1]], shade(site.s.roof, 1 + ((i % 2) - 0.5) * 0.04), [...unit(sub(b, a)), 0])
  })
  if (flare) m.polygon(wide.map(([x, y]): V3 => [x, y, z0]).reverse(), shade(site.s.roof, 0.5))
  tip(site, c, z1)
}

export function tip(site: Site, c: Pt, z1: number): void {
  if (site.s.temple === 'pyramid') return
  const metal = site.brush.detail('metal'), { metal: gold } = site.s
  metal.box(c, [1, 0], 0.16, 0.16, z1 - 0.5, z1 + 1.5, gold)
  metal.box(c, [1, 0], 0.5, 0.5, z1 - 0.1, z1 + 0.3, gold, { top: true, bottom: true })
}

/** Any other form of a pointed roof over the same outline. */
function crownWith(site: Site, ring: Ring, c: Pt, z0: number, z1: number, flare: number): void {
  const { s, brush } = site, m = brush.base(s.cover), n = ring.length, r = ring.reduce((a, p) => a + dist(p, c), 0) / n, at = (k: number): Ring => ring.map((p): Pt => add(c, scale(sub(p, c), k)))
  if (s.tops === 'dome') {
    m.polygon(ring.map(([x, y]): V3 => [x, y, z0]), shade(s.stone, 0.95))
    tip(site, c, vault(brush.base('plaster'), c, r * (n === 4 ? 0.72 : 0.98), z0, s.temple === 'minarets' ? 'pointed' : 'half', s.roof, 14))
    return
  }
  if (s.tops === 'pagoda') {
    // Two curved roofs with a low body between them.
    const h = Math.min(z1 - z0, r * 1.7), low: RoofLook = { cover: s.cover, colour: s.roof, thickness: 0.2, overhang: () => Math.max(0.8, r * 0.3), ridge: false, corners: n === 4 ? Math.max(0.4, r * 0.16) : 0 }
    const under = bend(makeRoof(ring, { type: 'pyramid', slope: h * 0.55 / r, maxRise: h }), 0.8), mid = z0 + under.rise * 0.3, upper = at(0.68), top = mid + h * 0.5, over = bend(makeRoof(upper, { type: 'pyramid', slope: (h * 0.85) / r, maxRise: h }), 0.8)
    drawRoof(brush, under, z0, low)
    walls(brush.base('plaster'), upper, z0, top, shade(s.stone, 1.02))
    drawRoof(brush, over, top, low)
    tip(site, c, top + over.rise)
    return
  }
  if (s.tops === 'stepped') {
    const steps = 4, h = Math.min(z1 - z0, r * 3) / steps
    for (let i = 0; i < steps; i++) { const k = 1.06 - i * 0.24, z = z0 + i * h; m.prism(at(k), z, z + h * 0.8, shade(s.roof, 1 - i * 0.03), { top: false }); brush.base('masonry').prism(at(k + 0.05), z + h * 0.8, z + h, s.metal, { top: true, bottom: true }) }
    tip(site, c, z0 + h * steps)
    return
  }
  const high = z0 + (z1 - z0) * 1.2, rows = [[0, 1 + flare / r], [0.1, 0.74], [0.28, 0.48], [0.58, 0.2], [1, 0]] as const
  rows.slice(1).forEach(([t1, k1], j) => {
    const [t0, k0] = rows[j]!, a = at(k0), b = at(k1), lo = z0 + (high - z0) * t0, hi = z0 + (high - z0) * t1
    a.forEach((p, i) => {
      const q = box(a, i + 1), u = box(b, i + 1), w = b[i]!
      m.polygon(k1 ? [[p[0], p[1], lo], [q[0], q[1], lo], [u[0], u[1], hi], [w[0], w[1], hi]] : [[p[0], p[1], lo], [q[0], q[1], lo], [c[0], c[1], hi]], shade(s.roof, 1 + ((i % 2) - 0.5) * 0.04), [...unit(sub(q, p)), 0])
    })
  })
  if (flare) m.polygon(at(1 + flare / r).map(([x, y]): V3 => [x, y, z0]).reverse(), shade(s.roof, 0.5))
  tip(site, c, high)
}

/** Signs of the fairy tale on a big building: letters over the door and a crystal that hovers above everything. */
export function wonder(site: Site): void {
  const { light, degree } = site.s, { kind } = site
  if (!light || kind === 'elven') return
  const i = frontEdge(site, mainAxis(site.ring)), f = facade(site.ring, i)
  if (degree > 0.1) runes(site.brush, f, f.len / 2, site.floor + 7, kind === 'dwarven' ? 7 : 5, 0.75, light, site.rng, 0.5)
  if (kind !== 'arcane' || degree < 0.35) return
  const c = site.ring.reduce((a, p) => add(a, scale(p, 1 / site.ring.length)), [0, 0] as Pt), big = 1.4 + 2.4 * degree
  crystal(site.brush.base('glow'), c, site.floor + (site.grand ? 62 : 38) * site.s.scale, big, big * 4, light, 1, 0.8, 0.45)
}

export function band(brush: Brush, ring: Ring, z: number, h: number, out: number, c: Rgb): void {
  const wide = safeOffset(ring, () => out)
  if (wide) brush.base('masonry').prism(wide, z, z + h, c, { top: true, bottom: true })
}

type Top = 'spire' | 'pyramid' | 'saddle' | 'battlements' | 'cupola'

/** Square bell tower standing inside the building. */
export function belltower(site: Site, at: Pt, dir: Pt, side: number, z0: number, z1: number, top: Top, spire: number, pointed = true): void {
  const { brush, s } = site, m = brush.base('masonry'), ring = rectangle(at, dir, side, side), h = z1 - z0, light = shade(s.stone, 1.06)
  // Every land ends its towers in its own way.
  if (s.tops === 'dome' && (top === 'saddle' || (s.flat && top !== 'battlements'))) top = 'cupola'
  else if (top !== 'battlements' && (s.tops === 'pagoda' || s.temple === 'stave' || (s.temple === 'tented' && top === 'cupola') || (s.pitch < 1 && top === 'spire'))) { spire = s.pitch < 1 && s.tops === 'cone' ? side * 1.5 : Math.max(spire, side * 1.6); top = 'pyramid' }
  const d = unit(dir), n: Pt = [-d[1], d[0]]
  walls(m, ring, z0, z1, s.stone, () => (top === 'saddle' ? TUCK : 0))
  // Clasping corner piers and string courses.
  const pier = side * 0.24, shift = side - pier + 0.7
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
    m.box(add(at, add(scale(d, (i * shift) / 2), scale(n, (j * shift) / 2))), d, pier, pier, z0, z1 - 0.2, light)
  const bell = Math.min(h * 0.3, side * 1.25)
  for (const z of [z1 - bell - 0.9, z1 - 0.45]) band(brush, ring, z, 0.45, 0.5, light)
  for (let i = 0; i < 4; i++) {
    const f = facade(ring, i), pair = side > 7
    // Belfry openings are dark louvres, not glass.
    for (const x of pair ? [side * 0.33, side * 0.67] : [side / 2]) {
      const w = pair ? side * 0.2 : side * 0.32
      brush.detail('masonry').polygon(archOutline(f, x, z1 - bell - 0.1, w + 0.5, bell * 0.86, 0.05, pointed), light)
      brush.detail('planks').polygon(archOutline(f, x, z1 - bell, w, bell * 0.78, 0.08, pointed), [52, 46, 42])
    }
    for (let z = z1 - bell - side * 1.35; z > z0 + 2 && s.windows; z -= side * 1.5) drawArchWindow(brush, f, side / 2, z, side * 0.17, side * 0.6, s.stone, site.rng, pointed)
  }
  if (top === 'battlements' || top === 'spire') {
    const inner = battlements(brush, safeOffset(ring, () => 0.45)!, z1, light, { wall: 0.6, merlon: 0.6, thickness: 0.35, pitch: 1.5 })
    terrace(brush, inner, z1 + 0.05, shade(s.stone, 0.8))
  }
  if (top === 'battlements') return
  if (top === 'saddle') {
    const roof = makeRoof(ring, { type: 'gable', slope: 1.6, maxRise: side })
    drawRoof(brush, roof, z1, { cover: s.cover, colour: s.roof, thickness: 0.2, overhang: () => 0.3, ridge: true })
    drawGables(brush, roof, z1, 'masonry', s.stone)
    return
  }
  if (top === 'cupola') { terrace(brush, ring, z1, light); tip(site, at, vault(brush.base('plaster'), at, side * 0.44, z1, 'half', s.roof)); return }
  if (top === 'pyramid') { cone(site, ring, z1, z1 + spire * 0.55, 0.35); return }
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const p = add(at, add(scale(d, (i * side * 0.92) / 2), scale(n, (j * side * 0.92) / 2)))
    pinnacle(site, p, d, side * 0.16, z1, side * 0.32, side * 0.5)
  }
  const phase = Math.atan2(d[1], d[0]) + Math.PI / 8
  cone(site, circle(at, side * 0.5, 8, phase), z1 + 0.1, z1 + spire, 0)
}

function pinnacle(site: Site, p: Pt, dir: Pt, w: number, z: number, h: number, tip: number): void {
  const m = site.brush.base('masonry'), c = shade(site.s.stone, 1.06), r = rectangle(p, dir, w, w)
  m.prism(r, z, z + h, c)
  const wide = rectangle(p, dir, w * 1.25, w * 1.25)
  wide.forEach((a, i) => { const b = box(wide, i + 1); m.polygon([[a[0], a[1], z + h], [b[0], b[1], z + h], [p[0], p[1], z + h + tip]], c) })
}

/** The wall with the most air in front of it, preferring those that face along the axis. */
export function frontEdge(site: Site, axis: Pt): number {
  let best = 0, top = -1
  site.ring.forEach((a, i) => {
    const f = facade(site.ring, i), score = (Math.min(site.clear[i]!, 12) / 12) * Math.min(1, dist(a, box(site.ring, i + 1)) / 7) * (0.6 + Math.abs(dot(f.n, axis)))
    if (score > top) { top = score; best = i }
  })
  return best
}

export function entrance(site: Site, i: number, width: number, height: number, pointed = true): number {
  const f = facade(site.ring, i), x = f.len / 2, p = planPoint(f, x, 2), wide = Math.min(width, f.len * 0.4)
  site.brush.door = { at: planPoint(f, x), out: f.n, width: wide }
  drawPortal(site.brush, f, x, site.floor, Math.min(site.floor, site.ground.height(p[0], p[1])), wide, height, site.s.stone, site.s.wood, pointed)
  return x
}

function church(site: Site, plan: TemplePlan): void {
  const { ring, clear, floor, rng, s } = site, axis = mainAxis(ring), p = new Plan(ring, axis), breadth = Math.min(p.u[1] - p.u[0], p.v[1] - p.v[0])
  const eave = floor + (6.5 + Math.min(4, breadth * 0.13)) * s.scale, type = rng.chance(0.75) || plan === 'hall' ? 'gable' : 'hip'
  const { roof, profiles } = hall(site, ring, floor, eave, { type, slope: 1.25, maxRise: Math.min(13, breadth * 0.5) * Math.sqrt(s.scale) }, i => (clear[i]! > 0.9 ? 0.45 : 0))
  const door = frontEdge(site, axis), pointed = rng.chance(0.65)
  const x = entrance(site, door, 2.4, 4.2)
  ring.forEach((_, i) => {
    if (clear[i]! < 1.6) return
    const f = facade(ring, i)
    if (f.len > 3) bays(site, f, floor, eave, 4.6, { depth: clear[i]! > 3 ? 0.9 : 0, base: site.low, pointed, skip: i === door ? t => Math.abs(t - x) < 2.6 : undefined, fill: 0.36 })
    const profile = profiles[i]!, apex = profile.reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0] as [number, number])
    if (s.windows && apex[1] > 4.5) { const r = Math.min(1.7, apex[1] * 0.18); if (profileAt(profile, apex[0] + r) > r * 2 + 1) drawRose(site.brush, f, apex[0], eave + apex[1] * 0.34, r, s.stone, rng.chance(0.3)) }
  })
  const ridge = eave + roof.rise
  if (plan === 'hall') {
    // No tower: a slender turret for the bell rides on the ridge behind the front.
    const ahead = facade(ring, door), q = towerSpot(site, p, 3, dot(ahead.n, p.dir) >= 0 ? 1 : -1), h = q && roofHeight(roof, q)
    if (q && h) { rider(site, q, eave + h.z, 1.05, 2.6 * s.scale, 5.5 * s.scale); return }
  }
  if (plan === 'twin') {
    // Two round towers hold the front between them.
    const f = facade(ring, door), r = Math.max(1.6, Math.min(2.6, breadth * 0.1))
    if (f.len > r * 4 + 4) { for (const q of [r * 0.7, f.len - r * 0.7]) spindle(site, planPoint(f, q, -r * 0.5), r, site.low, ridge + 1.5 * s.scale, r * 3 * s.scale); return }
  }
  // The tower stands at one end of the axis, or in the middle, inside the walls.
  const side = Math.max(4.6, Math.min(8, breadth * (plan === 'crossing' ? 0.34 : 0.27))), heart = innermost(ring), at = plan === 'crossing' && heart.r > side * 0.6 ? heart.at : towerSpot(site, p, side, dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1)
  const top = plan === 'crossing' ? rng.pick(['pyramid', 'battlements', 'pyramid'] as const) : rng.pick(['spire', 'spire', 'pyramid', 'saddle', 'battlements'] as const)
  if (at) belltower(site, at, axis, side, eave - 1, ridge + (plan === 'crossing' ? 3.5 : top === 'spire' || top === 'pyramid' ? 4 : 6.5) * s.scale, top, side * rng.range(2, 2.7) * s.scale)
}

/** A square inside the outline as far as possible towards one end, near the middle of the breadth. */
export function towerSpot(site: Site, p: Plan, side: number, end: 1 | -1): Pt | null {
  const mid = (p.v[0] + p.v[1]) / 2, w = p.v[1] - p.v[0], r = p.bestBand(side, false, 0.6, mid - w * 0.22, mid + w * 0.22)
  if (r && r.u1 - r.u0 >= side) return p.world(end > 0 ? r.u1 - side / 2 : r.u0 + side / 2, (r.v0 + r.v1) / 2)
  const c = site.ring.reduce((a, b) => add(a, scale(b, 1 / site.ring.length)), [0, 0] as Pt)
  return pointInRing(c, site.ring) ? c : null
}

/** A small open turret for a bell on a ridge. */
function rider(site: Site, at: Pt, z: number, r: number, h: number, spire: number): void {
  const { s, brush } = site, f = circle(at, r, 8)
  brush.base(s.cover).prism(f, z - 2.5, z + h, shade(s.roof, 0.9), {})
  for (let i = 0; i < 8; i += 2) { const g = facade(f, i); brush.detail('planks').polygon(archOutline(g, g.len / 2, z + h * 0.25, g.len * 0.62, h * 0.6, 0.04, true), [48, 44, 42]) }
  cone(site, f, z + h, z + h + spire, 0.3)
}

/** A slender round tower with a pointed roof, for stairs and for looks. */
function spindle(site: Site, at: Pt, r: number, z0: number, z1: number, spire: number): void {
  const { s, brush } = site, ring = circle(at, r, 12), m = brush.base('masonry'), light = shade(s.stone, 1.06)
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  for (const z of [site.floor + (z1 - site.floor) * 0.5, z1 - 3.4, z1 - 0.4]) band(brush, ring, z, 0.4, 0.22, light)
  for (let i = 0; i < 12; i += 3) { const f = facade(ring, i); brush.detail('planks').polygon(archOutline(f, f.len / 2, z1 - 2.7, f.len * 0.6, 2, 0.05, true), [52, 46, 42]) }
  cone(site, ring, z1, z1 + spire, 0.3)
}

/** A hall church: nave and aisles of one height under one mighty roof, with windows from the floor to the eaves. */
function hallChurch(site: Site): void {
  const { ring, clear, floor, rng, s } = site, k = s.scale, axis = mainAxis(ring), p = new Plan(ring, axis), breadth = Math.min(p.u[1] - p.u[0], p.v[1] - p.v[0]), eave = floor + 15.5 * k
  const { roof, profiles } = hall(site, ring, floor, eave, { type: rng.chance(0.6) ? 'gable' : 'hip', slope: 1.2, maxRise: Math.min(19, breadth * 0.6) }, i => (clear[i]! > 0.9 ? 0.45 : 0)), door = frontEdge(site, axis), x = entrance(site, door, 3.4, 6.4), end: 1 | -1 = dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1
  ring.forEach((_, i) => {
    const f = facade(ring, i), line = profiles[i]!, top = line.reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0] as [number, number])
    if (clear[i]! > 1.6 && f.len > 3) bays(site, f, floor, eave, 5.6, { depth: clear[i]! > 4 ? 1.6 : 0.5, base: site.low, fill: 0.4, skip: i === door ? t => Math.abs(t - x) < 3.8 : undefined })
    if (s.windows && top[1] > 6) { drawRose(site.brush, f, top[0], eave + top[1] * 0.3, Math.min(2.4, top[1] * 0.16), s.stone, false); drawArchWindow(site.brush, f, top[0], eave + top[1] * 0.56, 1.2, 2.4, s.stone, rng) }
  })
  const side = Math.max(6.5, Math.min(11, breadth * 0.3)), at = towerSpot(site, p, side, end), ridge = eave + roof.rise
  if (at) belltower(site, at, axis, side, eave - 1, ridge + 7 * k, rng.pick(['pyramid', 'saddle', 'spire'] as const), side * 1.9 * k)
  const far = towerSpot(site, p, 3.4, -end as 1 | -1), h = far && roofHeight(roof, far)
  if (far && h && at && dist(far, at) > side + 6) rider(site, far, eave + h.z, 1.3, 2.4 * k, 9 * k)
}

function cathedral(site: Site, plan: TemplePlan): void {
  if (plan === 'hall') { hallChurch(site); return }
  const { ring, clear, floor, rng, s, brush } = site, k = s.scale
  const axis = mainAxis(ring), p = new Plan(ring, axis), breadth = p.v[1] - p.v[0], length = p.u[1] - p.u[0]
  // Low aisles fill the outline; the high nave, transept and towers stand inside it.
  const eave = floor + 9.5 * k, aisles = hall(site, ring, floor, eave, { type: 'hip', slope: 0.42, maxRise: 4.5 }, i => (clear[i]! > 0.9 ? 0.4 : 0))
  const door = frontEdge(site, axis)
  const end: 1 | -1 = dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1
  const width = Math.max(9, Math.min(16, breadth * 0.36)), mid = (p.v[0] + p.v[1]) / 2
  const nave = p.bestBand(width, false, 1.2, mid - breadth * 0.2, mid + breadth * 0.2)
  const x = entrance(site, door, 3.4, 6)
  ring.forEach((_, i) => {
    const f = facade(ring, i)
    if (clear[i]! > 1.6 && f.len > 3) bays(site, f, floor, eave, 5.4, { depth: clear[i]! > 4 ? 1.5 : 0.5, base: site.low, skip: i === door ? t => Math.abs(t - x) < 3.6 : undefined })
  })
  const high = eave + aisles.roof.rise * 0.55 + 8.5 * k, foot = eave - 0.5, ridge = high + width * 0.72 * s.pitch
  if (!nave || nave.u1 - nave.u0 < width) {
    // Outline too narrow for a nave of its own: one great tower carries the silhouette.
    const at = towerSpot(site, p, Math.min(9, breadth * 0.4), end)
    if (at) belltower(site, at, axis, Math.min(9, breadth * 0.4), eave - 1, eave + 24 * k, 'spire', 22 * k)
    return
  }
  const naveLength = nave.u1 - nave.u0, spec = (): RoofSpec => ({ type: 'gable', slope: 1.45, maxRise: width * 0.8 })
  const vaults = (slot: Slot, across: boolean, skip: (q: Pt) => boolean) => {
    const r = p.rect(slot), { roof, profiles } = hall(site, r, foot, high, spec(), () => 0.4)
    r.forEach((_, i) => {
      const f = facade(r, i), gable = Math.abs(dot(f.n, across ? p.side : p.dir)) > 0.9
      if (!s.windows) return
      if (gable) {
        const q = planPoint(f, f.len / 2, 0.5), low = eave + (roofHeight(aisles.roof, q)?.z ?? 0)
        if (!skip(planPoint(f, f.len / 2))) drawRose(brush, f, f.len / 2, Math.max(low + width * 0.36, high - width * 0.1), width * 0.24, s.stone, rng.chance(0.3))
        if (profileAt(profiles[i]!, f.len / 2) > 5) drawArchWindow(brush, f, f.len / 2, high + roof.rise * 0.28, 1.1, 2.6, s.stone, rng)
        return
      }
      const n = Math.round(f.len / 4.8), w = f.len / n, z0 = high - 6.6 * k
      for (let j = 0; j < n; j++) {
        const q = planPoint(f, (j + 0.5) * w)
        if (!skip(q)) drawArchWindow(brush, f, (j + 0.5) * w, z0, w * 0.44, 5.2 * k, s.stone, rng)
        if (j && !skip(planPoint(f, j * w))) buttress(site, f, j * w, foot, high - 0.6, 0.8, 0.9)
      }
    })
    return roof
  }
  // The crossing lies towards the choir, away from the front.
  const c0 = nave.u0 + naveLength * (end > 0 ? 0.25 : 0.55), c1 = nave.u0 + naveLength * (end > 0 ? 0.45 : 0.75)
  let cross0 = p.bestBand(width * 0.92, true, 1.2, c0, c1, (_, r) => r[0] < nave.v0 - 3 && r[1] > nave.v1 + 3)
  if (cross0) {
    const reach = width * 1.15, m = (nave.v0 + nave.v1) / 2
    cross0 = { ...cross0, v0: Math.max(cross0.v0, m - width / 2 - reach), v1: Math.min(cross0.v1, m + width / 2 + reach) }
  }
  const inSlot = (slot: Slot | null) => (q: Pt) => {
    if (!slot) return false
    const u = dot(q, p.dir), v = dot(q, p.side)
    return u > slot.u0 - 0.8 && u < slot.u1 + 0.8 && v > slot.v0 - 0.8 && v < slot.v1 + 0.8
  }
  // Twin towers flank the front when the outline has room for them, otherwise one stands on the axis.
  const front = end > 0 ? nave.u1 : nave.u0, vm = (nave.v0 + nave.v1) / 2, twin = Math.max(6, width * 0.5)
  const towers: Slot[] = []
  for (const j of [-1, 1]) {
    const v = vm + j * (width / 2 + twin * 0.32)
    const r = p.band(v, twin, false, 0.8)
    if (r && r[0] < front - twin * end * (end > 0 ? 1 : 0) + 3 && r[1] - r[0] > twin) {
      const u = end > 0 ? Math.min(front + 0.6, r[1]) - twin / 2 : Math.max(front - 0.6, r[0]) + twin / 2
      if (u - twin / 2 >= r[0] - 0.01 && u + twin / 2 <= r[1] + 0.01) towers.push({ u0: u - twin / 2, u1: u + twin / 2, v0: v - twin / 2, v1: v + twin / 2 })
    }
  }
  let paired = plan === 'twin' && towers.length === 2 && Math.abs(towers[0]!.u0 - towers[1]!.u0) < 4, side = paired ? twin : width * 0.8
  if (plan === 'twin' && !paired) {
    // On a narrow plot they stand on the corners of the nave itself.
    side = Math.max(4.2, width * 0.42); paired = true; towers.length = 0
    for (const j of [-1, 1]) { const v = vm + j * (width / 2 - side / 2 + 0.4), u = front - (end * side) / 2; towers.push({ u0: u - side / 2, u1: u + side / 2, v0: v - side / 2, v1: v + side / 2 }) }
  }
  const middle = plan === 'crossing', spots: Slot[] = middle ? [] : paired ? towers : [{ u0: front - (end > 0 ? side : 0), u1: front + (end > 0 ? 0 : side), v0: vm - side / 2, v1: vm + side / 2 }]
  const hidden = (q: Pt) => spots.some(t => inSlot(t)(q))
  // The tower swallows the end of the nave, so no gable shows through its front.
  const body = paired || middle ? nave : { ...nave, u0: nave.u0 + (end > 0 ? 0 : 1.5), u1: nave.u1 - (end > 0 ? 1.5 : 0) }
  vaults(body, false, q => hidden(q) || inSlot(cross0)(q))
  if (cross0) vaults(cross0, true, q => inSlot(nave)(q))
  spots.forEach((t, i) => belltower(site, p.world((t.u0 + t.u1) / 2, (t.v0 + t.v1) / 2), p.dir, side, foot, ridge + (paired ? 6 - i * 1.5 : 9) * k, 'spire', side * (paired ? 2.8 : 2.6) * k))
  if (middle) {
    // A great tower over the crossing, and only slim turrets at the front.
    const big = width * 0.96, u = cross0 ? (cross0.u0 + cross0.u1) / 2 : nave.u0 + naveLength * (end > 0 ? 0.36 : 0.64)
    belltower(site, p.world(u, vm), p.dir, big, foot, ridge + 13 * k, rng.pick(['spire', 'battlements', 'pyramid'] as const), big * 2.3 * k)
    for (const v of [nave.v0, nave.v1]) spindle(site, p.world(front - end * 0.9, v), 1.5, foot, high + 3 * k, 5.5 * k)
  } else if (cross0) {
    // Slender flèche over the crossing.
    const at = p.world((cross0.u0 + cross0.u1) / 2, vm), f = circle(at, 1.5, 8)
    brush.base(s.cover).prism(f, ridge - 2.5, ridge + 2, shade(s.roof, 0.9), {})
    cone(site, f, ridge + 2, ridge + 12 * k, 0.3)
  }
  if (length > 40) ring.forEach((a, i) => {
    const prev = box(ring, i - 1), next = box(ring, i + 1)
    if (cross(unit(sub(a, prev)), unit(sub(next, a))) > 0.4 && Math.min(clear[i]!, clear[(i + ring.length - 1) % ring.length]!) > 3) pinnacle(site, lerp(a, add(a, unit(sub(lerp(prev, next, 0.5), a))), 0.9), p.dir, 1.3, floor, eave - floor + 1.5, 3.4)
  })
}
