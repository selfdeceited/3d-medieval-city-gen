import { bodyOf, bodyRadius, isOpen, type Crown, type Shape, type Tone, type Turret } from '../core/crowns.ts'
import { dist, lineDistance, pointInRing, signedArea, type Pt, type Ring } from '../core/geom.ts'
import { areaOf, common } from '../plan/poly.ts'
import { houses, type Home } from './houses.ts'
import { UNIT, type Item, type Kings } from './read.ts'

/** Towers by their titles: the shape of the top, its reach in units and its tone, measured on finished pictures. */
const TOWERS: readonly (readonly [RegExp, Crown, number, Tone?])[] = [[/^lighthouse2/, 'skirt', 1.57, 'mid'], [/star tower/, 'star', 1.75, 'mid'], [/oriental tower/, 'tiers', 0.56, 'pale'], [/church dome/, 'dome', 0.46], [/pentagon/, 'penta', 1.5], [/stone tower variant/, 'tent', 1.02], [/tower/, 'cone', 0.94]]
/** The roofs of wall towers by the last letter of their name; `d` is as dark as the houses. */
const ROOFS: Record<string, Tone> = { _b: 'pale', _c: 'mid' }
const toned = (tone: Tone | undefined) => (tone ? { tone } : {})
const NONE = /ruin|broken|lighthouse(?!2)/
function towerOf(o: Item): Shape | null {
  const turn = (o.turn * Math.PI) / 180, by = (o.long + o.wide) / 2, wall = /^wall_stone_tower_([abc])(_[bcd])?/.exec(o.kind)
  if (wall) return { at: o.at, turn, r: { a: 4.3, b: 4.75, c: 3.8 }[wall[1] as 'a' | 'b' | 'c'] * by, form: wall[1] === 'c' ? (wall[2] ? 'peak' : 'square') : wall[2] ? 'cone' : 'round', ...toned(ROOFS[wall[2] ?? '']) }
  const known = o.steam && !NONE.test(o.kind) ? TOWERS.find(([r]) => r.test(o.kind)) : undefined
  return known ? { at: o.at, turn, r: known[2] * UNIT * by, form: known[1], ...toned(known[3]) } : null
}

/** At least this much of a tower lies on the house whose turret it is. */
const SHARE = 0.5
/** How far a turret may reach over the wall of its house, metres, and how much smaller it may be made for that. */
const OVER = 1, LEAST = 0.62

/** Moves a turret inwards, as far as it takes to stand on its house; null when the house is too small for it. */
function seated(t: Shape, ring: Ring): Shape | null {
  const b = bodyRadius(t), depth = (p: Pt) => (pointInRing(p, ring) ? lineDistance(p, ring, true) : -1)
  let at = t.at, d = depth(at)
  for (let i = 0; i < 24 && d < b - OVER && dist(at, t.at) < b * 0.7; i++) {
    const next = Array.from({ length: 12 }, (_, k): Pt => [at[0] + Math.cos((k * Math.PI) / 6) * 0.25, at[1] + Math.sin((k * Math.PI) / 6) * 0.25]).map(p => ({ p, d: depth(p) })).reduce((x, y) => (y.d > x.d ? y : x))
    if (next.d <= d + 0.01) break
    at = next.p; d = next.d
  }
  const k = Math.min(1, (d + OVER) / b)
  return k < LEAST ? null : { ...t, at, r: t.r * k }
}

/** Houses with what stands on them. A tower drawn on a house is a turret of it; elsewhere it is a building of its own, or a tower like those of the walls. */
export function crowned(k: Kings): { homes: Home[]; turrets: Turret[]; taken: ReadonlySet<Item> } {
  const all = k.items.flatMap(o => { const t = towerOf(o); return t ? [{ o, t }] : [] }).sort((a, b) => b.t.r - a.t.r), first = houses(k), taken = new Set<Item>()
  const on: Shape[] = [], lone: Shape[] = [], over: Shape[] = [], hosts = (t: Shape) => first.find(h => pointInRing(t.at, h.ring) && h.make !== 'stump' && h.make !== 'ruin')
  for (const { o, t } of all) {
    const below = lone.find(l => dist(l.at, t.at) < bodyRadius(l) * 0.7)
    if (below) { taken.add(o); if (isOpen(below.form) && over.every(p => dist(p.at, t.at) > p.r)) { const s = seated(t, bodyOf(below)); if (s) over.push({ ...s, r: Math.min(s.r, below.r * 0.8) }) } continue }
    // Two towers in one place are a tower and its roof.
    const twin = on.findIndex(p => dist(p.at, t.at) < p.r * 0.5)
    if (twin >= 0) { taken.add(o); if (isOpen(on[twin]!.form) && !isOpen(t.form)) on[twin] = { ...on[twin]!, form: t.form, ...toned(t.tone) }; continue }
    const home = hosts(t), body = bodyOf(t), seat = home && areaOf(common([body], [home.ring])) >= SHARE * signedArea(body) ? seated(t, home.ring) : null
    if (seat) { on.push(seat); taken.add(o) } else if (o.steam) { lone.push(t); taken.add(o) }
  }
  const homes = lone.length ? houses(k, lone.map(t => ({ ring: bodyOf(t), make: t.form === 'dome' ? 'dome' : 'tower' }))) : first
  const find = (p: Pt) => homes.findIndex(h => pointInRing(p, h.ring))
  const turrets = [...lone.map(t => ({ ...t, whole: true as const })), ...over, ...on].flatMap((t): Turret[] => { const house = find(t.at); return house < 0 || ('whole' in t && homes[house]!.make !== 'tower' && homes[house]!.make !== 'dome') ? [] : [{ ...t, house }] })
  return { homes, turrets, taken }
}
