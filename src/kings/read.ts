import { tr } from '../core/lang.ts'
import { add, dist, scale, type Pt } from '../core/geom.ts'

/** Maps drawn in the program Canvas of Kings (`.mommap`). The file is plain JSON of somebody else, so nothing in it is taken on trust. */

/** Metres in a unit of such a map across the land, and metres of height for a unit of height: less, or the cliffs would be higher than the towers on them. */
export const UNIT = 5, RISE = 3.2

/** A thing put on the map: a house, a tree, a cart. */
export interface Item { /** `hut_tiles_a`, or the title of a workshop object in small letters. */ kind: string; /** From the Steam workshop. */ steam: boolean; at: Pt; /** Height the author gave it, in units. */ up: number; /** Degrees from east to north. */ turn: number; /** Size next to a usual one, along the thing and across it. */ long: number; wide: number; /** The kind of the quarter, road or wood that brought it. */ of: string }
export interface Path {
  /** `road`, `stone_wall_2`, `roof_tiles`, `ocean`. */
  kind: string
  /** One letter for the drawing of a road, by its pieces. */
  look?: string
  /** Bends are drawn as many short parts. A closed one does not repeat its first point. */
  line: Pt[]
  closed: boolean
  /** Units. */
  up: number
  cliffs: boolean
  /** Units across, where the author set it. */
  width?: number
  /** Corners as they were set, and whether a tower stands there. */
  knots: { at: Pt; tower: boolean; width?: number; up: number }[]
  /** Sizes of the pieces along the line, units. */
  pieces: number[]
}
export interface Kings { items: Item[]; paths: Path[] }

export class KingsError extends Error {}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
/** Things pushed far away by a slip of the hand are left out. */
const FAR = 2000, MOST = 400_000
const num = (v: unknown, usual: number, min = -FAR, max = FAR): number => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : usual)
const near = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= FAR
/** The map looks south along z, ours looks north along y. */
const place = (x: number, z: number): Pt => [x * UNIT, -z * UNIT]
const nameOf = (file: unknown): string => String(file ?? '').split('/').at(-1)!.replace(/\.tscn$/, '')

/** Whether a text looks like such a map; the whole of it is read later. */
export const isKings = (text: string): boolean => text.slice(0, 4000).includes('Canvas of Kings')

function itemOf(v: Json, of: string): Item | null {
  if (typeof v.filename !== 'string' || !near(v.position_x) || !near(v.position_z)) return null
  const steam = v.filename.startsWith('steam')
  return {
    kind: steam ? String(v.name ?? '').trim().toLowerCase().slice(0, 80) : nameOf(v.filename).replace(/^wo_/, ''), steam, of, at: place(v.position_x, v.position_z), up: num(v.position_y, 0, -100, 100),
    turn: num(v.rotation_y, 0, -1e5, 1e5), long: num(v.scale_x, 1, 0.05, 40), wide: num(v.scale_z, 1, 0.05, 40),
  }
}

/** A line through the corners, with the bends that the author gave to them. */
function bent(at: readonly Pt[], handles: ReadonlyMap<number, { in: Pt; out: Pt }>, closed: boolean): Pt[] {
  const out: Pt[] = [], n = at.length
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const k = (i + 1) % n, a = at[i]!, b = at[k]!, p = handles.get(i)?.out, q = handles.get(k)?.in
    out.push(a)
    if (!p && !q) continue
    const c = add(a, p ?? [0, 0]), d = add(b, q ?? [0, 0]), steps = Math.max(2, Math.min(30, Math.ceil((dist(a, c) + dist(c, d) + dist(d, b)) / 4)))
    for (let s = 1; s < steps; s++) { const t = s / steps, u = 1 - t; out.push(add(add(scale(a, u ** 3), scale(c, 3 * u * u * t)), add(scale(d, 3 * u * t * t), scale(b, t ** 3)))) }
  }
  if (!closed) out.push(at[n - 1]!)
  return out.filter((p, i) => !i || dist(p, out[i - 1]!) > 0.02)
}

export function readKings(text: string): Kings {
  let v: unknown
  try { v = JSON.parse(text) } catch { throw new KingsError(tr('The Canvas of Kings map is damaged.')) }
  if (!isObject(v) || !isObject(v.info) || v.info.application_name !== 'Canvas of Kings') throw new KingsError(tr('This is not a Canvas of Kings map.'))
  const items: Item[] = [], paths: Path[] = []
  let count = 0
  const enough = () => { if (++count > MOST) throw new KingsError(tr('The Canvas of Kings map is too large.')) }
  /** Everything inside a quarter, however deep it lies. */
  const gather = (x: unknown, of: string, deep: number): void => {
    if (deep > 8) return
    if (Array.isArray(x)) { for (const o of x) gather(o, of, deep + 1); return }
    if (!isObject(x)) return
    enough()
    if (typeof x.filename === 'string' && 'rotation_y' in x) { const o = itemOf(x, of); if (o) items.push(o); return }
    for (const o of Object.values(x)) if (typeof o === 'object') gather(o, of, deep + 1)
  }
  const pathOf = (p: Json, deep: number): void => {
    enough()
    const kind = nameOf(p.filename).replace(/^pa[a-z]*_/, ''), all = list(p.main_points).filter(isObject).filter(q => near(q.x) && near(q.z)).map(q => place(q.x as number, q.z as number)), marks = list(p.points_objects).filter(isObject)
    const repeated = all.length > 2 && dist(all[0]!, all.at(-1)!) < 0.05, closed = p.is_closed === true || (repeated && !kind.startsWith('road')), at = repeated ? all.slice(0, -1) : all
    const handles = new Map(list(p.in_out_handles).filter(isObject).map(h => { const i = num(h.point_idx, -1), off = (x: unknown, z: unknown): Pt => place(num(x, 0), num(z, 0)); return [i, { in: off(h.in_x, h.in_z), out: off(h.out_x, h.out_z) }] as const }))
    // The first corner of a closed line may keep one of its two bends at the repeated last one.
    const last = handles.get(all.length - 1)
    if (repeated && last) { const first = handles.get(0); handles.set(0, { in: dist(last.in, [0, 0]) > 0.01 ? last.in : first?.in ?? [0, 0], out: first && dist(first.out, [0, 0]) > 0.01 ? first.out : last.out }) }
    if (at.length > 1) {
      const look = kind === 'road' ? list(p.lines_objects).filter(isObject).flatMap(l => list(l.objects)).filter(isObject).map(o => /^wo_road_([a-z])$/.exec(nameOf(o.filename))?.[1]).find(Boolean) : undefined
      const line = bent(at, handles, repeated || closed), width = typeof p.width === 'number' && p.width > 0 && p.width < 100 ? { width: p.width } : {}
      paths.push({
        kind, ...(look ? { look } : {}), line, closed, up: num(p.height_changing_position_y, 0, -100, 100), cliffs: p.has_cliffs === true, ...width,
        knots: at.map((q, i) => { const m = marks[i], w = m && num(m.scale_custom_x, 0, 0, 100); return { at: q, tower: nameOf(m?.filename).includes('tower'), up: num(m?.position_y, 0, -100, 100), ...(w ? { width: w } : {}) } }),
        pieces: list(p.lines_objects).filter(isObject).flatMap(l => list(l.objects)).filter(isObject).map(o => num(o.scale_z, 1, 0.05, 40)),
      })
    }
    for (const k of ['area_objects', 'lines_custom_objects']) gather(p[k], kind, 0)
    if (deep < 4) for (const s of list(p.sub_paths)) if (isObject(s)) pathOf(s, deep + 1)
  }
  for (const o of list(v.objects)) if (isObject(o)) { enough(); const i = itemOf(o, ''); if (i) items.push(i) }
  for (const p of list(v.paths)) if (isObject(p)) pathOf(p, 0)
  return { items, paths }
}
