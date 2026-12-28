/**
 * Things and buildings made by description. A model is data: a list of simple parts, never code.
 * Axes of a model: x is its front, y runs along it to the left, z is up; metres, the ground is z = 0.
 */
export type V = readonly [number, number, number]
type Two = readonly [number, number]

/** What a part is made of, in words for whoever writes a model; build/models knows the materials of the scene. */
export const SKINS = {
  wood: '#7a583a', planks: '#8a6a48', logs: '#8c6a45', plaster: '#e6dcc6', stone: '#a39c8f', brick: '#a8563c', tile: '#a9502f', slate: '#5c6470', shingle: '#7d6a55', thatch: '#c2a35c', turf: '#6f8a45',
  metal: '#5b5f66', glass: '#2c3844', lamp: '#ffc46b', glow: '#7fd4ff', cloth: '#c9b48a', plain: '#b8ab98',
} as const
export type Skin = keyof typeof SKINS

interface Common {
  /** For whoever changes the model later. */
  name?: string
  /** Middle of the foot of the part. */
  at?: V
  /** Degrees: `turn` around z from front to left, then `tilt` leans the top to the front, `roll` leans it to the right. */
  turn?: number
  tilt?: number
  roll?: number
  skin?: Skin
  colour?: string
  /** The same part once more on the other side of the model: across x, across y, or both ways. */
  mirror?: 'x' | 'y' | 'xy'
  /** A row of the same part. */
  row?: { count: number; step: V }
  /** The same part around an axis through `centre`. `span` in degrees, 360 is a full circle. */
  ring?: { count: number; axis?: 'x' | 'y' | 'z'; centre?: V; span?: number }
}
export type Shape =
  | { shape: 'box'; size: V; /** Size of the top against the foot, 0 makes a pyramid. */ taper?: number }
  | { shape: 'tube'; radius: number; top?: number; high: number; sides?: number }
  | { shape: 'ball'; radius: number; high?: number }
  | { shape: 'dome'; radius: number; form?: 'half' | 'pointed' | 'onion' }
  /** `size` is the walls below; `over` is how far the eaves hang past them. The ridge runs along y, or along x. */
  | { shape: 'roof'; size: V; form?: 'gable' | 'hip' | 'shed'; over?: number; ridge?: 'x' | 'y'; gable?: { skin?: Skin; colour?: string } }
  /** From `at` to `to`; `thin` is the thickness at the far end. */
  | { shape: 'beam'; to: V; thick: number; thin?: number; round?: boolean }
  | { shape: 'slab'; outline: readonly Two[]; high: number }
  /** Stands upright, its axle along y. */
  | { shape: 'wheel'; radius: number; width?: number }
  /** Corners around `at`; seen from both sides. One that `hangs` moves in the wind below its highest corner. */
  | { shape: 'cloth'; points: readonly V[]; hangs?: boolean }
  /** Flat on a wall that looks to the front: width and height. */
  | { shape: 'door'; size: Two; form?: 'flat' | 'arch' }
  | { shape: 'window'; size: Two; form?: 'flat' | 'arch' | 'round' }
  /** Merlons on the edge of a rectangle or a circle. */
  | { shape: 'battlements'; size?: Two; radius?: number; high?: number }
  /** They rise from the front to the back. */
  | { shape: 'steps'; size: V }
  | { shape: 'barrel' | 'crate' | 'sack' | 'basket'; scale?: number }
export type Part = Common & Shape
export type Sort = 'thing' | 'building'
export interface Model {
  id: string
  title: string
  sort: Sort
  /** Stands on the water. */
  floats?: true
  parts: Part[]
}

export const MOST_PARTS = 120, MOST_COPIES = 1500, MOST_MODELS = 60
export const REACH_OF: Record<Sort, V> = { thing: [16, 16, 25], building: [60, 60, 90] }
export const isModelId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+){0,8}$/.test(v) && v.length <= 48

export class ModelError extends Error {}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const among = <T extends string>(v: unknown, list: readonly T[], what: string): T => { if (!list.includes(v as T)) throw new ModelError(`${what}: there is no “${String(v).slice(0, 40)}”. There are: ${list.join(', ')}.`); return v as T }
const round = (v: number) => Math.round(v * 1000) / 1000 + 0
function num(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ModelError(`${what}: a number is needed.`)
  if (v < min || v > max) throw new ModelError(`${what}: ${v} is outside the limits ${min}…${max}.`)
  return round(v)
}
function nums(v: unknown, what: string, count: number, min: number, max: number): number[] {
  if (!Array.isArray(v) || v.length !== count) throw new ModelError(`${what}: numbers needed: ${count}.`)
  return v.map(x => num(x, what, min, max))
}
const colour = (v: unknown, what: string): string => { if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) throw new ModelError(`${what}: a colour is written as #a0b1c2.`); return v.toLowerCase() }

const FAR = 100, SMALL = 0.01
/** Shape fields: how each is read. Everything not named here is refused, so that a slip is not lost silently. */
type Read = (v: unknown, what: string) => unknown
const len: Read = (v, w) => num(v, w, SMALL, FAR), size3: Read = (v, w) => nums(v, w, 3, SMALL, FAR), size2: Read = (v, w) => nums(v, w, 2, SMALL, FAR), spot: Read = (v, w) => nums(v, w, 3, -FAR, FAR), flag: Read = (v, w) => { if (typeof v !== 'boolean') throw new ModelError(`${w}: true or false.`); return v }
const of = <T extends string>(...list: T[]): Read => (v, w) => among(v, list, w)
const skin: Read = (v, w) => among(v, Object.keys(SKINS) as Skin[], w)
const scale: Record<string, Read> = { scale: (v, w) => num(v, w, 0.2, 5) }
const list = (v: unknown, w: string, min: number, most: number, one: (p: unknown) => unknown) => { if (!Array.isArray(v) || v.length < min || v.length > most) throw new ModelError(`${w}: from ${min} to ${most} points are needed.`); return v.map(one) }
const SHAPES: Record<Shape['shape'], { must: Record<string, Read>; may: Record<string, Read> }> = {
  box: { must: { size: size3 }, may: { taper: (v, w) => num(v, w, 0, 3) } },
  tube: { must: { radius: len, high: len }, may: { top: (v, w) => num(v, w, 0, FAR), sides: (v, w) => Math.round(num(v, w, 3, 24)) } },
  ball: { must: { radius: len }, may: { high: len } },
  dome: { must: { radius: len }, may: { form: of('half', 'pointed', 'onion') } },
  roof: { must: { size: size3 }, may: { form: of('gable', 'hip', 'shed'), over: (v, w) => num(v, w, 0, 3), ridge: of('x', 'y'), gable: (v, w) => { if (!isObject(v)) throw new ModelError(`${w}: skin and colour are needed.`); return { ...(v.skin === undefined ? {} : { skin: skin(v.skin, w) }), ...(v.colour === undefined ? {} : { colour: colour(v.colour, w) }) } } } },
  beam: { must: { to: spot, thick: len }, may: { thin: len, round: flag } },
  slab: { must: { outline: (v, w) => list(v, w, 3, 40, p => nums(p, w, 2, -FAR, FAR)), high: len }, may: {} },
  wheel: { must: { radius: len }, may: { width: len } },
  cloth: { must: { points: (v, w) => list(v, w, 3, 12, p => nums(p, w, 3, -FAR, FAR)) }, may: { hangs: flag } },
  door: { must: { size: size2 }, may: { form: of('flat', 'arch') } },
  window: { must: { size: size2 }, may: { form: of('flat', 'arch', 'round') } },
  battlements: { must: {}, may: { size: size2, radius: len, high: len } },
  steps: { must: { size: size3 }, may: {} },
  barrel: { must: {}, may: scale }, crate: { must: {}, may: scale }, sack: { must: {}, may: scale }, basket: { must: {}, may: scale },
}
export const SHAPE_NAMES = Object.keys(SHAPES) as Shape['shape'][]
const angle: Read = (v, w) => num(v, w, -720, 720)
const COMMON: Record<string, Read> = {
  name: (v, w) => { if (typeof v !== 'string') throw new ModelError(`${w}: a text is needed.`); return v.trim().slice(0, 60) },
  at: spot, turn: angle, tilt: angle, roll: angle, skin, colour, mirror: of('x', 'y', 'xy'),
  row: (v, w) => { if (!isObject(v)) throw new ModelError(`${w}: count and step are needed.`); return { count: Math.round(num(v.count, `${w}.count`, 1, 200)), step: spot(v.step, `${w}.step`) } },
  ring: (v, w) => {
    if (!isObject(v)) throw new ModelError(`${w}: count is needed.`)
    return { count: Math.round(num(v.count, `${w}.count`, 1, 200)), ...(v.axis === undefined ? {} : { axis: among(v.axis, ['x', 'y', 'z'], `${w}.axis`) }), ...(v.centre === undefined ? {} : { centre: spot(v.centre, `${w}.centre`) }), ...(v.span === undefined ? {} : { span: num(v.span, `${w}.span`, -360, 360) }) }
  },
}

export function readPart(v: unknown, what: string): Part {
  if (!isObject(v)) throw new ModelError(`${what}: an object with the field shape is needed.`)
  const { shape, ...rest } = v, kind = among(shape, SHAPE_NAMES, `${what}, shape`), { must, may } = SHAPES[kind], named = typeof v.name === 'string' && v.name ? `${what} “${v.name.slice(0, 40)}”` : what, out: Json = { shape: kind }
  for (const k of Object.keys(must)) if (rest[k] === undefined) throw new ModelError(`${named} (${kind}): the field ${k} is missing.`)
  for (const [k, x] of Object.entries(rest)) {
    const read = must[k] ?? may[k] ?? COMMON[k]
    if (!read) throw new ModelError(`${named} (${kind}): there is no field “${k.slice(0, 30)}”. There are: ${[...Object.keys(must), ...Object.keys(may), ...Object.keys(COMMON)].join(', ')}.`)
    if (x !== undefined && x !== null) out[k] = read(x, `${named}, ${k}`)
  }
  if (kind === 'battlements' && !out.size === !out.radius) throw new ModelError(`${named} (battlements): one of the two is needed, size or radius.`)
  return out as unknown as Part
}

/** Takes a model from outside: every field is checked, and a slip is an error with its reason. */
export function readModel(v: unknown): Model {
  if (!isObject(v)) throw new ModelError('The model must be an object.')
  if (!isModelId(v.id)) throw new ModelError('Id of a model: Latin letters, digits and hyphens.')
  const title = typeof v.title === 'string' ? v.title.trim().slice(0, 60) : ''
  if (!title) throw new ModelError('The model has no title.')
  const sort = among(v.sort, ['thing', 'building'], 'Sort of the model')
  if (!Array.isArray(v.parts) || !v.parts.length) throw new ModelError('The model has no parts.')
  if (v.parts.length > MOST_PARTS) throw new ModelError(`${v.parts.length} parts, and up to ${MOST_PARTS} are allowed. Equal ones are made with row, ring and mirror.`)
  const m: Model = { id: v.id, title, sort, ...(v.floats === true ? { floats: true as const } : {}), parts: v.parts.map((p, i) => readPart(p, `Part ${i + 1}`)) }
  const n = m.parts.reduce((s, p) => s + copiesOf(p), 0)
  if (n > MOST_COPIES) throw new ModelError(`With the repeats there are ${n} parts, and up to ${MOST_COPIES} are allowed.`)
  const { size, low } = measure(m), most = REACH_OF[sort], over = size.findIndex((s, i) => s > most[i]!)
  if (over >= 0) throw new ModelError(`The model is too large: ${size.map(s => s.toFixed(1)).join(' × ')} m, and a ${sort === 'thing' ? 'thing' : 'building'} may be up to ${most.join(' × ')} m.`)
  if (low < -4) throw new ModelError(`The model goes ${(-low).toFixed(1)} m under the ground, up to 4 m is allowed.`)
  return m
}
/** Models of a file; those that do not fit are left out. */
export function cleanModels(v: unknown): Record<string, Model> {
  const out: Record<string, Model> = {}
  if (isObject(v)) for (const [id, m] of Object.entries(v).slice(0, MOST_MODELS)) try { const one = readModel(m); if (one.id === id) out[id] = one } catch { /* made by another version or by hand */ }
  return out
}

const copiesOf = (p: Part): number => (p.row?.count ?? 1) * (p.ring?.count ?? 1) * (p.mirror === 'xy' ? 4 : p.mirror ? 2 : 1)

/** Turn and shift: columns of the turn, then the shift. */
export type Pose = readonly [V, V, V, V]
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const spin = ([a, b, c]: Pose, [x, y, z]: V): V => [a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z, a[2] * x + b[2] * y + c[2] * z]
export const put = (p: Pose, v: V): V => add(spin(p, v), p[3])
/** First `b`, then `a`. */
const join = (a: Pose, b: Pose): Pose => [spin(a, b[0]), spin(a, b[1]), spin(a, b[2]), put(a, b[3])]
const O: V = [0, 0, 0], shift = (v: V): Pose => [[1, 0, 0], [0, 1, 0], [0, 0, 1], v]
function about(axis: 'x' | 'y' | 'z', degrees: number): Pose {
  const a = (degrees * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return axis === 'z' ? [[c, s, 0], [-s, c, 0], [0, 0, 1], O] : axis === 'y' ? [[c, 0, -s], [0, 1, 0], [s, 0, c], O] : [[1, 0, 0], [0, c, s], [0, -s, c], O]
}
/** Turns a part inside out: its faces have to be wound the other way. */
export const mirrored = ([a, b, c]: Pose): boolean => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]) < 0

/** Where all copies of a part stand. */
export function posesOf(p: Part): Pose[] {
  let own = shift(p.at ?? O)
  if (p.turn) own = join(own, about('z', p.turn))
  if (p.tilt) own = join(own, about('y', p.tilt))
  if (p.roll) own = join(own, about('x', p.roll))
  let all = [own]
  if (p.row) { const { count, step } = p.row; all = all.flatMap(o => Array.from({ length: count }, (_, i) => join(shift([step[0] * i, step[1] * i, step[2] * i]), o))) }
  if (p.ring) {
    const { count, axis = 'z', centre = O, span = 360 } = p.ring, step = Math.abs(span) === 360 ? span / count : count > 1 ? span / (count - 1) : 0
    all = all.flatMap(o => Array.from({ length: count }, (_, i) => join(shift(centre), join(about(axis, step * i), join(shift([-centre[0], -centre[1], -centre[2]]), o)))))
  }
  const flip = (x: number, y: number) => all.map(o => join([[x, 0, 0], [0, y, 0], [0, 0, 1], O], o))
  // Across x means that the front has it as well as the back.
  return p.mirror === 'x' ? [...all, ...flip(-1, 1)] : p.mirror === 'y' ? [...all, ...flip(1, -1)] : p.mirror === 'xy' ? [...all, ...flip(-1, 1), ...flip(1, -1), ...flip(-1, -1)] : all
}

const DOMES = { half: [1, 0.96], pointed: [1.02, 1.28], onion: [1.12, 1.78] } as const
/** Corners of a part in its own axes. */
function boxOf(p: Part): [V, V] {
  const about = (x: number, y: number, z: number, z0 = 0): [V, V] => [[-x, -y, z0], [x, y, z]], hull = (pts: readonly V[], r = 0): [V, V] => [0, 1].map(k => [0, 1, 2].map(i => (k ? Math.max(...pts.map(q => q[i]!)) + r : Math.min(...pts.map(q => q[i]!)) - r))) as unknown as [V, V]
  switch (p.shape) {
    case 'box': { const k = Math.max(1, p.taper ?? 1) / 2; return about(p.size[0] * k, p.size[1] * k, p.size[2]) }
    case 'tube': { const r = Math.max(p.radius, p.top ?? p.radius); return about(r, r, p.high) }
    case 'ball': return about(p.radius, p.radius, p.high ?? p.radius * 2)
    case 'dome': { const [r, h] = DOMES[p.form ?? 'half']; return about(p.radius * r, p.radius * r, p.radius * h) }
    case 'roof': { const o = p.over ?? 0.3; return about(p.size[0] / 2 + o, p.size[1] / 2 + o, p.size[2], -0.15) }
    case 'beam': { const a = p.at ?? O; return hull([O, [p.to[0] - a[0], p.to[1] - a[1], p.to[2] - a[2]]], p.thick / 2) }
    case 'slab': return hull(p.outline.flatMap(([x, y]): V[] => [[x, y, 0], [x, y, p.high]]))
    case 'wheel': { const w = (p.width ?? 0.1) / 2; return about(p.radius, w, p.radius * 2) }
    case 'cloth': return hull(p.points)
    case 'door': case 'window': return [[-0.1, -p.size[0] / 2 - 0.12, 0], [0.12, p.size[0] / 2 + 0.12, p.size[1] + 0.12]]
    case 'battlements': { const [x, y] = p.size ? [p.size[0] / 2, p.size[1] / 2] : [p.radius!, p.radius!]; return about(x, y, p.high ?? 0.8) }
    case 'steps': return about(p.size[0] / 2, p.size[1] / 2, p.size[2])
    default: { const k = p.scale ?? 1; return p.shape === 'barrel' ? about(0.38 * k, 0.38 * k, 0.92 * k) : p.shape === 'crate' ? about(0.35 * k, 0.35 * k, 0.56 * k) : p.shape === 'sack' ? about(0.3 * k, 0.3 * k, 0.76 * k) : about(0.3 * k, 0.3 * k, 0.4 * k) }
  }
}
type Box = [V, V]
function boxesOf(p: Part): Box[] {
  const [a, b] = boxOf(p), corners = [a[0], b[0]].flatMap(x => [a[1], b[1]].flatMap(y => [a[2], b[2]].map((z): V => [x, y, z])))
  return posesOf(p).map(o => { const c = corners.map(q => put(o, q)); return [0, 1].map(k => [0, 1, 2].map(i => (k ? Math.max(...c.map(q => q[i]!)) : Math.min(...c.map(q => q[i]!))))) as unknown as Box })
}

export interface Measure {
  /** Depth, length and height of everything. */
  size: V
  /** Lowest and highest point. */
  low: number
  high: number
  /** Middle and half sizes of what stands in the way of a walker; eaves and booms above do not count. */
  middle: Two
  half: Two
}
const HEAD = 2.2
const hull = (list: readonly Box[]): Box => [0, 1].map(k => [0, 1, 2].map(i => list.reduce((s, b) => (k ? Math.max(s, b[1][i]!) : Math.min(s, b[0][i]!)), k ? -Infinity : Infinity))) as unknown as Box
export function measure(m: Pick<Model, 'parts'>): Measure {
  const boxes = m.parts.flatMap(boxesOf), all = hull(boxes), below = boxes.filter(b => b[0][2] < all[0][2] + HEAD), foot = hull(below), low = all[0][2], r = (v: number) => Math.round(v * 1000) / 1000
  return {
    size: [r(all[1][0] - all[0][0]), r(all[1][1] - all[0][1]), r(all[1][2] - Math.max(0, low))], low: r(low), high: r(all[1][2]),
    middle: [r((foot[0][0] + foot[1][0]) / 2), r((foot[0][1] + foot[1][1]) / 2)], half: [r(Math.max(0.1, (foot[1][0] - foot[0][0]) / 2)), r(Math.max(0.1, (foot[1][1] - foot[0][1]) / 2))],
  }
}
/** Ground that a building needs on a plan, whole metres from front to back and from side to side, around its middle. */
export function footOf(m: Pick<Model, 'parts'>): [number, number] {
  const { middle: [x, y], half: [a, b] } = measure(m)
  return [Math.max(5, Math.ceil(2 * (a + Math.abs(x)))), Math.max(5, Math.ceil(2 * (b + Math.abs(y))))]
}
/** Numbers of parts, from 1, that touch neither the ground nor anything that does. */
function loose(m: Model): number[] {
  const boxes = m.parts.flatMap((p, part) => boxesOf(p).map(box => ({ box, part }))), low = Math.min(...boxes.map(b => b.box[0][2]))
  // What touches the ground holds what touches it, and so on.
  const reach = 0.06, touch = (a: Box, b: Box) => [0, 1, 2].every(i => a[0][i]! <= b[1][i]! + reach && b[0][i]! <= a[1][i]! + reach), held = new Set<number>(), queue = boxes.flatMap((b, i) => (b.box[0][2] <= Math.max(low, m.floats ? low : 0) + reach ? [i] : []))
  for (const i of queue) held.add(i)
  while (queue.length) { const a = boxes[queue.pop()!]!.box; boxes.forEach((b, i) => { if (!held.has(i) && touch(a, b.box)) { held.add(i); queue.push(i) } }) }
  return [...new Set(boxes.flatMap((b, i) => (held.has(i) ? [] : [b.part + 1])))]
}

/** What the maker of a model should look at again. */
export function doubts(m: Model): string[] {
  const { low, high } = measure(m), apart = loose(m), name = (n: number) => { const p = m.parts[n - 1]!; return `${n}${p.name ? ` “${p.name}”` : ` (${p.shape})`}` }
  return [
    ...(low > 0.05 && !m.floats ? [`The model hangs ${low.toFixed(2)} m above the ground: its lowest point must be at z = 0.`] : []),
    ...(apart.length ? [`These parts touch nothing and hang in the air: ${apart.slice(0, 12).map(name).join(', ')}.`] : []),
    ...(m.sort === 'building' && high < 2.2 ? [`Too low for a building: ${high.toFixed(1)} m.`] : []),
    ...(m.sort === 'building' && !m.parts.some(p => p.shape === 'door') ? ['The building has no door (shape door).'] : []),
  ]
}
