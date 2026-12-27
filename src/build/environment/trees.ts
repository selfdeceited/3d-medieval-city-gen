import type { City } from '../../core/city.ts'
import { bounds, dist, lerp, lineDistance, pointInRing, sub, unit, type Pt } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import type { StyleOptions } from '../../core/options.ts'
import { noise2, Rng } from '../../core/random.ts'
import type { TreeBatch, TreeKind } from '../result.ts'
import { greenKind } from './graveyard.ts'
import type { Obstacles } from './obstacles.ts'
import { yardsOf } from './yards.ts'

const LIMIT = 9000, CHUNK = 960, KINDS: readonly TreeKind[] = ['broadleaf', 'conifer', 'bush', 'palm', 'cypress', 'bare', 'giant', 'birch', 'cherry', 'bamboo']

/** Round place that something else has already taken. */
export interface Post { at: Pt; r: number }

/** The tree that grows here instead of an ordinary one. */
function local(kind: TreeKind, at: Pt, { flora }: StyleOptions['environment'], seed: number): TreeKind {
  if (flora === 'mixed' || kind === 'bush') return kind
  const t = new Rng(seed, 81, Math.round(at[0] * 10), Math.round(at[1] * 10)).next()
  if (flora === 'palms') return t < (kind === 'conifer' ? 0.6 : 0.8) ? 'palm' : kind === 'conifer' ? 'broadleaf' : kind
  if (flora === 'cypress') return kind === 'conifer' || t < 0.5 ? 'cypress' : kind
  if (flora === 'pines') return t < 0.8 ? 'conifer' : kind
  if (flora === 'taiga') return kind === 'conifer' ? kind : t < 0.4 ? 'conifer' : t < 0.88 ? 'birch' : kind
  if (flora === 'blossom') return kind === 'conifer' ? (t < 0.35 ? 'bamboo' : kind) : t < 0.38 ? 'cherry' : t < 0.6 ? 'bamboo' : t < 0.72 ? 'conifer' : kind
  return kind === 'broadleaf' && t < 0.85 ? 'bare' : kind
}

interface Tree { kind: TreeKind; at: Pt; size: number }

export function plantTrees(city: City, ground: Ground, o: StyleOptions, obstacles: Obstacles, taken: readonly Post[] = []): TreeBatch[] {
  const density = Math.max(0, Math.min(1, o.environment.trees)), town: Tree[] = [], country: Tree[] = []
  if (density === 0) return []
  const walls = city.walls.map(w => w.ring), inside = (p: Pt) => walls.some(w => pointInRing(p, w)), parks = city.greens
  /** Shrinks the crown to the free space and gives up when it gets too small. */
  const plant = (list: Tree[], kind: TreeKind, at: Pt, size: number): boolean => {
    if (!ground.contains(...at) || ground.slope(...at) > 0.95) return false
    if (taken.some(p => dist(p.at, at) < p.r + 1.5)) return false
    const least = kind === 'bush' ? 1.4 : 3.4
    for (let s = size; ; s *= 0.75) {
      const k = Math.max(s, least)
      if (obstacles.free(at, Math.max(1.6, k * 0.5))) { list.push({ kind: local(kind, at, o.environment, o.seed), at, size: k }); return true }
      if (k === least) return false
    }
  }
  const leafy = (r: Rng, conifers: number): TreeKind => (r.chance(conifers) ? 'conifer' : 'broadleaf')

  city.trees.forEach((at, i) => { const r = new Rng(o.seed, 71, i); plant(town, leafy(r, 0.15), at, r.range(4.5, 8)) })

  parks.forEach((ring, i) => {
    const r = new Rng(o.seed, 72, i), what = greenKind(city, i), b = bounds([ring]), step = 8.5 / Math.sqrt(density)
    for (let x = b.minX; x < b.maxX; x += step) for (let y = b.minY; y < b.maxY; y += step) {
      const p: Pt = [x + r.range(0, step), y + r.range(0, step)], rim = pointInRing(p, ring) ? lineDistance(p, ring, true) : -1, keep = r.next(), size = r.range(5.5, 9), kind = r.chance(0.2) ? 'bush' as const : leafy(r, 0.08)
      // Denser along the edge, with a lawn in the middle.
      const wood = noise2(x / 40, y / 40, o.seed)
      if (rim > 2 && keep < (what === 'cemetery' ? (rim < 9 ? 0.55 : 0.06) : what === 'meadow' ? (rim < 10 ? 0.12 : wood > 0.7 ? 0.3 : 0.012) : rim < 16 ? 0.85 : wood > 0.52 ? 0.6 : 0.1)) plant(town, kind, p, kind === 'bush' ? size * 0.35 : size)
    }
  })

  yardsOf(city, obstacles).forEach((yard, i) => {
    const r = new Rng(o.seed, 73, i), kind = r.chance(0.35) ? 'bush' as const : leafy(r, 0.1)
    if (r.chance(density * 0.75)) plant(town, kind, yard.at, kind === 'bush' ? r.range(1.6, 2.8) : Math.min(r.range(4.5, 8), yard.radius * 1.7))
  })

  const along = (pts: readonly Pt[], step: number, seed: Rng, chance: number, offset: () => number, kind: () => TreeKind) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!, b = pts[i + 1]!, l = dist(a, b), d = unit(sub(b, a))
      for (let s = seed.range(0, step); s < l; s += step) for (const side of [-1, 1]) {
        const q = lerp(a, b, (s + seed.range(-step, step) * 0.25) / l), off = side * offset(), p: Pt = [q[0] - d[1] * off, q[1] + d[0] * off], k = kind(), size = seed.range(4.5, 8), yes = seed.chance(chance)
        if (yes && ground.contains(...p) && !inside(p) && !obstacles.fields.find(p)) plant(country, k, p, k === 'bush' ? size * 0.35 : size)
      }
    }
  }
  city.roads.forEach((road, i) => { const r = new Rng(o.seed, 74, i); along(road.pts, 15, r, density * 0.5, () => road.width / 2 + r.range(3.5, 6), () => (r.chance(0.3) ? 'bush' : 'broadleaf')) })
  city.rivers.forEach((river, i) => { const r = new Rng(o.seed, 75, i); along(river.pts, 10, r, density * 0.55, () => river.width / 2 + (river.canal ? 10 : 3) + r.next() ** 2 * 22, () => (r.chance(0.35) ? 'bush' : 'broadleaf')) })
  city.fields.forEach((ring, i) => {
    const r = new Rng(o.seed, 76, i)
    if (r.chance(density * 0.6)) along([...ring, ring[0]!].slice(r.int(0, ring.length - 1)).slice(0, 2), 9, r, 0.45, () => 1.6, () => (r.chance(0.7) ? 'bush' : 'broadleaf'))
  })

  const e = city.extent, step = Math.max(10.5, Math.sqrt(((e.maxX - e.minX) * (e.maxY - e.minY)) / 30000))
  let n = 0
  for (let x = e.minX; x < e.maxX; x += step) for (let y = e.minY; y < e.maxY; y += step) {
    const r = new Rng(o.seed, 77, n++), p: Pt = [x + r.range(0, step), y + r.range(0, step)]
    // Mountain woods thin out towards the tree line and turn into conifers on the way.
    const up = ground.contains(...p) ? Math.max(0, ground.height(...p) / ground.treeline) : 0
    if (up > 0.6 && new Rng(o.seed, 80, n).next() < (up - 0.6) * 2.5) continue
    const wood = noise2(p[0] / 210, p[1] / 210, o.seed + 5) * 0.75 + noise2(p[0] / 60, p[1] / 60, o.seed + 6) * 0.25, level = 0.78 - density * 0.25
    if (wood < level ? !r.chance(0.02 * density) : !r.chance(0.35 + (wood - level) * 6)) continue
    if (inside(p) || obstacles.fields.find(p) || parks.some(g => pointInRing(p, g))) continue
    // Woods keep their distance from the houses.
    if (wood >= level && obstacles.houseEdges.distance(p, 14) < 14) continue
    const pine = noise2(p[0] / 330, p[1] / 330, o.seed + 9), kind = wood >= level && wood < level + 0.02 && r.chance(0.5) ? 'bush' as const : leafy(r, Math.max(up > 0.25 ? 0.6 + up * 0.4 : 0, wood < level ? 0.12 : pine > 0.55 ? 0.85 : 0.08))
    plant(country, kind, p, kind === 'bush' ? r.range(1.6, 3) : r.range(5, 9))
  }

  const pick = new Rng(o.seed, 78), room = LIMIT - town.length, thin = country.length > room ? country.filter(() => pick.next() < (room / country.length) * 0.98).slice(0, Math.max(0, room)) : country
  const batches = new Map<string, { kind: TreeKind; data: number[] }>(), look = new Rng(o.seed, 79)
  for (const { kind, at, size } of [...town, ...thin].slice(0, LIMIT)) {
    const key = `${KINDS.indexOf(kind)}|${Math.floor(at[0] / CHUNK)}|${Math.floor(at[1] / CHUNK)}`
    let b = batches.get(key)
    if (!b) batches.set(key, (b = { kind, data: [] }))
    b.data.push(at[0], at[1], ground.height(...at) - 0.05, size, look.range(0, Math.PI * 2), look.next())
  }
  return [...batches.values()].map(b => ({ kind: b.kind, data: Float32Array.from(b.data) }))
}
