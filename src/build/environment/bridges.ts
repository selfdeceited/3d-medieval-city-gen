import type { Bridge, City } from '../../core/city.ts'
import { armsOf } from '../../core/arms.ts'
import { bridgeKinds, type BridgeKind } from '../../core/bridges.ts'
import { centroid, dot, scale, signedArea, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { BED_LEVEL, WATER_LEVEL, type Ground } from '../../core/ground.ts'
import { mix, rgb, shade, type MeshBuffer, type MeshSink, type V3 } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { Brush } from '../buildings/brush.ts'
import { NO_CUSTOMS } from '../buildings/customs.ts'
import { drawHouse, houseStyle } from '../buildings/house.ts'
import { Frame } from './frame.ts'
import { TIMBER, TIMBER_DARK, stoneColours } from './palette.ts'
import { ropeBridge, timberBridge } from './timberBridges.ts'
import { onLand, Track } from './track.ts'

export function buildBridges(city: City, ground: Ground, o: StyleOptions, sink: MeshSink, own?: Readonly<Record<string, BridgeKind>>): void {
  const kinds = bridgeKinds(city, o, own)
  for (const [i, b] of city.bridges.entries()) {
    if (!b.path.every(p => ground.contains(...p))) continue
    if (b.kind === 'draw') continue
    const kind = kinds[i]!
    if (kind === 'rope') ropeBridge(b, ground, o, sink); else if (kind === 'wood' || kind === 'covered' || kind === 'arched') timberBridge(b, kind, ground, o, sink); else stoneBridge(city, b, kind, ground, o, sink, i)
  }
}

/** A bridge this high above the ground is a viaduct. */
const TALL = 5.5

function stoneBridge(city: City, b: Bridge, kind: 'stone' | 'brick' | 'shops', ground: Ground, o: StyleOptions, sink: MeshSink, no: number): void {
  const t = new Track(onLand(b.path, ground)), L = t.length, mid = t.point(L / 2), bare = stoneColours(o), red = mix(rgb(o.buildings.brickColours[0]!), [214, 176, 142], 0.4), c = kind === 'brick' ? { ...bare, stone: red, base: shade(red, 0.82) } : bare
  const stone = sink.get(kind === 'brick' ? 'brick' : 'masonry', 'base', mid), trim = sink.get('masonry', 'detail', mid), paving = sink.get('paving', 'base', mid)
  const half = b.width / 2, edge = half + 0.55, bed = BED_LEVEL - 0.6, TAIL = 2.5, PIER = 2.4
  const z0 = ground.height(...t.point(0)) + 0.05, z1 = ground.height(...t.point(L)) + 0.05
  // Over a ravine it stands on tall pillars, and its deck is nearly level.
  const below = (s: number) => Math.max(WATER_LEVEL, ground.height(...t.point(s))), straight = (s: number) => z0 + ((z1 - z0) * s) / L, spans = Array.from({ length: Math.ceil(L) + 1 }, (_, i) => Math.min(L, i)), drop = Math.max(...spans.map(s => straight(s) - below(s))), tall = drop > TALL, rise = tall ? Math.min(0.9, L * 0.012) : Math.min(2.8, L * 0.052)
  const deck = (s: number) => {
    if (s < 0) return z0 + s * 0.14
    if (s > L) return z1 - (s - L) * 0.14
    const u = s / L
    return z0 + (z1 - z0) * u + rise * 4 * u * (1 - u)
  }

  let wetA = L / 2, wetB = L / 2
  for (let s = 0; s <= L; s += 0.5) if (tall ? straight(s) - below(s) > 2.6 : ground.height(...t.point(s)) < WATER_LEVEL) { wetA = Math.min(wetA, s); wetB = Math.max(wetB, s) }
  const count = Math.max(1, Math.round((wetB - wetA) / (tall ? Math.max(9, Math.min(15, 5 + drop * 0.6)) : 13))), open = (wetB - wetA - (count - 1) * PIER) / count
  const arches = Array.from({ length: open > 2 ? count : 0 }, (_, i) => ({ a: wetA + i * (open + PIER), b: wetA + i * (open + PIER) + open }))
  const spring = tall ? Math.min(...arches.flatMap(k => [straight(k.a), straight(k.b)])) - 1.1 - open / 2 : WATER_LEVEL - 0.3
  /** Where the masonry begins below the ground or the water. */
  const foot = (s: number) => (tall ? Math.min(...[-edge, edge].map(l => ground.height(...t.point(s, l)))) - 0.9 : bed)
  const soffit = (s: number, k: { a: number; b: number }) => {
    const u = ((s - k.a) / (k.b - k.a)) * 2 - 1, crown = deck((k.a + k.b) / 2) - 0.8
    return Math.min(deck(s) - 0.5, spring + Math.max(0.4, crown - spring) * Math.sqrt(Math.max(0, 1 - u * u)))
  }

  const stops = new Set<number>([-TAIL, L + TAIL, ...t.corners()])
  for (let s = 0; s < L; s += 1.6) stops.add(s)
  for (const k of arches) for (let i = 0; i <= 10; i++) stops.add((k.a + k.b) / 2 - ((k.b - k.a) / 2) * Math.cos((Math.PI * i) / 10))
  const line = [...stops].sort((p, q) => p - q).filter((s, i, all) => i === 0 || s - all[i - 1]! > 0.02 || t.corners().includes(s))
  const v = (s: number, left: number, z: number): V3 => [...t.point(s, left), z]
  const strip = (buf: MeshBuffer, s: number, e: number, la: number, lb: number, za: (s: number) => number, zb: (s: number) => number, colour: typeof c.stone) =>
    buf.quad(v(s, la, za(s)), v(e, la, za(e)), v(e, lb, zb(e)), v(s, lb, zb(s)), colour)
  const rail = (s: number) => deck(s) + 1
  for (let i = 0; i + 1 < line.length; i++) {
    const s = line[i]!, e = line[i + 1]!, m = (s + e) / 2, k = arches.find(a => m > a.a && m < a.b)
    const low = k ? (x: number) => Math.max(foot(x), soffit(x, k)) : foot
    strip(paving, s, e, -half, half, deck, deck, shade(bare.stone, 1.02))
    // Right side seen from the right, left side mirrored.
    strip(stone, s, e, -edge, -edge, low, rail, c.stone); strip(stone, e, s, edge, edge, low, rail, c.stone)
    strip(stone, s, e, -edge, -half, rail, rail, c.trim); strip(stone, s, e, half, edge, rail, rail, c.trim)
    strip(stone, s, e, -half, -half, rail, deck, c.stone); strip(stone, e, s, half, half, rail, deck, c.stone)
    if (k) {
      strip(stone, s, e, edge, -edge, low, low, shade(c.stone, 0.8))
      const band = (x: number) => low(x) + 0.5
      strip(trim, s, e, -edge - 0.08, -edge - 0.08, low, band, c.trim); strip(trim, e, s, edge + 0.08, edge + 0.08, low, band, c.trim)
    }
    const cord = (x: number) => deck(x) - 0.1, over = (x: number) => deck(x) + 0.12
    strip(trim, s, e, -edge - 0.14, -edge - 0.14, cord, over, c.trim); strip(trim, e, s, edge + 0.14, edge + 0.14, cord, over, c.trim)
    strip(trim, s, e, -edge - 0.14, -edge, over, over, c.trim); strip(trim, s, e, edge, edge + 0.14, over, over, c.trim)
  }
  for (const { a, b: e } of arches) {
    const [p, q] = [foot(a), foot(e)]
    if (p < spring) stone.quad(v(a, edge, p), v(a, edge, spring), v(a, -edge, spring), v(a, -edge, p), c.base)
    if (q < spring) stone.quad(v(e, edge, q), v(e, -edge, q), v(e, -edge, spring), v(e, edge, spring), c.base)
  }
  arches.slice(1).forEach((k, i) => {
    const m = (arches[i]!.b + k.a) / 2
    // On dry ground nothing has to part the water.
    if (ground.height(...t.point(m)) > WATER_LEVEL) return
    const z = Math.max(0.1, Math.min(deck(m) - 1.4, 0.9)), [p, q] = [t.point(m, 1), t.point(m, -1)], across = unit(sub(q, p))
    sink.piers.push({ from: t.point(m, edge + 2), to: t.point(m, -edge - 2), half: PIER / 2 })
    for (const side of [-1, 1]) {
      const f = new Frame(t.point(m), scale(across, -side)), ring = [f.pt(edge - 0.3, -PIER / 2), f.pt(edge + 2, 0), f.pt(edge - 0.3, PIER / 2)]
      stone.prism(ring, bed, z, c.base, {})
      const tip = f.p(edge - 0.3, 0, z + 1.1), [u, v, w] = ring.map(([x, y]): V3 => [x, y, z]) as [V3, V3, V3]
      stone.polygon([u, v, tip], c.trim); stone.polygon([v, w, tip], c.trim)
    }
  })
  for (const s of [-TAIL + 0.4, L + TAIL - 0.4]) for (const side of [-1, 1]) {
    const p = t.point(s, side * (half + 0.28)), z = ground.height(...p)
    stone.box(p, t.dir(s), 1, 1, z - 1, Math.max(z, deck(s)) + 1.45, c.stone)
    trim.box(p, t.dir(s), 1.25, 1.25, Math.max(z, deck(s)) + 1.4, Math.max(z, deck(s)) + 1.62, c.trim, { top: true, bottom: true })
  }
  if (kind === 'shops') drawShops(t, half, deck, s => { const k = arches.find(a => s > a.a && s < a.b); return k ? soffit(s, k) : -Infinity }, city, o, sink, no)
}

/** Trades that pay for a place where everybody passes. */
const KEEPERS = ['bakery', 'butcher', 'grocer', 'tailor', 'apothecary', 'grocer', 'tailor'] as const
const IDS = 97_000

/** Two rows of houses over the parapets, built as every other house with a shop in the town. They hang out over the water on struts and leave the carts their way. */
function drawShops(t: Track, half: number, deck: (s: number) => number, under: (s: number) => number, city: City, o: StyleOptions, sink: MeshSink, no: number): void {
  const L = t.length, mid = t.point(L / 2), OUT = half + 3.9, IN = half - 0.5, rng = new Rng(o.seed, 8103, no), from = Math.min(3, L * 0.12), long = L - from * 2, wood = sink.get('timber', 'base', mid)
  const n = Math.max(2, Math.round(long / 5.4)), each = long / n, open = long > 34 ? Math.floor(n / 2) : -1, v = (s: number, left: number, z: number): V3 => [...t.point(s, left), z]
  const most = Math.max(1, Math.min(3, Math.round(o.buildings.maxFloors))), least = Math.min(most, 2), style = houseStyle({ ...o, buildings: { ...o.buildings, ...NO_CUSTOMS, balconies: 0 } }, each * (OUT - IN), 0, armsOf(city))
  let last = ''
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const floors = rng.int(least, most), use = rng.pick(KEEPERS.filter(k => k !== last)), slim = [rng.range(0, 0.5), rng.range(0, 0.5)] as const
    // One place in the middle stays open for the view.
    if (i === open) continue
    last = use
    const a = from + i * each, e = a + each, near = side * IN, out = side * (OUT - slim[0]), [x, y] = side > 0 ? [a, e] : [e, a], low = Math.min(deck(a), deck(e)) - 0.45
    // The first wall stands along the way, the third over the water.
    const ring: Ring = [t.point(x, near), t.point(y, near), t.point(y, out), t.point(x, out)], alone = (k: number) => k < 0 || k >= n || k === open, [before, after] = side > 0 ? [alone(i - 1), alone(i + 1)] : [alone(i + 1), alone(i - 1)]
    const edges = [{ clearance: 2 * IN, open: 1, street: true as const }, { clearance: after ? 4 : 0, open: after ? 1 : 0 }, { clearance: 12, open: 1 }, { clearance: before ? 4 : 0, open: before ? 1 : 0 }]
    const p = t.point(a), d = sub(t.point(e), p), run = dot(d, d), land = (q: Pt): number => deck(a + each * Math.max(0, Math.min(1, dot(sub(q, p), d) / run))), heights = (r: readonly Pt[]) => r.map(land)
    drawHouse({ id: IDS + no * 200 + i * 2 + (side > 0 ? 1 : 0), ring, edges, area: signedArea(ring), centre: centroid(ring), role: 'house', district: 0, centrality: 0.8 }, { height: (q, w) => land([q, w]), range: r => ({ min: Math.min(...heights(r)), max: Math.max(...heights(r)) }) }, style, new Brush(sink, mid), use, { floors })
    wood.quad(v(y, out, low), v(x, out, low), v(x, near, low), v(y, near, low), TIMBER_DARK)
    for (const s of [a + 0.25, (a + e) / 2, e - 0.25]) { wood.beam(v(s, side * (half + 0.5), Math.max(low - 2, Math.min(low - 0.3, under(s) + 0.2))), v(s, out - side * 0.3, low - 0.08), 0.24, 0.26, TIMBER); wood.beam(v(s, side * (half + 0.3), low - 0.12), v(s, out + side * 0.12, low - 0.12), 0.22, 0.24, TIMBER) }
  }
}

export const bridgeEnds = (b: Bridge, ground: Ground): readonly [Pt, Pt] => { const p = onLand(b.path, ground); return [p[0]!, p.at(-1)!] }
