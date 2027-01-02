import { dist, lineDistance, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { Rng } from '../core/random.ts'
import { divide, middle, open, stretch, toilOn, type District, type Manner } from './districts.ts'
import { halve } from './faces.ts'
import { forecourt } from './castle.ts'
import type { Plan } from './plan.ts'
import { areaOf, band, cut, edgeDistance, grow, inShape, join, pieces, simplify, soften, type Shape } from './poly.ts'
import { CHAIN_ROOM, discOf, roomsOf } from './port.ts'
import { rims } from './greens.ts'
import { ditch } from './moats.ts'
import { isMain, widthOf } from './roads.ts'
import { ownWays } from './ways.ts'
import { glacis } from './site.ts'

export interface Lane { line: Pt[]; width: number; /** Drawn by hand. */ own?: true; /** Paving where two streets meet at a sharp angle, not a way. */ apron?: true }
/** Land between streets. */
export interface Block {
  district: District
  ring: Ring
  /** Stages of growth since it was built; 0 is the youngest part. */
  age: number
  /** 1 at a market, 0 at the edge of the town. */
  near: number
}

/** What lies along a town wall on both sides stays free: the wall itself is up to five metres thick. */
export const WALL_GAP = 6.5
/** Free ground before the wall of a castle that is not the main one. */
export const ASIDE = 11
const disc = ([x, y]: Pt, r: number): Ring => Array.from({ length: 12 }, (_, i): Pt => [x + Math.cos((i * Math.PI) / 6) * r, y + Math.sin((i * Math.PI) / 6) * r])

/** Land that belongs to something else than houses. */
export function reserved(p: Plan): Shape {
  return join([], ...[...p.walls.map(w => w.line), ...(p.old?.lines ?? [])].map(l => band(l, 2 * WALL_GAP, true)), ...[...p.towers, ...(p.old?.towers ?? [])].map(t => [disc(t, 8.5)]), ...[...p.gates, ...(p.old?.gates ?? [])].map(g => [disc(g.at, 14)]), ...(p.castle ? [band([...p.castle, p.castle[0]!], 2 * glacis(p.brief), true)] : []), ...(p.castle && p.castleGate ? [[forecourt({ ring: p.castle, gate: p.castleGate })]] : []), ...p.castles.slice(1).flatMap(c => [grow([c.ring], ASIDE), [forecourt(c)]]),
    ...[...p.harbours.map(h => h.piers), ...p.wharves].flatMap(l => l.map(q => band(q, 12))), ...p.bridges.map(b => band(b.line, b.width + 3)), ...roomsOf(p).map(r => grow([r], 1.5)), ditch(p.moats), ...p.chains.flatMap(c => c.line.flatMap((q, i) => (c.towers[i] ? [[discOf(q, CHAIN_ROOM)]] : []))))
}

/** Where the town is busiest: at its markets, each as far as its part reaches. */
export function nearness(p: Plan): (at: Pt) => number {
  const all = p.nuclei.map((n, i) => ({ at: n.at, reach: Math.max(90, p.site.R * 0.95 * Math.sqrt(Math.min(1, n.share))) * (i && n.kind !== 'market' ? 0.7 : 1) }))
  return at => Math.max(0, ...all.map(n => 1 - dist(at, n.at) / n.reach))
}

/** Small towns have fewer people on a hectare, so their lots are wider. */
export const roomOf = (p: Plan): number => Math.max(0.97, Math.min(1.5, ((130 * (p.facts.hectares - p.suburbs.reduce((s, o) => s + (o.wish === undefined ? 0 : areaOf(o.shape) / 1e4), 0))) / p.brief.population) ** 0.9))

const laneWidth = (m: Manner): number => (m === 'crooked' ? 3 : m === 'usual' ? 4.4 : 4.8)

/** A corner sharper than this, in radians, is paved up to the place where the land between the streets is `TIP` wide. */
const SHARP = 0.72, TIP = 6.5, FAR_TIP = 22

/** Nobody can build on the sharp tip of a block, so it belongs to the junction. */
export function blunt(blocks: readonly Block[], streets: readonly Lane[]): { blocks: Block[]; aprons: Lane[] } {
  const aprons: Lane[] = []
  const out = blocks.flatMap(b => {
    if (b.district.kind === 'suburb') return [b]
    const r = b.ring, tips: Shape[] = []
    for (const [i, q] of r.entries()) {
      const a = r.at(i - 1)!, c = r[(i + 1) % r.length]!, la = dist(a, q), lc = dist(c, q)
      if (Math.min(la, lc) < 4) continue
      const u: Pt = [(a[0] - q[0]) / la, (a[1] - q[1]) / la], v: Pt = [(c[0] - q[0]) / lc, (c[1] - q[1]) / lc], turn = Math.atan2(v[0] * u[1] - v[1] * u[0], u[0] * v[0] + u[1] * v[1])
      if (turn <= 0.05 || turn > SHARP) continue
      const sum: Pt = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(...sum), w: Pt = [sum[0] / l, sum[1] / l], far = Math.min(FAR_TIP, TIP / (2 * Math.tan(turn / 2))), wide = 2 * far * Math.tan(turn / 2)
      const at = (along: number, side = 0): Pt => [q[0] + w[0] * along - w[1] * side, q[1] + w[1] * along + w[0] * side]
      if (![u, v].every(e => onStreet([q[0] + e[0] * 3, q[1] + e[1] * 3], streets))) continue
      tips.push([[at(-1), at(far, -wide), at(far, wide)]].map(t => (signedArea(t) < 0 ? t.reverse() : t)))
      // The round end of the paving reaches the cut.
      if (far - wide / 2 > 1) aprons.push({ line: [at(0), at(far - wide / 2)], width: wide, apron: true })
    }
    if (!tips.length) return [b]
    return pieces(cut([r], join(...tips))).filter(s => areaOf(s) > 45).map(s => simplify(s[0]!, 0.12, true)).filter(s => s.length > 2).map(ring => ({ ...b, ring }))
  })
  return { blocks: out, aprons }
}

/** Cuts every district into blocks by side streets. */
export function layLanes(p: Plan): { lanes: Lane[]; blocks: Block[] } {
  const laid = cutLanes(p)
  if (!p.equipped) return laid
  const { blocks, aprons } = blunt(laid.blocks, streetsOf(p, laid.lanes))
  return { lanes: [...laid.lanes, ...aprons], blocks }
}

/** Where a road ends inside a village, a lane goes on to the fields. Else one block would lie around the end like a horseshoe. */
function tails(p: Plan, shape: Shape, width: number): Lane[] {
  return p.roads.filter(isMain).flatMap((r): Lane[] => ([r.line, [...r.line].reverse()] as const).flatMap((l): Lane[] => {
    const [a, b] = [l.at(-1)!, l.at(-2)!], long = dist(a, b)
    if (long < 0.5 || edgeDistance(a, shape) > widthOf(r) + 2 || p.roads.some(o => o !== r && lineDistance(a, o.line) < 1)) return []
    const u: Pt = [(a[0] - b[0]) / long, (a[1] - b[1]) / long], at = (t: number): Pt => [a[0] + u[0] * t, a[1] + u[1] * t], first = [4, 8, 12].find(t => inShape(at(t), shape))
    if (!first) return []
    let far = first
    while (far < 200 && inShape(at(far + 4), shape)) far += 4
    return [{ line: [a, at(far + 5)], width }]
  }))
}

function cutLanes(p: Plan): { lanes: Lane[]; blocks: Block[] } {
  const { brief } = p, busy = nearness(p), taken = reserved(p), lanes: Lane[] = [], blocks: Block[] = [], size = brief.houses ?? 1, spare = brief.lanes ?? 1
  const roomy = roomOf(p), toil = toilOn(p.site)
  const quick = (ring: Ring, path: readonly Pt[]): number[] => halve(ring, path).map(signedArea)
  for (const d of p.districts) {
    const age = d.kind === 'suburb' ? 0 : p.stages.length - 1 - d.stage, width = laneWidth(d.manner) * spare, suburb = d.kind === 'suburb'
    const goal = (at: Pt): number => (typeof d.manner === 'object' ? 0.8 * d.manner.across * d.manner.along : (d.manner === 'crooked' ? 2700 : 5200 - 1500 * busy(at)) * (size * roomy) ** 0.8)
    const own: Lane[] = d.own === 'village' ? tails(p, d.shape, width) : [], whole = pieces(cut(d.shape, own.length ? join(taken, ...own.map(l => band(l.line, l.width, true))) : taken)).filter(s => areaOf(s) > 30)
    for (const part of whole) {
      const queue: Shape[] = [part]
      while (queue.length) {
        const f = queue.pop()!
        if (f.length > 1) {
          // Something stands in the middle: a way leads to it.
          const way = open(f), rest = way ? pieces(cut(f, band(stretch(way, 1), 0.1))) : []
          if (way && rest.reduce((s, r) => s + r.length, 0) < f.length + rest.length - 1) { own.push({ line: way, width }); queue.push(...rest) } else queue.push([f[0]!])
          continue
        }
        const ring = f[0]!, c = middle(ring), area = signedArea(ring)
        if ((suburb && !d.own) || area < 1.65 * goal(c)) continue
        const way = divide(ring, new Rng(brief.seed, 21, Math.round(c[0]), Math.round(c[1])), d.manner, quick, toil)
        if (!way) continue
        const line = soften(simplify(way, 0.5), 1)
        own.push({ line, width })
        queue.push(...halve(ring, line).filter(r => r.length > 2 && signedArea(r) > 1).map(r => [r]))
      }
    }
    lanes.push(...own)
    const free = own.length ? cut(whole.flat(), join([], ...own.map(l => band(stretch(l.line, 1), l.width, true)))) : whole.flat()
    for (const s of pieces(free)) if (areaOf(s) > 45) { const ring = simplify(s[0]!, 0.12, true); if (ring.length > 2) blocks.push({ district: d, ring, age, near: busy(middle(ring)) }) }
  }
  // The paths lie on the greens, so they take nothing from the blocks.
  lanes.push(...rims(p))
  const ways = ownWays(p, lanes)
  if (!ways.length) return { lanes, blocks }
  const bed = join([], ...ways.map(l => band(stretch(l.line, 1), l.width, true)))
  return { lanes: [...lanes, ...ways], blocks: blocks.flatMap(b => {
    const rest = cut([b.ring], bed)
    if (Math.abs(areaOf(rest) - areaOf([b.ring])) < 0.5) return [b]
    return pieces(rest).filter(s => areaOf(s) > 45).map(s => simplify(s[0]!, 0.12, true)).filter(r => r.length > 2).map(ring => ({ ...b, ring, near: busy(middle(ring)) }))
  }) }
}

/** Every street of the town with its width, main roads first. */
export const streetsOf = (p: Plan, lanes: readonly Lane[]): Lane[] => [...p.roads.map(r => ({ line: r.line, width: widthOf(r) })), ...lanes]
export const onStreet = (at: Pt, streets: readonly Lane[], slack = 1.2): boolean => streets.some(s => lineDistance(at, s.line) < s.width / 2 + slack)
