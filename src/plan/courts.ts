import { dist, lerp, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { housesAlong } from '../core/longhouse.ts'
import { Rng } from '../core/random.ts'
import type { Block } from './blocks.ts'
import { middle } from './districts.ts'
import { boxOf, cornerOf } from './faces.ts'
import { Run } from './passage.ts'
import { areaOf, cut, join, pieces, simplify, swell } from './poly.ts'

export interface Court { houses: { ring: Ring; front: number; /** Families that live in it. */ homes: number }[]; /** The yard they share. */ yard: Ring }

/** Metres from the street to the wall, and the width of the way into the yard. */
const ASIDE = 0.7, WAY = 3.6
/** A smaller yard would be a well without light. */
const YARD = 90, ROOM = 7
/** Square metres of ground for one family in a long house. */
const FAMILY = 95

/** Long houses that close a block around one yard, or null where the block is too small, too large or too crooked for them. */
export function courtOn(block: Block, share: number, size: number, seed: number): Court | null {
  const c = middle(block.ring), r = new Rng(seed, 28, Math.round(c[0]), Math.round(c[1])), roll = r.next(), box = boxOf(block.ring)
  if (roll >= share || block.district.kind === 'suburb') return null
  const deep = Math.min(r.range(7.6, 9.6) * Math.sqrt(size), (box.wide - 2 * ASIDE - ROOM) / 2)
  if (deep < 6 || signedArea(block.ring) > 9000) return null
  const mid = pieces(swell([block.ring], -(ASIDE + deep / 2))), line = mid.length === 1 && mid[0]!.length === 1 ? simplify(mid[0]![0]!, 0.7, true) : []
  if (line.length < 3 || line.some((_, i) => cornerOf(line, i) < 0.9)) return null
  // The way into the yard is somewhere on the longest side, and the houses go from it around the block.
  const longest = line.map((p, i) => dist(p, line[(i + 1) % line.length]!)).reduce((best, l, i, all) => (l > all[best]! ? i : best), 0), a = line[longest]!, b = line[(longest + 1) % line.length]!, door = lerp(a, b, r.range(0.38, 0.62))
  const run = new Run([door, ...line.slice(longest + 1), ...line.slice(0, longest + 1), door]), bends = run.at.slice(1, -1), L = run.length - WAY / 2, stops: number[] = [WAY / 2]
  while (stops.at(-1)! < L - 1) {
    const from = stops.at(-1)!, want = from + r.range(22, 42) * Math.sqrt(size)
    // A cut keeps away from corners, or a house would be a stump.
    const at = [0, 3, -3, 6, -6, 9, -9, 12].map(d => want + d).find(s => s > from + 9 && bends.every(q => Math.abs(q - s) > deep / 2 + 3.5))
    stops.push(at === undefined ? L : at > L - 13 ? L : at)
  }
  const part = (s: number, e: number): Pt[] => [run.point(s), ...run.line.filter((_, i) => i && i < run.line.length - 1 && run.at[i]! > s && run.at[i]! < e), run.point(e)]
  const rings = stops.slice(1).flatMap((e, i) => housesAlong(part(stops[i]!, e), deep)), all = join([], ...rings.map(o => [o])), sum = rings.reduce((s, o) => s + signedArea(o), 0)
  if (!rings.length || areaOf(cut(all, [block.ring])) > 0.3 || sum - areaOf(all) > 0.3 || rings.some(o => signedArea(o) < 45)) return null
  const yard = pieces(cut(swell([block.ring], -(ASIDE + deep - 0.4)), all)).sort((x, y) => areaOf(y) - areaOf(x))[0]
  if (!yard || areaOf(yard) < YARD) return null
  // Walls on the street come first in an outline.
  return { yard: yard[0]!, houses: rings.map(ring => { const outer = ring.slice(0, ring.length / 2 - 1).map((p, i) => dist(p, ring[i + 1]!)); return { ring, front: outer.indexOf(Math.max(...outer)), homes: Math.max(1, Math.round(signedArea(ring) / (FAMILY * size))) } }) }
}
