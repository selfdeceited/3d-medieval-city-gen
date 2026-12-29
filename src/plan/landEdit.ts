import { tr } from '../core/lang.ts'
import { add, dist, lineDistance, sub, type Pt } from '../core/geom.ts'
import { MOST, WINDING, type Backwater, type Brief, type Hill, type HillLook, type Oxbow, type Ravine, type Ridge, type Stream } from './brief.ts'
import type { Change, Edit, Place } from './edit.ts'
import type { Plan } from './plan.ts'
import { bendAt } from './oxbows.ts'
import { simplify } from './poly.ts'
import { middle } from './names.ts'
import { nearestOn } from './spans.ts'

/** Shapes of the land that are drawn one by one: ridges, ravines, old and quiet arms of a river. */
export const LAND_KINDS = ['ridge', 'ravine', 'oxbow', 'backwater'] as const
type LandKind = (typeof LAND_KINDS)[number]
export const isLand = (k: string | undefined): k is LandKind => (LAND_KINDS as readonly string[]).includes(k!)

/** What of a hill can be changed. */
export const HILL_SET = ['radius', 'height', 'long', 'turn', 'top', 'steep', 'rough', 'name'] as const
const FIELDS: Record<LandKind, readonly string[]> = { ridge: ['width', 'height', 'top', 'steep', 'rough', 'name'], ravine: ['width', 'depth', 'wind', 'brook'], oxbow: ['width'], backwater: ['radius'] }

const look = ({ top, steep, rough }: HillLook): Pick<Place, 'top' | 'steep' | 'rough'> => ({ top: top ?? 'round', steep: steep ?? 1, rough: rough ?? 0 })
export const hillLook = (h: Hill): Pick<Place, 'top' | 'steep' | 'rough' | 'long' | 'turn'> => ({ ...look(h), long: h.long ?? 1, turn: h.turn ?? 0 })

/** Places of these shapes on a settled draft. */
export function landPlaces({ brief: b }: Plan): Place[] {
  return [
    ...(b.ridges ?? []).map((o, i, all): Place => ({ key: `ridge:${i}`, kind: 'ridge', name: o.name ?? (all.length > 1 ? tr('Ridge {0}', i + 1) : tr('Ridge')), called: o.name ?? '', at: middle(o.line), removable: true, width: o.width, height: o.height, line: o.line, ...look(o) })),
    ...(b.ravines ?? []).map((o, i, all): Place => ({ key: `ravine:${i}`, kind: 'ravine', name: all.length > 1 ? tr('Ravine {0}', i + 1) : tr('Ravine'), at: middle(o.line), removable: true, width: o.width, depth: o.depth, wind: o.wind ?? WINDING, brook: !!o.brook, line: o.line })),
    ...(b.oxbows ?? []).map((o, i, all): Place => ({ key: `oxbow:${i}`, kind: 'oxbow', name: all.length > 1 ? tr('Oxbow lake {0}', i + 1) : tr('Oxbow lake'), at: middle(o.line), removable: true, width: o.width, line: o.line })),
    ...(b.backwaters ?? []).map((o, i, all): Place => ({ key: `backwater:${i}`, kind: 'backwater', name: all.length > 1 ? tr('Backwater {0}', i + 1) : tr('Backwater'), at: o.at, removable: true, radius: o.radius })),
  ]
}

interface Tools { i: number; fail: (text: string) => never; lost: () => never; limit: (n: number, most: number, of: string) => void; bent: (line: readonly Pt[]) => Pt[] | null }

/** The usual form of a hill needs no words in the brief. */
export function shaped<T extends HillLook>(o: T): T {
  const out = { ...o }
  if (out.top === 'round') delete out.top
  if (out.steep === 1) delete out.steep
  if (!out.rough) delete out.rough
  return out
}

/** An edit of one of these shapes. */
export function changedLand(p: Plan, e: Exclude<Edit, { do: 'town' }>, b: Brief, kind: LandKind, { i, fail, lost, limit, bent }: Tools): Brief {
  const R = p.site.ground, between = (v: number, a: number, z: number) => Math.round(Math.max(a, Math.min(z, v)))
  const only = (to: Change) => { const odd = Object.keys(to).find(o => !FIELDS[kind].includes(o)); if (odd) fail(`The place “${'key' in e ? e.key : ''}” has no property ${odd}. There are: ${FIELDS[kind].join(', ')}.`) }
  if (e.do === 'set') only(e.to)
  const course = (line?: Pt[]): Pt[] => (!line || line.length < 2 ? fail(`A ${kind} needs at least two points: line.`) : simplify(line, 1)), spot = (at?: Pt): Pt => at ?? fail('A place is needed: at.')
  if (kind === 'ridge') {
    const ridges = (b.ridges ?? []).map((o): Ridge => ({ ...o }))
    if (e.do === 'add') { limit(ridges.length, MOST.ridges, tr('ridges##no more than')); ridges.push({ line: course(e.line), width: between(0.8 * R, 140, 1100), height: between(0.16 * R, 20, 140), top: 'sharp', rough: 0.6 }) }
    else {
      const old = ridges[i] ?? lost()
      if (e.do === 'remove') ridges.splice(i, 1)
      else if (e.do === 'move') old.line = bent(old.line) ?? lost()
      else { const { name = old.name ?? '', width = old.width, height = old.height, top = old.top, steep = old.steep, rough = old.rough } = e.to, { name: _, ...rest } = old; ridges[i] = shaped({ ...rest, width, height, ...(top ? { top } : {}), ...(steep === undefined ? {} : { steep }), ...(rough === undefined ? {} : { rough }), ...(name.trim() ? { name: name.trim() } : {}) }) }
    }
    return { ...b, ridges }
  }
  if (kind === 'ravine') {
    const ravines = (b.ravines ?? []).map((o): Ravine => ({ ...o }))
    if (e.do === 'add') {
      limit(ravines.length, MOST.ravines, tr('ravines##no more than'))
      const line = course(e.line), width = between(0.09 * R, 28, 60)
      // One that opens into a river has a stream of its own.
      const wet = p.site.rivers.some(o => !o.still && !o.brook && [line[0]!, line.at(-1)!].some(q => lineDistance(q, o.line) < o.width / 2 + 1.2 * width + 20))
      ravines.push({ line, width, depth: between(0.25 * width, 7, 15), ...(wet ? { brook: true } : {}) })
    } else {
      const old = ravines[i] ?? lost()
      if (e.do === 'remove') ravines.splice(i, 1)
      else if (e.do === 'move') old.line = bent(old.line) ?? lost()
      else { const { width = old.width, depth = old.depth, brook = !!old.brook, wind = old.wind } = e.to; ravines[i] = { line: old.line, width, depth, ...(brook ? { brook } : {}), ...(wind === undefined || wind === WINDING ? {} : { wind }) } }
    }
    return { ...b, ravines }
  }
  if (kind === 'oxbow') {
    const oxbows = (b.oxbows ?? []).map((o): Oxbow => ({ ...o }))
    if (e.do === 'add') { limit(oxbows.length, MOST.oxbows, tr('oxbow lakes##no more than')); oxbows.push(e.line ? { line: course(e.line), width: bendAt(middle(e.line), p.site.rivers).width } : bendAt(spot(e.at), p.site.rivers)) }
    else {
      const old = oxbows[i] ?? lost()
      if (e.do === 'remove') oxbows.splice(i, 1)
      else if (e.do === 'move') { const by = sub(e.at, middle(old.line)); old.line = e.key.split(':')[2] === undefined ? old.line.map((q): Pt => { const [x, y] = add(q, by); return [Math.round(x), Math.round(y)] }) : bent(old.line) ?? lost() }
      else old.width = e.to.width ?? old.width
    }
    return { ...b, oxbows }
  }
  const backwaters = (b.backwaters ?? []).map((o): Backwater => ({ ...o }))
  if (e.do === 'add') { limit(backwaters.length, MOST.backwaters, tr('backwaters##no more than')); backwaters.push({ at: spot(e.at), radius: between(0.05 * R + 10, 16, 50) }) }
  else {
    const old = backwaters[i] ?? lost()
    if (e.do === 'remove') backwaters.splice(i, 1)
    else if (e.do === 'move') old.at = e.at
    else old.radius = e.to.radius ?? old.radius
  }
  return { ...b, backwaters }
}

/** Backwaters go along with their river when it moves, and away with it. `now` has a river under the same number as `was`. */
export function besideRivers(b: Brief, was: readonly Stream[], now: readonly Stream[], gone = -1): Pick<Brief, 'backwaters'> {
  if (!b.backwaters?.length || !was.length) return {}
  return { backwaters: b.backwaters.flatMap((o): Backwater[] => {
    const near = was.map((r, n) => ({ n, at: nearestOn(o.at, r.line), w: r.width / 2 })).sort((x, y) => dist(x.at, o.at) - x.w - dist(y.at, o.at) + y.w)[0]!
    if (near.n === gone) return []
    const to = now[near.n], q = to && nearestOn(near.at, to.line)
    return !q || dist(q, near.at) < 1 ? [o] : [{ ...o, at: add(o.at, sub(q, near.at)).map(v => Math.round(v * 10) / 10) as unknown as Pt }]
  }) }
}
