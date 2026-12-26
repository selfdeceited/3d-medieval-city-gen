import { add, dist, lerp, lineDistance, scale, unit, type Pt, type Ring } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { marketArea, riverGap, type Anchors, type Nucleus, type Quay } from './anchors.ts'
import { hectares, type Brief } from './brief.ts'
import { blur, contours, travel } from './field.ts'
import { areaOf, band, common, crossings, cut, edgeDistance, grow, inShape, join, lengthOf, pieces, simplify, stretches, walkLine, type Shape } from './poly.ts'
import { isMain, type Road } from './roads.ts'
import { SETBACK, shoreGap, type Site } from './site.ts'

/** Built-up share of every stage. Real cores differ a lot: 6 to 21 per cent of the town after three stages, 15 to 40 after two. */
const sharesOf = (epochs: number, r: Rng): number[] => (epochs === 1 ? [1] : epochs === 2 ? [r.range(0.14, 0.44), 1] : [r.range(0.05, 0.22), r.range(0.34, 0.55), 1])

export interface Gate { at: Pt; /** Unit vector out of the town. */ out: Pt; road: number }
export interface Wall { line: Pt[]; shore: boolean }
export interface Town {
  /** Built-up area of every stage, the oldest first; several outlines while the parts stand apart. The last one is the town now. */
  stages: Shape[]
  /** The way it stretches, in radians. */
  axis: number
  castle: Ring | null
  market: Ring
  /** Squares of the other markets. */
  squares: Ring[]
  walls: Wall[]
  towers: Pt[]
  gates: Gate[]
  /** Streets on the line of former walls and what is left of those walls. */
  rings: Pt[][]
  remains: Pt[][]
  suburbs: Shape[]
  /** Number of the nucleus each cell of the map belongs to. */
  owner: Uint8Array
}

/** The town spreads from its nuclei as far as people walk: faster along roads, slower uphill. */
function spread(site: Site, nucleus: Nucleus, { market, castle, harbours, nuclei }: Anchors, paved: Uint8Array, seed: number): Float32Array {
  const { grid: g, height, sea, R } = site, main = nucleus.at === market
  const rough = g.make((x, y) => 0.75 + 0.55 * noise2(x / (R * 0.5) + 9, y / (R * 0.5) + 9, seed * 5 + 1))
  const sources: [number, number][] = [[g.near(nucleus.at), 0]]
  // Without parts of their own the harbour and the castle draw the main one towards them.
  const quay = (h: Quay) => sources.push([g.near(add(h.at, scale(h.out, -14))), 0.35 * dist(h.at, nucleus.at)])
  if (main && harbours[0] && !nuclei.some(n => n.kind === 'harbour')) quay(harbours[0])
  // Other harbours belong to the part next to them.
  for (const h of harbours.slice(1)) { const near = nuclei.reduce((a, b) => (dist(b.at, h.at) < dist(a.at, h.at) ? b : a)); if (near === nucleus && near.kind !== 'harbour') quay(h) }
  if (main && castle && !nuclei.some(n => n.kind === 'castle') && !site.rivers.some(o => crossings([castle.at, market], o.line).length)) sources.push([g.near(castle.at), 0.5 * dist(castle.at, market)])
  // A river that closes the town in keeps it there.
  const over = site.land.river === 'loop' || site.land.river === 'fork' ? 7 : 0.8
  const steep = site.land.relief === 'ridge' ? 0.15 : 0.2
  return travel(g, sources, (a, b, l) => {
    if (sea[b]! < 0) return Infinity
    const road = paved[a] && paved[b]
    if (height[b]! < 0) return l * (road ? over : 9)
    return l * rough[b]! * (road ? 0.8 : 1) * Math.min(9, 1 + ((height[b]! - height[a]!) / l / steep) ** 2)
  }).cost
}

export function buildTown(site: Site, anchors: Anchors, roads: readonly Road[], brief: Brief): Town {
  const { grid: g, R, sea, firm, banks } = site, { market: heart, nuclei } = anchors
  const dry = g.make((_x, _y, k) => (sea[k]! > 0 && site.bank[k]! > 0 ? 1 : 0)), castle = anchors.castle && castleRing(site, anchors.castle, brief.seed)
  const target = hectares(brief.population) * 1e4, outside = brief.walls !== 'none' && brief.population >= 1500 ? 0.09 : 0
  const paved = new Uint8Array(g.size)
  for (const r of roads) for (const p of walkLine(r.line, g.cell * 0.5)) paved[g.near(p)] = 1
  const ways = nuclei.map(n => spread(site, n, anchors, paved, brief.seed)), owner = new Uint8Array(g.size)

  // Towns stretch along the shore, the river or the main road; few are round.
  const ra = new Rng(brief.seed, 17), first = roads.find(r => r.kind === 'trade')?.line[0] ?? [1, 0], along = brief.axis ?? (site.land.sea !== 'none' ? site.facing + Math.PI / 2 : site.rivers.length && site.land.river !== 'loop' ? site.facing : Math.atan2(first[1] - heart[1], first[0] - heart[0]))
  const longer = ra.range(1, 1.75), ax = Math.cos(along), ay = Math.sin(along)

  /** How long it takes to reach every cell from the nearest part that exists at this stage; a bigger part grows faster. */
  const reachAt = (stage: number): Float32Array => {
    const parts = nuclei.map((n, i) => ({ n, i })).filter(({ n }) => n.stage <= stage).map(({ n, i }) => {
      // Every stage leans to some side: better soil, a landlord who sold his fields, or just a habit.
      const r = new Rng(brief.seed, 9, n.id ? n.id * 10 + brief.epochs - stage : brief.epochs - stage), lean = r.range(0, Math.PI * 2), pull = r.range(0.25, 0.55)
      return { way: ways[i]!, i, at: n.at, lx: Math.cos(lean) * pull, ly: Math.sin(lean) * pull, speed: 1 / Math.sqrt(n.share), size: 0.2 * R * Math.sqrt(n.share) }
    })
    return g.make((x, y, k) => {
      let best = Infinity
      for (const p of parts) { const u = x - p.at[0], v = y - p.at[1], l = u * u + v * v + 1, q = (u * ax + v * ay) ** 2 / l, t = p.way[k]! * p.speed * Math.sqrt(q / longer + (1 - q) * longer) * (1 - (u * p.lx + v * p.ly) / (Math.sqrt(l) + p.size)); if (t < best) { best = t; owner[k] = p.i } }
      return best
    })
  }
  /** Separate parts of a shape that belong to the town: with a nucleus inside or big enough on their own. */
  const ownParts = (s: Shape, stage: number, least = 0.14): Shape => { const all = pieces(s), sum = all.reduce((a, p) => a + areaOf([p[0]!]), 0); return all.filter(p => nuclei.some(n => n.stage <= stage && inShape(n.at, [p[0]!])) || areaOf([p[0]!]) > Math.max(400, least * sum)).map(p => p[0]!) }
  /** Outline of what lies within `limit` of the nuclei, on a field already smoothed for a town of this size. */
  const outline = (soft: Float32Array, limit: number, scaleBy: number, stage: number): Shape => {
    const s = contours(g, soft, -limit)
    // People build walls in straight runs, so the outline has long sides.
    let shape = common(s.map(q => simplify(q, 0.035 * scaleBy, true)).filter(q => q.length > 2), firm)
    shape = pieces(shape).filter(p => nuclei.some(n => n.stage <= stage && inShape(n.at, [p[0]!]))).map(p => p[0]!)
    // A wall is dear, so it runs straight past a waist instead of following it, unless the slopes there are too steep to build on.
    const waist = (site.land.relief === 'ridge' ? 0.05 : 0.4) * scaleBy
    shape = pieces(common(grow(grow(shape, waist), -waist), firm)).filter(p => nuclei.some(n => n.stage <= stage && inShape(n.at, [p[0]!]))).map(p => p[0]!)
    // What lies behind the town, cut off by water, belongs to it as well.
    const behind = pieces(cut(firm, join(shape, banks))).filter(p => areaOf(p) < (site.land.river === 'loop' ? 0.2 : 0.08) * Math.PI * scaleBy ** 2 && !p.some(q => q.some(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) > g.half - 3 * g.cell)))
    if (behind.length) shape = ownParts(grow(grow(join(shape, ...behind), 0.6), -0.6), stage, 0)
    if (!banks.length) return shape
    // A few houses across the river are a bridgehead, not a part of the town.
    const sides = pieces(cut(shape, banks)), all = sides.reduce((a, b) => a + areaOf(b), 0), small = sides.filter(b => areaOf(b) < 0.14 * all && !nuclei.some(n => n.stage <= stage && inShape(n.at, b)))
    // Behind a narrow stream there is always room for them.
    if (site.land.river === 'stream') return shape
    const kept = join(...sides.filter(b => !small.includes(b))), half = Math.max(...site.rivers.map(o => o.width)) / 2 + SETBACK + 2
    // The river belongs to the town only where it has the town on both sides.
    return ownParts(kept.length ? join(kept, common(common(grow(grow(kept, half), -half), banks), shape)) : shape, stage, 0.02)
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
    return out === s ? s : ownParts(out, brief.epochs)
  }
  const solid = (s: Shape) => areaOf(cut(s, banks))
  /** Finds how far the town reaches when it covers this many square metres. */
  const cover = (area: number, stage: number): Shape => {
    const reach = reachAt(stage)
    // Smoothing suits the size of one part, not of all of them together.
    const all = nuclei.filter(n => n.stage <= stage), size = Math.sqrt(area / Math.PI), one = size * Math.sqrt(1 / all.reduce((s, n) => s + n.share, 0))
    // Far places count as equally far, or one unreachable corner would bend the outline.
    const cap = 3.6 * size, soft = blur(g, reach.map(t => -Math.min(t, cap)), dry, 0.16 * one, -cap)
    let low = 0, high = cap, best: Shape = [], near = Infinity
    for (let i = 0; i < 13; i++) { const mid = (low + high) / 2, s = outline(soft, mid, one, stage), a = solid(s), off = Math.abs(a - area); if (off < near) { near = off; best = s } if (off < 0.02 * area) break; if (a > area) high = mid; else low = mid }
    return best
  }
  const shares = sharesOf(brief.epochs, new Rng(brief.seed, 16)), last = shares.length
  const now = hold(cover(target * (1 - outside), last)), withCastle = castle && inShape(anchors.castle!.at, join(now, grown(castle, 30))) && areaOf(common(now, [castle])) > 0.15 * areaOf([castle]) ? ownParts(join(now, [castle]), last) : now
  // The owners of the land today, not of an older stage counted later.
  const today = owner.slice(), stages: Shape[] = [withCastle]
  for (let s = last - 1; s >= 1; s--) stages.unshift(ownParts(common(cover(target * shares[s - 1]!, s), stages[0]!), s, 0.05))
  const market = marketRing(site, heart, roads, brief.seed, marketArea(brief.population)), squares: Ring[] = []
  for (const n of nuclei.slice(1)) {
    if (n.kind !== 'market') continue
    const ring = marketRing(site, n.at, roads, brief.seed + 31 * n.id, marketArea(brief.population) * Math.min(0.8, 0.35 + 0.5 * n.share))
    // A square has houses all around it.
    if (areaOf(cut(grow([ring], 6), withCastle)) < 1 && !areaOf(common([ring], join([market], ...squares.map(s => [s]), castle ? [castle] : [])))) squares.push(ring)
  }

  const walls: Wall[] = [], gates: Gate[] = [], towers: Pt[] = [], rings: Pt[][] = [], remains: Pt[][] = []
  const onShore = (p: Pt) => g.read(sea, p) < g.read(site.cliff, p) * 17 + SETBACK + 6 || riverGap(site, p) < SETBACK + 6, inRiver = (p: Pt) => riverGap(site, p) < 4, atCastle = (p: Pt) => !!castle && (lineDistance(p, castle, true) < 3 || inShape(p, [castle]))
  /** The wall goes on over the bank, so that nobody walks around its end. */
  const toWater = (p: Pt): Pt[] => {
    const d = 8, v = (x: number, y: number) => shoreGap(site, [p[0] + x, p[1] + y]), gap = v(0, 0)
    if (gap > 60 || atCastle(p)) return []
    const to = unit([v(-d, 0) - v(d, 0), v(0, -d) - v(0, d)])
    for (let t = 0; t < 70; t += 2) if (shoreGap(site, add(p, scale(to, t))) < 0) return [add(p, scale(to, t))]
    return []
  }
  if (brief.walls !== 'none') {
   for (const ring of withCastle) {
    // An open part never had a wall.
    const inside = nuclei.filter(n => inShape(n.at, [ring]))
    if (inside.length && inside.every(n => n.open)) continue
    for (const shore of [false, true]) if (!shore || brief.walls === 'full') for (const line of stretches(ring, p => onShore(p) === shore && !inRiver(p) && !atCastle(p), true)) if (lengthOf(line) > 12) walls.push({ line: shore ? line : [...toWater(line[0]!), ...line, ...toWater(line.at(-1)!)], shore })
    roads.forEach((road, i) => {
      if (!isMain(road)) return
      for (const h of crossings(road.line, ring, true)) {
        // An open quay needs no gate, a bridge does.
        if (atCastle(h.at) || inRiver(h.at) || (road.kind === 'harbour' && onShore(h.at) && brief.walls !== 'full')) continue
        const a = road.line[Math.floor(h.a)]!, b = road.line[Math.floor(h.a) + 1]!, d = unit([a[0] - b[0], a[1] - b[1]]), out = inShape(add(h.at, scale(d, 4)), withCastle) ? scale(d, -1) : d
        if (!gates.some(o => dist(o.at, h.at) < 45)) gates.push({ at: h.at, out, road: i })
      }
    })
   }
    // The end of a wall on the bank may cross a road that runs along the water.
    roads.forEach((road, i) => { if (isMain(road)) for (const w of walls) for (const h of crossings(road.line, w.line)) if (!gates.some(o => dist(o.at, h.at) < 45)) { const a = road.line[Math.floor(h.a)]!, b = road.line[Math.floor(h.a) + 1]!, d = unit([a[0] - b[0], a[1] - b[1]]); gates.push({ at: h.at, out: inShape(add(h.at, scale(d, 12)), withCastle) ? scale(d, -1) : d, road: i }) } })
    const round = walls.reduce((s, w) => s + lengthOf(w.line), 0), step = brief.population > 25000 ? 80 : round > 3000 ? 62 : 46
    for (const w of walls) for (let i = 1; i < w.line.length; i++) for (const p of walkLine([w.line[i - 1]!, w.line[i]!], w.shore ? step * 1.7 : step)) if (!towers.some(t => dist(t, p) < step * 0.45) && !gates.some(o => dist(o.at, p) < 18)) towers.push(p)
    // The former wall became a street. Where it meets the new one, or the shore, there was nothing to rebuild.
    for (const [i, s] of stages.slice(0, -1).entries()) for (const old of s) for (const line of stretches(old, p => !onShore(p) && riverGap(site, p) > SETBACK + 3 && !atCastle(p) && edgeDistance(p, withCastle) > 45 && lineDistance(p, market, true) > 14 && !rings.some(o => lineDistance(p, o) < 40), true)) {
      const l = lengthOf(line)
      if (l < Math.min(110, 0.28 * R)) continue
      rings.push(line)
      const rr = new Rng(brief.seed, 4, i, rings.length), pts = walkLine(line, 6), size = Math.floor(Math.min(0.35, rr.range(70, 150) / l) * pts.length), from = rr.int(0, pts.length - size - 1), part = pts.slice(from, from + size + 1)
      // Its stones stand on the inner side of the street.
      if (part.length > 5) remains.push(simplify(part.map((p, k): Pt => { const q = pts[from + k + 1] ?? p, o = pts[from + k - 1] ?? p, n = unit([o[1] - q[1], q[0] - o[0]]); return add(p, scale(n, inShape(add(p, scale(n, 8)), s) ? 8 : -8)) }), 0.4))
    }
  }
  return { stages, axis: along, castle, market, squares, walls, towers, gates, rings, remains, owner: today, suburbs: outside ? suburbs(site, withCastle, gates, roads, target - solid(withCastle)) : [] }
}

const grown = (ring: Ring, by: number): Shape => [ring.map((p): Pt => { const c = ring.reduce((s, q): Pt => [s[0] + q[0] / ring.length, s[1] + q[1] / ring.length], [0, 0] as Pt); return add(p, scale(unit([p[0] - c[0], p[1] - c[1]]), by)) })]
/** Only the outer ring of the largest piece. */
const biggest = (s: Shape): Shape => { const p = pieces(s).sort((a, b) => areaOf(b) - areaOf(a))[0]; return p ? [p[0]!] : [] }

function castleRing(site: Site, { at, radius }: NonNullable<Anchors['castle']>, seed: number): Ring {
  const r = new Rng(seed, 5), n = r.int(5, 7), turn = r.range(0, 6), long = r.range(1, 1.35), axis = r.range(0, 6), c = Math.cos(axis), s = Math.sin(axis)
  const ring = Array.from({ length: n }, (_, i): Pt => { const a = turn + ((i + r.range(-0.22, 0.22)) / n) * Math.PI * 2, u = Math.cos(a) * radius * long, v = (Math.sin(a) * radius) / long; return add(at, [u * c - v * s, u * s + v * c]) })
  const dry = biggest(cut(common([ring], site.firm), site.banks))
  return dry[0] ? simplify(dry[0], 3, true) : ring
}

/** A square of slightly uneven sides along the main road, or a wide market street. */
function marketRing(site: Site, at: Pt, roads: readonly Road[], seed: number, size: number): Ring {
  const r = new Rng(seed, 6), main = roads.find(o => dist(o.line.at(-1)!, at) < 1)?.line ?? roads.map(o => [...o.line].reverse()).find(l => dist(l.at(-1)!, at) < 1), back = main ? walkLine(main, 5).at(-9) ?? main[0]! : add(at, [1, 0])
  const long = r.chance(0.28) ? r.range(2.6, 3.8) : r.range(1, 1.7), d = unit([back[0] - at[0], back[1] - at[1]]), n: Pt = [-d[1], d[0]]
  for (let k = 1; ; k *= 0.88) {
    const a = (Math.sqrt(size * long) / 2) * k, b = (Math.sqrt(size / long) / 2) * k, rr = new Rng(seed, 7), wob = () => rr.range(0.86, 1.12)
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
    s = cut(s, join(town, ...taken, site.banks))
    s = pieces(s).filter(p => areaOf(p) > 900).flat()
    if (s.length) { out.push(s); taken.push(s) }
  }
  return out
}
