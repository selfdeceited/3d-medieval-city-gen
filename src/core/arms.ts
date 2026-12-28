import { low, tr } from './lang.ts'
import { pointInRing } from './geom.ts'
import type { Rgb } from './mesh.ts'
import { Rng } from './random.ts'

/** The coat of arms of a town. It is drawn up together with the plan, and gates, towers and public houses wear it. */
export const TINCTURES = [['red', tr('Red')], ['blue', tr('Blue')], ['green', tr('Green')], ['purple', tr('Purple')], ['black', tr('Black')], ['gold', tr('Gold')], ['silver', tr('Silver')]] as const
export const DIVISIONS = [['plain', tr('Plain field')], ['pale', tr('Halved')], ['quarters', tr('Quartered')], ['bend', tr('Diagonal')], ['chief', tr('With a chief')], ['border', tr('With a border')]] as const
export const CHARGES = [['tower', tr('Tower')], ['bridge', tr('Bridge')], ['key', tr('Key')], ['sword', tr('Sword')], ['crown', tr('Crown')], ['ship', tr('Ship')], ['anchor', tr('Anchor')], ['fish', tr('Fish')], ['wheel', tr('Wheel')], ['hammer', tr('Hammer')], ['sheaf', tr('Sheaf')], ['tree', tr('Tree')], ['mountain', tr('Mountain')], ['star', tr('Star')], ['sun', tr('Sun')], ['moon', tr('Crescent')]] as const
export type Tincture = (typeof TINCTURES)[number][0]
export type Division = (typeof DIVISIONS)[number][0]
export type Charge = (typeof CHARGES)[number][0]
export interface Arms { field: Tincture; second: Tincture; division: Division; charge: Charge; /** Colour of the charge. */ ink: Tincture }
type P = readonly [number, number]

export const INKS: Record<Tincture, Rgb> = { red: [170, 38, 40], blue: [40, 78, 142], green: [44, 104, 66], purple: [106, 48, 108], black: [44, 42, 48], gold: [224, 172, 58], silver: [236, 234, 226] }
const METALS: readonly Tincture[] = ['gold', 'silver'], DARK: readonly Tincture[] = ['red', 'blue', 'green', 'purple', 'black']
const isMetal = (t: Tincture) => METALS.includes(t)

/** What the town lives by; it speaks through the charge. */
export interface Trade { sea?: boolean; river?: boolean; castle?: boolean; hills?: boolean }

/** Arms that follow from the number of a town. Metal lies on colour and colour on metal, or nobody could tell them from afar. */
export function armsFor(seed: number, { sea, river, castle, hills }: Trade = {}, wish: Partial<Arms> = {}): Arms {
  const r = new Rng(seed, 7301), from: Charge[] = [...(sea ? ['ship', 'anchor', 'fish', 'ship'] as const : []), ...(river ? ['bridge', 'fish', 'wheel', 'bridge'] as const : []), ...(castle ? ['tower', 'key', 'sword', 'crown'] as const : []), ...(hills ? ['mountain', 'tree', 'hammer'] as const : ['sheaf', 'tree'] as const), 'star', 'sun', 'moon', 'key']
  const charge = r.pick(from), division = r.pick(['plain', 'pale', 'pale', 'quarters', 'bend', 'chief', 'chief', 'border', 'plain'] as const), light = r.chance(0.28), first = light ? r.pick(METALS) : r.pick(['red', 'blue', 'red', 'blue', 'green', 'purple', 'black'] as const), other = r.next(), metal = r.pick(METALS)
  const field = wish.field ?? first, kind = wish.division ?? division, across = kind === 'chief' || kind === 'border'
  // A charge over both halves needs both of them dark or both light; a chief or a border may differ.
  const seconds = (across ? (isMetal(field) ? DARK : METALS) : isMetal(field) ? METALS : DARK).filter(t => t !== field), second = wish.second ?? seconds[Math.floor(other * seconds.length)]!
  return { field, second, division: kind, charge: wish.charge ?? charge, ink: wish.ink ?? (isMetal(field) ? (across && !isMetal(second) ? second : DARK[Math.floor(other * DARK.length)]!) : metal === second ? (metal === 'gold' ? 'silver' : 'gold') : metal) }
}

const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const round = (x: number, y: number, r: number, n = 14, from = 0): P[] => Array.from({ length: n }, (_, i): P => { const a = from + (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r] })
const rays = (n: number, long: number, short: number): P[] => Array.from({ length: n * 2 }, (_, i): P => { const a = Math.PI / 2 + (i / n) * Math.PI, r = i % 2 ? short : long; return [Math.cos(a) * r, Math.sin(a) * r] })
const spoke = (a: number, r: number, w: number): P[] => { const [x, y] = [Math.cos(a), Math.sin(a)]; return [[-y * w, x * w], [y * w, -x * w], [x * r + y * w, y * r - x * w], [x * r - y * w, y * r + x * w]] }
/** Shapes one half to each side of the middle; those with `false` are cut out, in the colour of the field. */
const SHAPES: Record<Charge, readonly (readonly [boolean, readonly P[]])[]> = {
  tower: [[true, [[-0.26, -0.48], [0.26, -0.48], [0.22, 0.18], [0.34, 0.24], [0.34, 0.48], [0.2, 0.48], [0.2, 0.36], [0.07, 0.36], [0.07, 0.48], [-0.07, 0.48], [-0.07, 0.36], [-0.2, 0.36], [-0.2, 0.48], [-0.34, 0.48], [-0.34, 0.24], [-0.22, 0.18]]], [false, [[-0.1, -0.48], [0.1, -0.48], [0.1, -0.24], [0, -0.12], [-0.1, -0.24]]], [false, rect(-0.045, 0, 0.045, 0.16)]],
  bridge: [[true, [[-0.5, -0.3], [-0.38, -0.3], [-0.36, -0.12], [-0.25, 0], [-0.14, -0.12], [-0.12, -0.3], [0.12, -0.3], [0.14, -0.12], [0.25, 0], [0.36, -0.12], [0.38, -0.3], [0.5, -0.3], [0.5, 0.1], [0, 0.2], [-0.5, 0.1]]], [true, [[-0.1, 0.16], [0.1, 0.16], [0.1, 0.42], [0, 0.5], [-0.1, 0.42]]], [true, rect(-0.5, -0.44, 0.5, -0.37)]],
  key: [[true, round(0, 0.3, 0.2)], [false, round(0, 0.3, 0.1)], [true, rect(-0.045, -0.48, 0.045, 0.12)], [true, rect(0.045, -0.46, 0.24, -0.36)], [true, rect(0.045, -0.28, 0.18, -0.19)]],
  sword: [[true, [[-0.055, -0.14], [0.055, -0.14], [0.055, 0.38], [0, 0.5], [-0.055, 0.38]]], [true, rect(-0.24, -0.22, 0.24, -0.13)], [true, rect(-0.04, -0.42, 0.04, -0.22)], [true, round(0, -0.44, 0.07, 8)]],
  crown: [[true, [[-0.4, -0.3], [0.4, -0.3], [0.46, 0.26], [0.22, -0.02], [0, 0.36], [-0.22, -0.02], [-0.46, 0.26]]], ...([[-0.46, 0.3], [0, 0.41], [0.46, 0.3]] as const).map(([x, y]) => [true, round(x, y, 0.07, 8)] as const), [false, rect(-0.36, -0.22, 0.36, -0.16)]],
  ship: [[true, [[-0.46, -0.16], [-0.3, -0.4], [0.3, -0.4], [0.48, -0.1], [0.3, -0.16]]], [true, rect(-0.03, -0.2, 0.03, 0.5)], [true, [[-0.32, -0.08], [0.32, -0.08], [0.26, 0.4], [-0.26, 0.4]]], [false, rect(-0.26, 0.12, 0.26, 0.18)]],
  anchor: [[true, rect(-0.045, -0.4, 0.045, 0.28)], [true, round(0, 0.38, 0.12, 10)], [false, round(0, 0.38, 0.055, 10)], [true, rect(-0.2, 0.14, 0.2, 0.22)], [true, [[0, -0.5], [0.28, -0.36], [0.4, -0.08], [0.28, -0.14], [0.2, -0.28], [0, -0.38], [-0.2, -0.28], [-0.28, -0.14], [-0.4, -0.08], [-0.28, -0.36]]]],
  fish: [[true, [[-0.46, 0], [-0.3, 0.13], [-0.05, 0.19], [0.14, 0.13], [0.28, 0.03], [0.48, 0.2], [0.42, 0], [0.48, -0.2], [0.28, -0.03], [0.14, -0.13], [-0.05, -0.19], [-0.3, -0.13]]], [false, round(-0.28, 0.04, 0.03, 8)], [false, [[-0.16, -0.14], [-0.12, 0], [-0.16, 0.14], [-0.12, 0.14], [-0.08, 0], [-0.12, -0.14]]]],
  wheel: [[true, round(0, 0, 0.44, 20)], [false, round(0, 0, 0.33, 20)], ...Array.from({ length: 8 }, (_, i) => [true, spoke((i * Math.PI) / 4, 0.36, 0.03)] as const), [true, round(0, 0, 0.11, 10)]],
  hammer: [[true, rect(-0.045, -0.46, 0.045, 0.3)], [true, [[-0.3, 0.14], [0.2, 0.14], [0.36, 0.26], [0.2, 0.42], [-0.3, 0.42]]]],
  sheaf: [...[-0.9, -0.45, 0, 0.45, 0.9].map(a => [true, [[a * 0.1 - 0.05, -0.06], [a * 0.1 + 0.05, -0.06], [a * 0.42 + 0.09, 0.3], [a * 0.46, 0.5], [a * 0.42 - 0.09, 0.3]]] as const), [true, [[-0.1, 0], [-0.28, -0.46], [0.28, -0.46], [0.1, 0]]], [false, rect(-0.12, -0.08, 0.12, -0.01)]],
  tree: [[true, [[-0.05, -0.36], [0.05, -0.36], [0.05, 0], [-0.05, 0]]], [true, [[-0.24, -0.48], [0.24, -0.48], [0.05, -0.34], [-0.05, -0.34]]], [true, round(-0.2, 0.06, 0.18, 10)], [true, round(0.2, 0.06, 0.18, 10)], [true, round(0, 0.24, 0.24, 12)]],
  mountain: [[true, [[-0.5, -0.4], [0.5, -0.4], [0.24, 0.12], [0.14, 0.02], [-0.06, 0.44], [-0.28, 0], [-0.34, 0.06]]], [false, [[-0.06, 0.44], [0.04, 0.23], [-0.02, 0.16], [-0.08, 0.22], [-0.16, 0.24]]]],
  star: [[true, rays(5, 0.48, 0.2)]],
  sun: [[true, rays(12, 0.5, 0.3)], [false, round(0, 0, 0.27, 16)], [true, round(0, 0, 0.23, 16)]],
  moon: [[true, [...Array.from({ length: 15 }, (_, i): P => { const a = 0.9 + (i / 14) * (Math.PI * 2 - 1.8); return [Math.cos(a) * 0.44, Math.sin(a) * 0.44] }), ...Array.from({ length: 9 }, (_, i): P => { const a = Math.PI * 2 - 1.28 - ((i + 0.5) / 9) * (Math.PI * 2 - 2.56); return [0.17 + Math.cos(a) * 0.36, Math.sin(a) * 0.36] })]]],
}

/** The part of an outline to the left of the line through `a` along `d`. */
function cut(ring: readonly P[], a: P, d: P): P[] {
  const side = (p: P) => d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0]), out: P[] = []
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!, s = side(p), t = side(q); if (s >= 0) out.push(p); if (s * t < 0) { const k = s / (s - t); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]) } })
  return out
}
export interface Piece { pts: readonly P[]; colour: Tincture }

/** Arms within an outline that winds counter-clockwise, x to the right and y up: pieces in the order in which they lie on each other. */
export function piecesOf(arms: Arms, outline: readonly P[]): Piece[] {
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0, mx = (x0 + x1) / 2, { division } = arms
  // Shields and banners narrow at the foot, so the heart lies above the middle.
  let heart: P = [mx, y1 - Math.min(h * 0.46, w * 0.62)], size = Math.min(w * 0.76, h * 0.62)
  const other = (pts: readonly P[]): Piece => ({ pts, colour: arms.second }), base: Piece = { pts: outline, colour: arms.field }, my = heart[1], out: Piece[] = [base]
  if (division === 'pale') out.push(other(cut(outline, [mx, 0], [0, -1])))
  if (division === 'quarters') out.push(other(cut(cut(outline, [mx, 0], [0, -1]), [0, my], [1, 0])), other(cut(cut(outline, [mx, 0], [0, 1]), [0, my], [-1, 0])))
  if (division === 'bend') out.push(other(cut(outline, heart, [w, -Math.min(h, w * 1.2)])))
  if (division === 'chief') { const line = y1 - Math.min(h * 0.27, w * 0.34); out.push(other(cut(outline, [0, line], [1, 0]))); size *= 0.8; heart = [mx, line - Math.min(size * 0.62, (line - y0) * 0.44)] }
  if (division === 'border') { out[0] = { pts: outline, colour: arms.second }; const k = 1 - 0.2 * Math.min(1, w / h); out.push({ pts: outline.map(([x, y]): P => [mx + (x - mx) * 0.8, heart[1] + (y - heart[1]) * k]), colour: arms.field }); size *= 0.8 }
  // Shapes that are broad at the foot shrink until the shield holds them.
  const holds = (k: number) => SHAPES[arms.charge].every(([, pts]) => pts.every(([x, y]) => pointInRing([heart[0] + x * k, heart[1] + y * k], outline)))
  for (let n = 0; n < 8 && !holds(size * 1.04); n++) size *= 0.95
  for (const [solid, pts] of SHAPES[arms.charge]) out.push({ pts: pts.map(([x, y]): P => [heart[0] + x * size, heart[1] + y * size]), colour: solid ? arms.ink : arms.field })
  const area = (r: readonly P[]) => r.reduce((n, p, i) => { const q = r[(i + 1) % r.length]!; return n + p[0] * q[1] - p[1] * q[0] }, 0)
  return out.filter(p => p.pts.length > 2).map(p => (area(p.pts) < 0 ? { ...p, pts: [...p.pts].reverse() } : p))
}
/** A shield one wide. */
export const SHIELD: readonly P[] = [[0, -0.62], [0.27, -0.42], [0.44, -0.14], [0.5, 0.2], [0.5, 0.56], [-0.5, 0.56], [-0.5, 0.2], [-0.44, -0.14], [-0.27, -0.42]]

/** Colour of a flag at a place on its cloth: `u` from the pole, `v` from the lower edge, both 0..1. */
export function clothOf(arms: Arms, u: number, v: number): Rgb {
  const { division: d } = arms, second = d === 'pale' ? u > 0.5 : d === 'quarters' ? u > 0.5 !== v > 0.5 : d === 'bend' ? v > 1 - u : d === 'chief' ? v > 0.67 : d === 'border' ? v > 0.75 || v < 0.25 || u > 0.86 : false
  return INKS[second ? arms.second : d === 'plain' && v > 0.33 && v < 0.67 ? arms.ink : arms.field]
}

const among = <T extends string>(list: readonly (readonly [T, string])[], v: unknown): T | undefined => list.find(([k]) => k === v)?.[0]
/** Arms, or a part of them, from outside. Whatever is not known is left out. */
export function cleanArms(v: unknown): Partial<Arms> {
  const o = typeof v === 'object' && v !== null ? v as Record<string, unknown> : {}, field = among(TINCTURES, o.field), second = among(TINCTURES, o.second), ink = among(TINCTURES, o.ink), division = among(DIVISIONS, o.division), charge = among(CHARGES, o.charge)
  return { ...(field ? { field } : {}), ...(second ? { second } : {}), ...(division ? { division } : {}), ...(charge ? { charge } : {}), ...(ink ? { ink } : {}) }
}
const NAME = <T extends string>(list: readonly (readonly [T, string])[], k: T) => low(list.find(([n]) => n === k)![1])
/** In plain words, for people and for the chat. */
export const armsInWords = (a: Arms): string => tr('{0} ({1}), field {2}{3}', NAME(CHARGES, a.charge), NAME(TINCTURES, a.ink), NAME(TINCTURES, a.field), a.division === 'plain' ? '' : `, ${NAME(DIVISIONS, a.division)}: ${NAME(TINCTURES, a.second)}`)

/** Arms and number of a town. Maps from elsewhere have neither, so theirs follow from what they hold. */
export const numberOf = (c: { given?: { seed?: number } | undefined; houses: readonly unknown[]; districts: readonly unknown[] }): number => c.given?.seed ?? c.houses.length * 31 + c.districts.length
export const armsOf = (c: Parameters<typeof numberOf>[0] & { given?: { seed?: number; arms?: Arms } | undefined }): Arms => c.given?.arms ?? armsFor(numberOf(c))
