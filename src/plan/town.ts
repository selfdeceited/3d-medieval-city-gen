import { add, dist, lerp, lineDistance, scale, unit, type Pt, type Ring } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { marketArea, riverGap, type Anchors } from './anchors.ts'
import { hectares, type Brief } from './brief.ts'
import { blur, contours, travel } from './field.ts'
import { areaOf, band, common, crossings, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, simplify, stretches, walkLine, type Shape } from './poly.ts'
import type { Road } from './roads.ts'
import { SETBACK, type Site } from './site.ts'

export interface Gate { at: Pt; /** Unit vector out of the town. */ out: Pt; road: number }
export interface Wall { line: Pt[]; shore: boolean }
export interface Town {
  /** Built-up area of every stage, the oldest first. The last one is the town now. */
  stages: Shape[]
  castle: Ring | null
  market: Ring
  walls: Wall[]
  towers: Pt[]
  gates: Gate[]
  /** Streets on the line of former walls and what is left of those walls. */
  rings: Pt[][]
  remains: Pt[][]
  suburbs: Shape[]
}

/** The town spreads from the market, the harbour and the castle as far as people walk: faster along roads, slower uphill. */
function spread(site: Site, { market, castle, harbour }: Anchors, roads: readonly Road[], seed: number, stage: number): Float32Array {
  const { grid: g, height, sea, R } = site, paved = new Uint8Array(g.size)
  for (const r of roads) for (const p of walkLine(r.line, g.cell * 0.5)) paved[g.near(p)] = 1
  // Every stage leans to some side: better soil, a landlord who sold his fields, or just a habit.
  const r = new Rng(seed, 9, stage), lean = r.range(0, Math.PI * 2), pull = r.range(0.25, 0.55), lx = Math.cos(lean), ly = Math.sin(lean)
  const rough = g.make((x, y) => { const u = x - market[0], v = y - market[1], l = Math.hypot(u, v) + 0.2 * R; return (0.75 + 0.55 * noise2(x / (R * 0.5) + 9, y / (R * 0.5) + 9, seed * 5 + 1)) * (1 - (pull * (u * lx + v * ly)) / l) })
  const sources: [number, number][] = [[g.near(market), 0]]
  if (harbour) sources.push([g.near(add(harbour.at, scale(harbour.out, -14))), 0.35 * dist(harbour.at, market)])
  if (castle) sources.push([g.near(castle.at), 0.5 * dist(castle.at, market)])
  return travel(g, sources, (a, b, l) => {
    if (sea[b]! < 0) return Infinity
    const road = paved[a] && paved[b]
    if (height[b]! < 0 && !road) return l * 9
    return l * rough[b]! * (road ? 0.8 : 1) * Math.min(9, 1 + ((height[b]! - height[a]!) / l / 0.2) ** 2)
  }).cost
}

export function buildTown(site: Site, anchors: Anchors, roads: readonly Road[], brief: Brief): Town {
  const { grid: g, R, sea, firm, river } = site, { market: heart } = anchors
  const dry = g.make((_x, _y, k) => (sea[k]! > 0 && (!river || site.height[k]! > 0) ? 1 : 0))
  const riverBand = river ? band(river.line, river.width + 2 * SETBACK) : [], castle = anchors.castle && castleRing(site, anchors.castle, brief.seed)
  const target = hectares(brief.population) * 1e4, outside = brief.walls !== 'none' && brief.population >= 1500 ? 0.09 : 0

  /** Outline of what lies within `limit` of the middle, on a field already smoothed for a town of this size. */
  const outline = (soft: Float32Array, limit: number, scaleBy: number): Shape => {
    const s = contours(g, soft, -limit)
    // People build walls in straight runs, so the outline has long sides.
    let shape = common(s.map(q => simplify(q, 0.035 * scaleBy, true)).filter(q => q.length > 2), firm)
    shape = pieces(shape).filter(p => inShape(heart, p)).map(p => [p[0]!])[0] ?? []
    // What lies behind the town, cut off by water, belongs to it as well.
    const behind = pieces(cut(firm, join(shape, riverBand))).filter(p => areaOf(p) < 0.08 * Math.PI * scaleBy ** 2 && !p.some(q => q.some(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) > g.half - 3 * g.cell)))
    if (behind.length) shape = tidy(grow(grow(join(shape, ...behind), 0.6), -0.6))
    if (!river) return shape
    // A few houses across the river are a bridgehead, not a part of the town.
    const banks = pieces(cut(shape, riverBand)), all = banks.reduce((a, b) => a + areaOf(b), 0), small = banks.filter(b => areaOf(b) < 0.14 * all && !inShape(heart, b))
    if (!small.length) return shape
    const kept = banks.filter(b => !small.includes(b))
    return kept.length > 1 ? cut(shape, join(...small)) : kept[0] ?? shape
  }
  /** A road that leaves the town only for a moment stays inside. */
  const hold = (s: Shape): Shape => {
    let out = s
    for (const { line } of roads) {
      const pts = walkLine(line, 5), away = pts.map(p => !inShape(p, s))
      for (let i = 1; i < pts.length; i++) {
        if (!away[i] || away[i - 1]) continue
        let k = i
        while (k < pts.length && away[k]) k++
        if (k < pts.length && (k - i) * 5 < 0.3 * R) out = join(out, common(band(pts.slice(i - 1, k + 1), 60, true), firm))
        i = k
      }
    }
    return out === s ? s : tidy(out)
  }
  const solid = (s: Shape) => areaOf(cut(s, riverBand))
  /** Finds how far the town reaches when it covers this many square metres. */
  const cover = (area: number, stage: number): Shape => {
    const reach = spread(site, anchors, roads, brief.seed, stage)
    const size = Math.sqrt(area / Math.PI)
    // Far places count as equally far, or one unreachable corner would bend the outline.
    const cap = 2.6 * size, soft = blur(g, reach.map(t => -Math.min(t, cap)), dry, 0.16 * size, -cap)
    let low = 0, high = cap, best: Shape = []
    for (let i = 0; i < 13; i++) { const mid = (low + high) / 2, s = outline(soft, mid, size), a = solid(s); best = s; if (Math.abs(a - area) < 0.02 * area) break; if (a > area) high = mid; else low = mid }
    return best
  }
  const shares = [[1], [0.36, 1], [0.17, 0.48, 1]][brief.epochs - 1]!
  const now = hold(cover(target * (1 - outside), 0)), withCastle = castle && inShape(anchors.castle!.at, join(now, grown(castle, 30))) && areaOf(common(now, [castle])) > 0.15 * areaOf([castle]) ? tidy(join(now, [castle])) : now
  const stages = shares.map((s, i) => (i === shares.length - 1 ? withCastle : tidy(common(cover(target * s, shares.length - 1 - i), withCastle)))).filter(s => s.length)
  const market = marketRing(site, heart, roads, brief)

  const walls: Wall[] = [], gates: Gate[] = [], towers: Pt[] = [], rings: Pt[][] = [], remains: Pt[][] = []
  const onShore = (p: Pt) => g.read(sea, p) < g.read(site.cliff, p) * 17 + SETBACK + 6 || riverGap(site, p) < SETBACK + 6, inRiver = (p: Pt) => riverGap(site, p) < 4, atCastle = (p: Pt) => !!castle && (lineDistance(p, castle, true) < 3 || inShape(p, [castle]))
  /** The wall goes on over the bank, so that nobody walks around its end. */
  const toWater = (p: Pt): Pt[] => {
    const field = river ? site.bank : sea, d = 8, v = (x: number, y: number) => g.read(field, [p[0] + x, p[1] + y]), gap = v(0, 0)
    if (gap > 60 || atCastle(p)) return []
    const to = unit([v(-d, 0) - v(d, 0), v(0, -d) - v(0, d)])
    for (let t = 0; t < 70; t += 2) if (g.read(field, add(p, scale(to, t))) < 0) return [add(p, scale(to, t))]
    return []
  }
  if (brief.walls !== 'none') {
    const ring = withCastle[0] ?? []
    for (const shore of [false, true]) if (!shore || brief.walls === 'full') for (const line of stretches(ring, p => onShore(p) === shore && !inRiver(p) && !atCastle(p), true)) if (lengthOf(line) > 12) walls.push({ line: shore ? line : [...toWater(line[0]!), ...line, ...toWater(line.at(-1)!)], shore })
    roads.forEach((road, i) => {
      if (road.kind === 'ring' || road.kind === 'street') return
      for (const h of crossings(road.line, ring, true)) {
        // An open quay needs no gate, a bridge does.
        if (atCastle(h.at) || (road.kind === 'harbour' && onShore(h.at) && brief.walls !== 'full')) continue
        const a = road.line[Math.floor(h.a)]!, b = road.line[Math.floor(h.a) + 1]!, d = unit([a[0] - b[0], a[1] - b[1]]), out = inShape(add(h.at, scale(d, 4)), withCastle) ? scale(d, -1) : d
        if (!gates.some(o => dist(o.at, h.at) < 45)) gates.push({ at: h.at, out, road: i })
      }
    })
    const round = walls.reduce((s, w) => s + lengthOf(w.line), 0), step = brief.population > 25000 ? 80 : round > 3000 ? 62 : 46
    for (const w of walls) for (let i = 1; i < w.line.length; i++) for (const p of walkLine([w.line[i - 1]!, w.line[i]!], w.shore ? step * 1.7 : step)) if (!towers.some(t => dist(t, p) < step * 0.45) && !gates.some(o => dist(o.at, p) < 18)) towers.push(p)
    // The former wall became a street. Where it meets the new one, or the shore, there was nothing to rebuild.
    for (const [i, s] of stages.slice(0, -1).entries()) for (const line of stretches(s[0]!, p => !onShore(p) && riverGap(site, p) > SETBACK + 3 && !atCastle(p) && edgeDistance(p, withCastle) > 45 && lineDistance(p, market, true) > 14 && !rings.some(o => lineDistance(p, o) < 40), true)) {
      const l = lengthOf(line)
      if (l < Math.min(110, 0.4 * R)) continue
      rings.push(line)
      const rr = new Rng(brief.seed, 4, i, rings.length), pts = walkLine(line, 6), size = Math.floor(Math.min(0.35, rr.range(70, 150) / l) * pts.length), from = rr.int(0, pts.length - size - 1), part = pts.slice(from, from + size + 1)
      // Its stones stand on the inner side of the street.
      if (part.length > 5) remains.push(simplify(part.map((p, k): Pt => { const q = pts[from + k + 1] ?? p, o = pts[from + k - 1] ?? p, n = unit([o[1] - q[1], q[0] - o[0]]); return add(p, scale(n, inShape(add(p, scale(n, 8)), s) ? 8 : -8)) }), 0.4))
    }
  }
  return { stages, castle, market, walls, towers, gates, rings, remains, suburbs: outside ? suburbs(site, withCastle, gates, roads, target - solid(withCastle)) : [] }
}

const grown = (ring: Ring, by: number): Shape => [ring.map((p): Pt => { const c = ring.reduce((s, q): Pt => [s[0] + q[0] / ring.length, s[1] + q[1] / ring.length], [0, 0] as Pt); return add(p, scale(unit([p[0] - c[0], p[1] - c[1]]), by)) })]
/** Only the outer ring of the largest piece. */
const tidy = (s: Shape): Shape => { const p = pieces(s).sort((a, b) => areaOf(b) - areaOf(a))[0]; return p ? [p[0]!] : [] }

function castleRing(site: Site, { at, radius }: NonNullable<Anchors['castle']>, seed: number): Ring {
  const r = new Rng(seed, 5), n = r.int(5, 7), turn = r.range(0, 6), long = r.range(1, 1.35), axis = r.range(0, 6), c = Math.cos(axis), s = Math.sin(axis)
  const ring = Array.from({ length: n }, (_, i): Pt => { const a = turn + ((i + r.range(-0.22, 0.22)) / n) * Math.PI * 2, u = Math.cos(a) * radius * long, v = (Math.sin(a) * radius) / long; return add(at, [u * c - v * s, u * s + v * c]) })
  const dry = tidy(cut(common([ring], site.firm), site.river ? band(site.river.line, site.river.width + 2 * SETBACK) : []))
  return dry[0] ? simplify(dry[0], 3, true) : ring
}

/** A square of slightly uneven sides along the main road, or a wide market street. */
function marketRing(site: Site, at: Pt, roads: readonly Road[], brief: Brief): Ring {
  const r = new Rng(brief.seed, 6), size = marketArea(brief.population), main = roads.find(o => dist(o.line.at(-1)!, at) < 1), back = main ? walkLine(main.line, 5).at(-9) ?? main.line[0]! : add(at, [1, 0])
  const long = r.chance(0.28) ? r.range(2.6, 3.8) : r.range(1, 1.7), d = unit([back[0] - at[0], back[1] - at[1]]), n: Pt = [-d[1], d[0]]
  for (let k = 1; ; k *= 0.88) {
    const a = (Math.sqrt(size * long) / 2) * k, b = (Math.sqrt(size / long) / 2) * k, rr = new Rng(brief.seed, 7), wob = () => rr.range(0.86, 1.12)
    const ring = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): Pt => add(at, add(scale(d, x * a * wob()), scale(n, y * b * wob()))))
    if (k < 0.3 || ring.every((p, i) => { const q = lerp(p, ring[(i + 1) % 4]!, 0.5); return [p, q].every(o => site.grid.read(site.sea, o) > SETBACK + 12 && riverGap(site, o) > SETBACK + 10) })) return ring
  }
}

/** Houses along the roads in front of the gates. */
function suburbs(site: Site, town: Shape, gates: readonly Gate[], roads: readonly Road[], area: number): Shape[] {
  const ways = gates.filter(o => roads[o.road]!.kind === 'trade'), wide = 76, long = Math.min(0.75 * site.R, area / Math.max(1, ways.length) / wide)
  if (long < 40) return []
  const taken: Shape[] = [], out: Shape[] = []
  for (const { at, road } of ways) {
    const { line } = roads[road]!, pts = walkLine(line, 4), k = pts.reduce((b, p, i) => (dist(p, at) < dist(pts[b]!, at) ? i : b), 0), part = pts.slice(Math.max(0, k - Math.round(long / 4)), k + 1)
    if (part.length < 8) continue
    // Wide at the gate, thin at the end.
    const n = part.length - 1, left: Pt[] = [], right: Pt[] = []
    part.forEach((p, i) => { const q = part[Math.min(n, i + 1)]!, o = part[Math.max(0, i - 1)]!, d = unit([q[0] - o[0], q[1] - o[1]]), w = (wide / 2) * (0.55 + 0.6 * (i / n)); left.push(add(p, [-d[1] * w, d[0] * w])); right.push(add(p, [d[1] * w, -d[0] * w])) })
    const ring = simplify([...right, ...left.reverse()], 1.5, true)
    let s = common(join([ring]), site.firm)
    s = cut(s, join(town, ...taken, site.river ? band(site.river.line, site.river.width + 2 * SETBACK) : []))
    s = pieces(s).filter(p => areaOf(p) > 900).flat()
    if (s.length) { out.push(s); taken.push(s) }
  }
  return out
}
