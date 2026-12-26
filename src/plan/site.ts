import { add, dist, lineDistance, scale, unit, type Pt } from '../core/geom.ts'
import { noise2, Rng } from '../core/random.ts'
import { hectares, landOf, SHARE, sideAngle, type Brief, type Land, type NucleusWish, type Side } from './brief.ts'
import { contours, Grid, regions } from './field.ts'
import { band, join, simplify, soften, type Shape } from './poly.ts'

export interface River { line: Pt[]; width: number }

/** The land before the town. Heights are metres above the sea or the river. */
export interface Site {
  land: Land
  grid: Grid
  /** Radius of a round town of this population. */
  R: number
  /** The same for the town the land was made for, and the way round it lies. */
  ground: number
  hand: 1 | -1
  roomy: number | undefined
  height: Float32Array
  /** Metres to the sea, negative in it; a big number when there is none. */
  sea: Float32Array
  /** 0 on a beach, 1 where the shore is a cliff. */
  cliff: Float32Array
  rivers: River[]
  /** Metres to the nearest bank, negative in a river; a big number when there is none. */
  bank: Float32Array
  /** The rivers with their banks, where nobody builds. */
  banks: Shape
  /** Direction towards the sea or along the river. */
  facing: number
  water: Shape
  /** Number of the dry land a cell belongs to, -1 in water: `shores` end at the sea, `parts` at rivers as well. */
  shores: Int32Array
  parts: Int32Array
  /** Land where one can build: away from the shore and from the edge of a cliff. */
  firm: Shape
}

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** The smaller of two distances without a sharp corner. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b * (1 - h) + a * h - k * h * (1 - h) }
const bump = (d: number, wide: number) => Math.exp(-((d / wide) ** 2))
const NO_WATER = 1e5
export const SETBACK = 9, CLIFF_SETBACK = 26
/** A river this wide parts the town. */
export const isWide = (r: River, R: number): boolean => r.width > 0.2 * R

/** Metres to any water. */
export const shoreGap = (s: Site, p: Pt): number => Math.min(s.grid.read(s.sea, p), s.grid.read(s.bank, p))
/** Water that carries boats. */
export const hasQuay = (s: Site): boolean => s.land.sea !== 'none' || s.rivers.some(r => r.width > 15)

/** Which way round the land lies, so that a side named in the brief gets the hill or the bank it needs. */
function handOf(brief: Brief, land: Land, facing: number): 1 | -1 | null {
  const asked: [number, number][] = [], side = (s: Side) => Math.sin(sideAngle(s) - facing)
  for (const p of brief.pins) if (p.what === 'castle' && p.side && land.relief !== 'flat') asked.push([side(p.side), land.relief === 'heights' ? -1 : 1])
  for (const n of brief.nuclei ?? []) if (n.across && n.side) asked.push([side(n.side), land.sea === 'horn' ? 1 : -1])
  const sum = asked.reduce((s, [v, k]) => s + v * k, 0)
  return Math.abs(sum) < 0.3 ? null : sum > 0 ? 1 : -1
}

type Field = (u: number, v: number) => number
interface Sea { far: Field; cliff: Field; /** What the shore adds to the height, given the distance to the sea and the cliff there. */ rise: (u: number, v: number, d: number, steep: number) => number; /** Where a river falls in and the way it comes. */ mouth: Pt[] }

/** How far a part that stands apart is from the market, in the radii of both together: towns stretch up to a third beyond them. */
export const APART = [1.65, 2.1] as const
/** Radii of the main town and of the largest part apart from it, in radii of a round town of the whole size. */
export function extents(brief: Brief): [number, number] {
  const share = (n: NucleusWish, i: number) => n.share ?? (i ? SHARE[n.kind] : 1), all = brief.nuclei ?? [], sum = all.reduce((s, n, i) => s + share(n, i), 0) || 1, off = all.slice(1).flatMap((n, i) => (n.apart ? [share(n, i + 1)] : []))
  return [Math.sqrt((sum - off.reduce((a, b) => a + b, 0)) / sum), Math.sqrt(Math.max(0, ...off) / sum)]
}
/** Half of the map in radii of the town when some part stands apart: the farthest place of the largest one has to fit. */
function roomFor(brief: Brief): number | undefined {
  if (brief.roomy) return brief.roomy === true ? 3 : brief.roomy
  if (!brief.nuclei?.some(n => n.apart)) return undefined
  const [main, off] = extents(brief)
  return Math.max(3, APART[1] * (main + off) + 1.4 * off)
}

/** Every place is made in its own axes: u towards the sea or down the river, v to the left. The three parts, sea, rivers and relief, know nothing about each other. */
export function makeSite(brief: Brief): Site {
  const { seed } = brief, wanted = landOf(brief), town = Math.sqrt((hectares(brief.population) * 1e4) / Math.PI), R = brief.ground ?? town, roomy = roomFor(brief), grid = new Grid(R * (roomy ?? 2.1) + 180, Math.max(3.5, Math.min(18, R / 60)))
  const r = new Rng(seed, 1), facing = brief.facing ? sideAngle(brief.facing) : r.range(0, Math.PI * 2), c = Math.cos(facing), s = Math.sin(facing), flip = brief.hand ?? handOf(brief, wanted, facing) ?? (r.chance(0.5) ? 1 : -1), tall = Math.min(1, R / 420)
  const own = (x: number, y: number): Pt => [x * c + y * s, y * c - x * s], world = ([u, v]: Pt): Pt => [u * c - v * s, u * s + v * c]
  const n = (u: number, v: number, size: number, k: number) => noise2(u / size + 50, v / size + 50, seed * 7 + k) * 2 - 1
  const reach = grid.half * 1.6

  const sea = makeSea(wanted.sea, new Rng(seed, 11), R, flip, tall, n)
  const natural = makeRivers(wanted, new Rng(seed, 12), R, flip, tall, reach, sea, brief.widths).map(o => ({ width: Math.round(o.width), line: soften(o.line, 1).map(world) }))
  // The distance to a line changes evenly, so a third of the points is enough.
  const rare = new Grid(grid.half, grid.cell * 3), toBank = (list: readonly River[]): Float32Array => {
    const shapes = list.map(o => rare.make((x, y) => lineDistance([x, y], o.line) - o.width / 2))
    if (!shapes.length) return new Float32Array(grid.size).fill(NO_WATER)
    const near = shapes[0]!.map((_, k) => Math.min(...shapes.map(o => o[k]!)))
    return grid.make((x, y) => rare.read(near, [x, y]))
  }
  const rivers = brief.rivers ? ownRivers(brief.rivers, grid.half, p => !!sea && sea.far(...own(...p)) < 0) : natural, bank = toBank(rivers), bed = brief.rivers ? toBank(natural) : bank
  const land = brief.rivers ? { ...wanted, river: kindOf(rivers, wanted.river) } : wanted
  const far = sea ? grid.make((x, y) => sea.far(...own(x, y))) : new Float32Array(grid.size).fill(NO_WATER), steep = sea ? grid.make((x, y) => sea.cliff(...own(x, y))) : new Float32Array(grid.size)

  // The hills stay where the first river left them, whatever is done to it later.
  const relief = makeRelief(wanted, new Rng(seed, 13), R, flip, tall, n, natural.length ? natural[0]!.line.map(p => own(...p)) : null), hills = brief.hills ?? []
  // The even rise behind a strait stands in for hills where none were asked for.
  const plainStrait = wanted.sea === 'strait' || wanted.sea === 'horn'
  const height = grid.make((x, y, k) => {
    if (far[k]! < 0) return Math.max(-14, far[k]! * 0.12)
    if (bank[k]! < 0) return Math.max(-4, bank[k]! * 0.3)
    const [u, v] = own(x, y), d = Math.min(far[k]!, bank[k]!), rolling = 0.65 * n(u, v, R * 0.8 + 60, 1) + 0.25 * n(u, v, R * 0.33 + 30, 2) + 0.1 * n(u, v, 45, 3)
    // Low and even at the water, higher and rougher inland.
    const base = 1.2 * smooth(0, 6, d) + Math.min(1, d / 90) * (2.5 + rolling * (4 + (wanted.relief === 'flat' && d > 1e4 ? 4 * tall : 0))) + 10 * tall * smooth(60, R * 1.6, d)
    const up = relief(u, v, brief.rivers ? Math.min(far[k]!, bed[k]!) : d) + hills.reduce((s, h) => s + h.height * bump(Math.hypot(x - h.at[0], y - h.at[1]), h.radius * 0.6), 0)
    // A high bank rises slowly enough to build on it; only a rocky cape is steep.
    return Math.max(0.4, base + up * smooth(0, Math.max(70 - 45 * steep[k]!, Math.min(190, 3.6 * up) * (1 - steep[k]!)), d) + (wanted.relief !== 'flat' && plainStrait ? 0 : sea?.rise(u, v, far[k]!, steep[k]!) ?? 0) || 0)
  })
  const firm = far.map((d, k) => d - SETBACK - (CLIFF_SETBACK - SETBACK) * steep[k]!), line = (v: Float32Array) => contours(grid, v, 0).map(q => simplify(q, 1.2, true)).filter(q => q.length > 2)
  const beds = rivers.map(o => band(o.line, o.width)), wet = sea ? line(far.map(d => -d)) : []
  return { land, grid, R: town, ground: R, hand: flip, roomy, height, shores: regions(grid, k => far[k]! > 0), parts: regions(grid, k => far[k]! > 0 && bank[k]! > 0), sea: far, cliff: steep, rivers, bank, banks: join(...rivers.map(o => band(o.line, o.width + 2 * SETBACK))), facing, water: beds.length ? join(wet, ...beds) : wet, firm: line(firm) }
}

/** A smooth curve through every point. */
export function through(p: readonly Pt[]): Pt[] {
  const out: Pt[] = [p[0]!]
  for (let i = 1; i < p.length; i++) {
    const [a, b, c, d] = [p[i - 2] ?? p[i - 1]!, p[i - 1]!, p[i]!, p[i + 1] ?? p[i]!], n = Math.max(2, Math.min(16, Math.ceil(dist(b, c) / 25)))
    for (let s = 1; s <= n; s++) { const t = s / n, k = (j: 0 | 1) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j]))); out.push([k(0), k(1)]) }
  }
  return out
}
/** Rivers of the brief. They come from beyond the map and end in the sea, in another river or beyond it again. */
function ownRivers(list: NonNullable<Brief['rivers']>, half: number, atSea: (p: Pt) => boolean): River[] {
  return list.map(({ line, width }, i) => {
    const ends = (p: Pt) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > half * 1.02 || atSea(p) || list.some((o, k) => k !== i && lineDistance(p, through(o.line)) < o.width / 2 + width)
    const on = (p: Pt, q: Pt): Pt[] => (ends(p) ? [] : [add(p, scale(unit([p[0] - q[0], p[1] - q[1]]), 3 * half))])
    return { width, line: [...on(line[0]!, line[1]!), ...through(line), ...on(line.at(-1)!, line.at(-2)!)] }
  })
}
const kindOf = (rivers: readonly River[], was: Land['river']): Land['river'] => (!rivers.length ? 'none' : rivers.every(o => o.width <= 14) ? 'stream' : was === 'loop' || (was === 'fork' && rivers.length > 1) ? was : 'ford')

type Noise = (u: number, v: number, size: number, k: number) => number
const none = () => 0

function makeSea(kind: Land['sea'], r: Rng, R: number, flip: number, tall: number, n: Noise): Sea | null {
  if (kind === 'none') return null
  if (kind === 'bay') {
    const shore = r.range(0.62, 0.8) * R, round = r.range(0.45, 0.62) * R, mid = shore + round * r.range(0.05, 0.3), side = r.range(-0.25, 0.25) * R
    // One horn of the bay is a rocky cape, a natural place for the castle.
    const horn: Pt = [shore - 0.12 * R, side + flip * (round + 0.2 * R)], up = r.range(20, 34) * tall
    return {
      far: (u, v) => melt(shore - u + n(u, v, R * 0.5, 4) * R * 0.09, Math.hypot(u - mid, v - side) - round, R * 0.22) + n(u, v, 60, 5) * 4,
      cliff: (u, v) => smooth(0.42 * R, 0.2 * R, Math.hypot(u - horn[0], v - horn[1])),
      rise: (u, v, d, steep) => up * bump(Math.hypot(u - horn[0], v - horn[1]), 0.34 * R) * smooth(0, 60 - 42 * steep, d),
      // Beside the town, away from the cape.
      mouth: [[-0.55 * R, side - flip * 0.62 * R], [0.1 * R, side - flip * 0.5 * R], [mid, side - flip * 0.42 * R]],
    }
  }
  if (kind === 'cape') {
    const neck = -1.05 * R, tip = r.range(0.62, 0.85) * R, wide = r.range(0.56, 0.68) * R, bend = r.range(-0.2, 0.2) * R, cove = r.range(-0.25, 0.1) * R, bite = r.range(0.24, 0.32) * R, top = r.range(34, 52) * tall
    const axis = (u: number) => bend * smooth(neck, tip, u)
    /** 1 on the low side of the cape. */
    const lee = (u: number, v: number) => smooth(-0.15 * R, 0.5 * R, (v - axis(u)) * flip) * smooth(0.75 * R, 0.2 * R, u)
    return {
      far: (u, v) => {
        const t = Math.max(neck - R, Math.min(tip, u)), head = wide * (1 - 0.18 * smooth(neck, tip, u)) - Math.hypot(u - t, v - axis(u)), land = -melt(-head, u - neck + 0.15 * R, 0.5 * R) + n(u, v, R * 0.42, 4) * R * 0.1 + n(u, v, 55, 5) * 5
        // A sheltered cove on the lee side for the harbour.
        return melt(land, Math.hypot(u - cove, v - axis(cove) - flip * wide * 1.06) - bite, 0.12 * R)
      },
      cliff: (u, v) => (1 - lee(u, v)) * smooth(-1.5 * R, -0.8 * R, u),
      rise: (u, v, d, steep) => top * smooth(-1.3 * R, 0.55 * R, u) * (1 - 0.82 * lee(u, v)) * smooth(0, 150 - 130 * steep, d),
      mouth: [[-1.25 * R, flip * 0.75 * R], [-1.0 * R, flip * 0.95 * R], [-0.75 * R, flip * 1.2 * R]],
    }
  }
  const shore = r.range(0.6, 0.72) * R, wide = r.range(0.5, 0.68) * R, up = r.range(16, 26) * tall, mid = shore + wide / 2
  if (kind === 'strait') return {
    far: (u, v) => Math.abs(u - mid - n(0, v, R * 0.9, 6) * 0.14 * R) - wide / 2 + n(u, v, R * 0.4, 4) * R * 0.05 + n(u, v, 60, 5) * 4,
    cliff: none, rise: (_u, _v, d) => up * smooth(0.25 * R, 1.3 * R, d), mouth: [[-0.5 * R, -flip * 0.6 * R], [0.1 * R, -flip * 0.5 * R], [mid, -flip * 0.42 * R]],
  }
  // An inlet and the open sea leave a peninsula between them; the strait passes its end.
  const south = r.range(0.56, 0.68) * R, inlet: Pt[] = soften([[mid, 0.7 * R], [0.35 * R, 0.68 * R], [-0.35 * R, 0.78 * R], [-0.95 * R, 1.12 * R], [-1.25 * R, 1.5 * R]], 2)
  return {
    far: (u, v0) => {
      const v = v0 * flip, bay = lineDistance([u, v], inlet) - R * (0.09 + 0.09 * smooth(-1.2 * R, 0.7 * R, u)), open = v + south + 0.3 * R * smooth(mid, mid + wide * 0.8, u) + 0.1 * u
      return melt(melt(Math.abs(u - mid) - wide / 2, open, 0.5 * R), bay, 0.1 * R) + n(u, v0, R * 0.4, 4) * R * 0.05 + n(u, v0, 60, 5) * 4
    },
    cliff: none, rise: (_u, _v, d) => up * smooth(0.05 * R, 0.55 * R, d), mouth: [[-1.7 * R, flip * 1.9 * R], [-1.45 * R, flip * 1.7 * R], [-1.2 * R, flip * 1.45 * R]],
  }
}

function makeRivers({ sea: atSea, river: kind }: Land, r: Rng, R: number, flip: number, tall: number, reach: number, sea: Sea | null, widths: readonly number[] = []): River[] {
  if (kind === 'none') return []
  const usual = Math.max(r.range(24, 46) + 22 * tall, Math.min(220, r.range(0.05, 0.16) * R)), wide = Math.max(70, Math.min(420, r.range(0.26, 0.38) * R)), width = widths[0] ?? (kind === 'wide' ? wide : kind === 'stream' ? r.range(7, 11) : usual), wave = r.range(1.5, 2.3) * R, phase = r.range(0, 6)
  const curve = (v: (u: number) => number, from = -reach, to = reach): Pt[] => { const out: Pt[] = []; for (let u = from; u <= to; u += R / 9) out.push([u, flip * v(u)]); return out }
  if (kind === 'loop' && atSea === 'none') {
    // Almost an island: the river goes around and leaves a neck of dry land.
    const round = r.range(1.0, 1.08) * R, gap = r.range(0.5, 0.7), stretch = r.range(1.05, 1.25), out: Pt[] = [], o = 0.05 * R
    for (let a = Math.PI - gap; a >= -Math.PI + gap; a -= 0.16) out.push([o + (Math.cos(a) * round) * stretch, (flip * Math.sin(a) * round) / stretch * (1 + 0.05 * Math.sin(3 * a + phase))])
    const [a, b] = [out[0]!, out.at(-1)!]
    // It turns away gently on both sides of the neck.
    const away = (p: Pt): Pt[] => [[-1.35 * R, p[1] * 1.02], [-1.6 * R, p[1] * 1.35], [-1.85 * R, p[1] * 1.95], [-reach, p[1] * 3.4]]
    return [{ width, line: soften([...away(a).reverse(), ...out, ...away(b)], 2) }]
  }
  if (kind === 'fork') {
    const tip = atSea === 'none' ? r.range(0.72, 0.9) * R : 0.45 * R, open = r.range(0.62, 0.85), bow = r.range(0.1, 0.25) * R, arm = (k: number): Pt[] => { const out: Pt[] = []; for (let t = 1; t > 0; t -= 0.06) { const u = tip - t * (reach + tip), l = tip - u; out.push([u, flip * k * (open * Math.min(l, 1.6 * R) + 0.25 * Math.max(0, l - 1.6 * R) + bow * Math.sin(l / (0.5 * R) + phase * k) * Math.min(1, l / R))]) } return out }
    const main: Pt[] = [...arm(1), [tip, 0], ...(sea ? [] : [[tip + 0.6 * R, flip * 0.1 * R], [reach, -flip * 0.3 * R]] as Pt[])]
    if (sea) main.push(sea.mouth.at(-1)!)
    return [{ width, line: main }, { width: widths[1] ?? Math.max(14, width * r.range(0.5, 0.8)), line: [...arm(-1), [tip, 0]] }]
  }
  // To the sea the river goes past the town; elsewhere its bend holds the town.
  if (sea) { const [a, b, m] = sea.mouth as [Pt, Pt, Pt]; return [{ width: widths[0] ?? Math.min(width, 0.3 * R), line: soften([[-reach, a[1] * 1.25 + r.range(-0.3, 0.3) * R], [Math.min(a[0] * 1.6, a[0] - 0.4 * R), a[1] * 1.1], a, b, m], 2) }] }
  if (kind === 'stream') { const off = r.range(-0.1, 0.1) * R; return [{ width, line: curve(u => off + 0.12 * R * Math.sin(u / (0.5 * R) + phase) + 0.05 * R * Math.sin(u / (0.21 * R) + phase * 2)) }] }
  const near = (kind === 'wide' ? r.range(0.3, 0.42) : r.range(0.2, 0.32)) * R, off = -near - width / 2, bend = (kind === 'wide' ? r.range(0.04, 0.14) : r.range(0.1, 0.28)) * R
  // The river comes closest beside the market.
  return [{ width, line: curve(u => off - bend * (1 - Math.cos((u / wave) * Math.PI)) * 0.8 + 0.25 * bend * Math.sin(u / (0.45 * R) + phase)) }]
}

/** Metres that hills add to the ground. */
function makeRelief({ relief: kind, sea, river }: Land, r: Rng, R: number, flip: number, tall: number, n: Noise, line: Pt[] | null): (u: number, v: number, d: number) => number {
  if (kind === 'flat') { const at: Pt = [r.range(-0.5, 0.5) * R, r.range(0.32, 0.58) * R * flip], up = (river === 'none' ? r.range(5, 11) : r.range(12, 24)) * tall; return sea === 'none' ? (u, v) => up * bump(Math.hypot(u - at[0], v - at[1]), 0.28 * R) : none }
  if (kind === 'hill') {
    const up = r.range(0.11, 0.16) * Math.min(R, 520), long = r.range(1.05, 1.7), scarp = r.range(0.45, 0.75)
    return (u, v) => { const l = Math.hypot(u / long, v / (v * flip > 0 ? scarp : 1.15)) / (0.82 * R) + n(u, v, R * 0.45, 4) * 0.1; return up * (0.72 * Math.exp(-l * l * 1.1) + 0.28 * Math.exp(-(l * l) * 9)) }
  }
  if (kind === 'ridge') {
    const up = r.range(0.11, 0.145) * Math.min(R, 560), turn = r.range(0, 6), arms = [0, r.range(1.8, 2.4), r.range(3.9, 4.5)].map((a): Pt[] => { const b = turn + a, w = r.range(-0.35, 0.35); return Array.from({ length: 9 }, (_, i): Pt => { const l = (i / 8) * 1.9 * R, t = b + (w * l) / R; return [Math.cos(t) * l, Math.sin(t) * l] }) })
    return (u, v) => { const l = Math.hypot(u, v) / R, d = Math.min(...arms.map(a => lineDistance([u, v], a))); return up * bump(d, (0.25 + 0.05 * n(u, v, R * 0.4, 6)) * R) * (1 - 0.3 * Math.min(1, l / 1.9)) }
  }
  if (kind === 'bowl') { const up = r.range(0.13, 0.19) * Math.min(R, 700); return (u, v, d) => up * smooth(0.2 * R, 1.45 * R, line ? d : Math.hypot(u, v * 1.4) + n(u, v, R * 0.5, 6) * 0.15 * R) }
  // The town lies between the water and the hill.
  if (kind === 'slope') { const up = r.range(0.2, 0.28) * Math.min(R, 700); return (u, v, d) => up * smooth(0.3 * R, 1.35 * R, (d < 1e4 ? d : v * flip + 0.55 * R) + n(u, v, R * 0.5, 6) * 0.1 * R) * (line && sea === 'none' && river !== 'loop' && sideOf([u, v], line) * flip < 0 ? 0.35 : 1) }
  // A long steep height on the other bank, or behind the town where there is no river.
  const up = r.range(0.14, 0.19) * Math.min(R, 380), at = r.range(-0.3, 0.3) * R, long = r.range(0.62, 0.85) * R, foot = r.range(0.1, 0.16) * R
  return (u, v, d) => {
    const l = !line ? -flip * v - 0.45 * R : river === 'loop' ? -flip * v - 1.15 * R : sideOf([u, v], line) * flip < 0 ? d : -1, along = Math.abs(u - at + n(u, v, R * 0.4, 6) * 0.15 * R)
    return l < 0 ? 0 : up * smooth(foot, foot + 0.14 * R, l) * (0.35 + 0.65 * smooth(1.05 * R, 0.55 * R, l)) * (0.25 + 0.75 * smooth(long * 1.6, long * 0.75, along))
  }
}
/** 1 to the left of a line that runs towards +u, -1 to the right. */
function sideOf([u, v]: Pt, line: readonly Pt[]): number {
  for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!; if ((u >= a[0] && u < b[0]) || i === line.length - 1) return (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]) > 0 ? 1 : -1 }
  return 1
}
