import type { Building, BuildingRole } from '../../core/city.ts'
import type { HouseEdit } from '../../core/edits.ts'
import { add, cross, dist, dot, lerp, pointInRing, scale, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import { circle, mix, rectangle, rgb, shade, type MaterialId, type Rgb, type V3 } from '../../core/mesh.ts'
import { grown, LOOKS, type Flavour } from '../../core/fantasy.ts'
import type { StyleOptions, Temple } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { block, facade, panel, plan as planPoint, plate, point, walls, type Brush, type Facade } from './brush.ts'
import { hex, type HouseFact } from './house.ts'
import { archOutline, drawArchWindow, drawPortal, drawRose } from './openings.ts'
import { mainAxis, Plan, safeOffset, tidy, type Slot } from './plan.ts'
import { runes } from './enchant.ts'
import { crystal } from '../environment/glow.ts'
import { vault } from '../environment/frame.ts'
import { domedTemple } from './temples.ts'
import { pagodaTemple, staveTemple, tentedTemple } from './timberTemples.ts'
import { drawRidge } from './timber.ts'
import { bend, makeRoof, roofHeight, type Roof, type RoofSpec } from './roof.ts'
import { drawGables, drawParapet, drawRoof, profileAt, TUCK, type RoofLook } from './roofMesh.ts'

export interface LandmarkStyle { stone: Rgb; roof: Rgb; cover: MaterialId; scale: number; wood: Rgb; windows: boolean; seed: number; rubble: Rgb
  temple: Temple
  /** Form of all pointed roofs. */
  tops: 'cone' | 'swept' | 'stepped' | 'dome' | 'pagoda'
  /** Built of wood: roofs are shingled. */
  wooden: boolean
  /** The castle is a stockade. */
  stockade: boolean
  flavour: Flavour
  metal: Rgb
  /** Light of the fairy tale, or null in an ordinary city. */
  light: Rgb | null
  degree: number
}

/** Reddish roofs are clay, the rest slate. */
export const coverFor = (roof: Rgb, wooden: boolean): MaterialId => (wooden ? 'shingle' : roof[0] > roof[2] * 1.35 ? 'tile' : 'slate')

export function landmarkStyle(o: StyleOptions, degree = 0): LandmarkStyle {
  const { kind } = o.fantasy, { temple } = o.landmarks, wooden = o.landmarks.masonry === 'logs' || temple === 'stave', look = LOOKS[kind], much = degree * 0.8, roof = mix(rgb(o.landmarks.roofColour), rgb(look.roof), much), stone = mix(rgb(o.landmarks.stoneColour), rgb(look.stone), much)
  return {
    temple, wooden, stockade: o.landmarks.masonry === 'logs', flavour: kind, degree, light: degree > 0 ? rgb(look.light) : null, metal: degree > 0 ? rgb(look.metal) : [214, 176, 88],
    tops: kind === 'elven' && degree > 0.25 || kind === 'arcane' && degree > 0.5 ? 'swept' : kind === 'dwarven' && degree > 0.45 ? 'stepped' : temple === 'pagoda' ? 'pagoda' : temple === 'domed' || temple === 'minarets' ? 'dome' : 'cone',
    stone, rubble: shade(stone, 0.88), roof, scale: o.landmarks.heightScale * (kind === 'elven' ? 1 + 0.25 * grown(degree, 0.3, 1) : 1),
    cover: coverFor(roof, wooden), wood: [92, 62, 42], windows: o.buildings.windows, seed: o.seed,
  }
}

export interface Site { grand: boolean; kind: Flavour; ring: Ring; clear: number[]; floor: number; low: number; ground: Ground; rng: Rng; s: LandmarkStyle; brush: Brush }

export function drawLandmark(h: Building, ground: Ground, base: LandmarkStyle, brush: Brush, kind: Exclude<BuildingRole, 'house'>, edit: HouseEdit = {}): HouseFact {
  const stone = edit.wallColour ? rgb(edit.wallColour) : base.stone, roof = edit.roofColour ? rgb(edit.roofColour) : base.roof
  const s: LandmarkStyle = { ...base, stone, roof, rubble: shade(stone, 0.88), cover: roof === base.roof ? base.cover : coverFor(roof, base.wooden) }
  const { ring, edges } = tidy(h.ring, h.edges), { min, max } = ground.range(ring)
  const site: Site = { grand: kind !== 'church', kind: s.flavour, ring, clear: edges.map(e => e.clearance), floor: max + 0.5, low: min - 0.6, ground, rng: new Rng(s.seed, h.id, 20), s, brush }
  const foot = safeOffset(ring, i => (site.clear[i]! > 0.9 ? 0.25 : 0)) ?? ring
  brush.base('masonry').prism(foot, site.low, site.floor, shade(s.stone, 0.78), { top: foot !== ring })
  if (kind === 'castle') castle(site)
  else if (s.temple === 'tented') tentedTemple(site, kind === 'cathedral')
  else if (s.temple === 'stave') staveTemple(site, kind === 'cathedral')
  else if (s.temple === 'pagoda') pagodaTemple(site, kind === 'cathedral')
  else if (s.temple !== 'gothic') domedTemple(site, kind === 'cathedral')
  else if (kind === 'cathedral') cathedral(site)
  else church(site)
  wonder(site)
  return { kind, floors: 0, walls: s.wooden ? 'logs' : 'stone', roof: 'gable', cover: s.cover as HouseFact['cover'], wallColour: hex(stone), roofColour: hex(roof), fantasy: s.degree }
}

const box = (ring: Ring, i: number) => ring[(i + ring.length) % ring.length]!

/** Walls with a roof on an own rectangle or outline; returns the roof for further placement. */
export function hall(site: Site, ring: Ring, z0: number, eave: number, spec: RoofSpec, overhang: (i: number) => number, wall = site.s.stone): { roof: Roof; profiles: [number, number][][] } {
  walls(site.brush.base('masonry'), ring, z0, eave, wall, i => (overhang(i) > 0 ? TUCK : 0))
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

function cone(site: Site, ring: Ring, z0: number, z1: number, flare = 0.25): void {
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
  const f = facade(site.ring, i), x = f.len / 2, p = planPoint(f, x, 2)
  drawPortal(site.brush, f, x, site.floor, Math.min(site.floor, site.ground.height(p[0], p[1])), Math.min(width, f.len * 0.4), height, site.s.stone, site.s.wood, pointed)
  return x
}

function church(site: Site): void {
  const { ring, clear, floor, rng, s } = site, axis = mainAxis(ring), p = new Plan(ring, axis), breadth = Math.min(p.u[1] - p.u[0], p.v[1] - p.v[0])
  const eave = floor + (6.5 + Math.min(4, breadth * 0.13)) * s.scale, type = rng.chance(0.75) ? 'gable' : 'hip'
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
  // The tower stands at one end of the axis, inside the walls.
  const side = Math.max(4.6, Math.min(8, breadth * 0.27)), at = towerSpot(site, p, side, dot(facade(ring, door).n, p.dir) >= 0 ? 1 : -1)
  const top = rng.pick(['spire', 'spire', 'pyramid', 'saddle', 'battlements'] as const), ridge = eave + roof.rise
  if (at) belltower(site, at, axis, side, eave - 1, ridge + (top === 'spire' || top === 'pyramid' ? 4 : 6.5) * s.scale, top, side * rng.range(2, 2.7) * s.scale)
}

/** A square inside the outline as far as possible towards one end, near the middle of the breadth. */
export function towerSpot(site: Site, p: Plan, side: number, end: 1 | -1): Pt | null {
  const mid = (p.v[0] + p.v[1]) / 2, w = p.v[1] - p.v[0], r = p.bestBand(side, false, 0.6, mid - w * 0.22, mid + w * 0.22)
  if (r && r.u1 - r.u0 >= side) return p.world(end > 0 ? r.u1 - side / 2 : r.u0 + side / 2, (r.v0 + r.v1) / 2)
  const c = site.ring.reduce((a, b) => add(a, scale(b, 1 / site.ring.length)), [0, 0] as Pt)
  return pointInRing(c, site.ring) ? c : null
}

function cathedral(site: Site): void {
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
  const high = eave + aisles.roof.rise * 0.55 + 8.5 * k, foot = eave - 0.5, ridge = high + width * 0.72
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
  const paired = towers.length === 2 && Math.abs(towers[0]!.u0 - towers[1]!.u0) < 4
  const side = paired ? twin : width * 0.8
  const spots: Slot[] = paired ? towers : [{ u0: front - (end > 0 ? side : 0), u1: front + (end > 0 ? 0 : side), v0: vm - side / 2, v1: vm + side / 2 }]
  const hidden = (q: Pt) => spots.some(t => inSlot(t)(q))
  // The tower swallows the end of the nave, so no gable shows through its front.
  const body = paired ? nave : { ...nave, u0: nave.u0 + (end > 0 ? 0 : 1.5), u1: nave.u1 - (end > 0 ? 1.5 : 0) }
  vaults(body, false, q => hidden(q) || inSlot(cross0)(q))
  if (cross0) vaults(cross0, true, q => inSlot(nave)(q))
  spots.forEach((t, i) => belltower(site, p.world((t.u0 + t.u1) / 2, (t.v0 + t.v1) / 2), p.dir, side, foot, ridge + (paired ? 6 - i * 1.5 : 9) * k, 'spire', side * (paired ? 2.8 : 2.6) * k))
  if (cross0) {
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

function castle(site: Site): void {
  const { ring, clear, floor, rng, s, brush } = site, k = s.scale, m = brush.base('masonry')
  const p = new Plan(ring, mainAxis(ring)), deck = floor + 10.5 * k, trim = shade(s.stone, 1.05)
  // Lower ward: the whole outline, walled and paved on top.
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), floor, deck, s.stone))
  terrace(brush, battlements(brush, ring, deck, s.stone, { wall: 1.1, merlon: 0.9, thickness: 0.7, pitch: 2.3, stakes: s.stockade }), deck + 0.05, mix(s.stone, [150, 140, 120], 0.35))
  const gate = frontEdge(site, p.dir), gx = entrance(site, gate, 3.6, 5.4)
  ring.forEach((_, i) => {
    const f = facade(ring, i), n = Math.floor(f.len / 6)
    if (clear[i]! < 1.6) return
    panel(brush.detail('masonry'), f, 0, f.len, deck - 0.5, deck - 0.15, 0.08, trim)
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) * f.len) / n
      if (i !== gate || Math.abs(x - gx) > 3.6) slit(site, f, x, floor + 2.6 * k)
      if (s.windows && f.len > 9) drawArchWindow(brush, f, x, floor + 6 * k, 1, 2.3, s.stone, rng, false)
    }
  })

  // Round turrets on the outward corners, never two in one place.
  const used: Pt[] = []
  ring.forEach((a, i) => {
    const prev = box(ring, i - 1), next = box(ring, i + 1), turn = cross(unit(sub(a, prev)), unit(sub(next, a)))
    const r = 2.9 + rng.next() * 0.9, hat = rng.chance(0.55), extra = rng.range(4.5, 7.5) * k
    if (turn < 0.35 || used.some(q => dist(q, a) < 11) || Math.min(clear[i]!, clear[(i + ring.length - 1) % ring.length]!) < 3) return
    used.push(a)
    const at = add(a, scale(unit(add(unit(sub(prev, a)), unit(sub(next, a)))), r * 0.45))
    turret(site, at, r, Math.min(site.low, site.ground.height(a[0], a[1]) - 2), deck + extra, hat)
  })

  // Great keep where the outline is widest, then roofed halls in what is left.
  const taken: Slot[] = [], breadth = Math.min(p.v[1] - p.v[0], p.u[1] - p.u[0]), size = Math.max(9, Math.min(17, breadth * 0.27))
  const clearOf = (t: Slot, gap: number) => taken.every(q => t.u0 > q.u1 + gap || t.u1 < q.u0 - gap || t.v0 > q.v1 + gap || t.v1 < q.v0 - gap)
  const um = (p.u[0] + p.u[1]) / 2, vm = (p.v[0] + p.v[1]) / 2, du = (p.u[1] - p.u[0]) * 0.28, dv = (p.v[1] - p.v[0]) * 0.28
  const yard = p.bestBand(size, false, 3, vm - dv, vm + dv)
  if (yard && yard.u1 - yard.u0 >= size) {
    const c = Math.max(yard.u0 + size * 0.6, Math.min(yard.u1 - size * 0.6, um + rng.range(-0.5, 0.5) * du)), half = Math.min(size * 0.6, (yard.u1 - yard.u0) / 2)
    const slot: Slot = { ...yard, u0: c - half, u1: c + half }
    taken.push(slot)
    keep(site, p, slot, deck, deck + 21 * k)
  }
  for (let round = 0; round < 5; round++) {
    let best: Slot | null = null, area = 75
    for (const across of [false, true]) for (const w of [11, 9, 7.5]) for (let i = 0; i <= 16; i++) {
      const [lo, hi] = across ? p.u : p.v, mid = lo + ((hi - lo) * i) / 16, r = p.band(mid, w, across, 2.4)
      if (!r) continue
      // Cut the band where a volume already stands and keep the longest rest.
      let runs: [number, number][] = [r]
      for (const q of taken) {
        const [a0, a1, b0, b1] = across ? [q.u0, q.u1, q.v0, q.v1] : [q.v0, q.v1, q.u0, q.u1]
        if (mid - w / 2 > a1 + 2.5 || mid + w / 2 < a0 - 2.5) continue
        runs = runs.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, b0 - 2.5)], [Math.max(a, b1 + 2.5), b]]).filter(([a, b]) => b > a)
      }
      for (const [a, b0] of runs) {
        const b = Math.min(b0, a + w * 2.6), slot: Slot = across ? { u0: mid - w / 2, u1: mid + w / 2, v0: a, v1: b } : { u0: a, u1: b, v0: mid - w / 2, v1: mid + w / 2 }
        if (b - a > w * 1.15 && (b - a) * w > area && clearOf(slot, 2.4)) { area = (b - a) * w; best = slot }
      }
    }
    if (!best) break
    taken.push(best)
    const r = p.rect(best), eave = deck + [8, 6.2, 5.4, 4.6, 4][round]! * k
    hall(site, r, deck, eave, { type: round % 2 ? 'hip' : 'gable', slope: 1.35, maxRise: 9 }, () => 0.4, round >= 2 ? s.rubble : s.stone)
    r.forEach((_, i) => {
      const f = facade(r, i), n = Math.floor(f.len / 3.4)
      if (s.windows) for (let j = 0; j < n; j++) drawArchWindow(brush, f, ((j + 0.5) * f.len) / n, deck + 1.6, 1.15, (eave - deck) * 0.55, s.stone, rng, round === 0)
    })
  }
}

function slit(site: Site, f: Facade, x: number, z: number): void {
  panel(site.brush.detail('masonry'), f, x - 0.32, x + 0.32, z - 0.2, z + 1.9, 0.05, shade(site.s.stone, 1.08))
  panel(site.brush.detail('planks'), f, x - 0.1, x + 0.1, z, z + 1.7, 0.08, [36, 34, 34])
}

/** Corbelled fighting platform: the top is wider than the shaft. */
function crown(site: Site, ring: Ring, z: number, out: number, wall: number, pitch: number): void {
  const { brush, s } = site, wide = safeOffset(ring, () => out) ?? ring, m = brush.base('masonry'), c = shade(s.stone, 1.03)
  ring.forEach((a, i) => {
    const b = box(ring, i + 1), p = wide[i]!, q = box(wide, i + 1)
    m.polygon([[a[0], a[1], z - out * 1.6], [b[0], b[1], z - out * 1.6], [q[0], q[1], z], [p[0], p[1], z]], shade(s.stone, 0.86))
  })
  terrace(brush, battlements(brush, wide, z, c, { wall, merlon: 0.85, thickness: 0.5, pitch }), z + 0.25, shade(s.stone, 0.82))
}

export function turret(site: Site, at: Pt, r: number, z0: number, z1: number, hat: boolean): void {
  const { brush, s } = site, ring = circle(at, r, 14), m = brush.base('masonry')
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  crown(site, ring, z1, 0.5, 0.9, 1.45)
  for (let i = 0; i < 14; i += 3) { const f = facade(ring, i); slit(site, f, f.len / 2, z1 - 4.2) }
  if (hat) cone(site, circle(at, r * 0.86, 14), z1 + 1.9, z1 + 1.9 + r * 2.5, 0.25)
  if (hat) circle(at, r * 0.8, 14).forEach((a, i, all) => m.wall(a, box(all, i + 1), z1, z1 + 2, shade(s.stone, 0.92)))
}

function keep(site: Site, p: Plan, slot: Slot, z0: number, z1: number): void {
  const { brush, s, rng } = site, ring = p.rect(slot), m = brush.base('masonry')
  ring.forEach((a, i) => m.wall(a, box(ring, i + 1), z0, z1, s.stone))
  band(brush, ring, z0, 1.2, 0.35, shade(s.stone, 0.9))
  crown(site, ring, z1, 0.7, 1.1, 2)
  ring.forEach((a, i) => {
    const f = facade(ring, i), n = Math.max(2, Math.round(f.len / 4.4))
    // Shallow pilasters give the big walls relief.
    for (let j = 1; j < n; j++) block(m, f, (j * f.len) / n - 0.5, (j * f.len) / n + 0.5, z0, z1 - 1.8, 0.35, shade(s.stone, 1.03))
    if (s.windows) for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) * f.len) / n
      drawArchWindow(brush, f, x, z0 + (z1 - z0) * 0.3, 1.1, 2.6, s.stone, rng, false)
      drawArchWindow(brush, f, x, z0 + (z1 - z0) * 0.6, 1.3, 3.2, s.stone, rng, false)
    }
    const r = 1.9, hat = add(a, [0, 0])
    const shaft = circle(hat, r, 12)
    shaft.forEach((q, j) => m.wall(q, box(shaft, j + 1), z0, z1 + 3.4, shade(s.stone, 1.02)))
    cone(site, shaft, z1 + 3.4, z1 + 3.4 + r * 3.4, 0.35)
  })
  // Roofed lodge on the platform.
  const inner = safeOffset(ring, () => -2.6)
  if (inner) hall(site, inner, z1, z1 + 2.6, { type: 'hip', slope: 1.3, maxRise: 6 }, () => 0.35)
}

