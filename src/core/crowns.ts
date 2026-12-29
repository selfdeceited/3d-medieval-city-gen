import type { Building, City } from './city.ts'
import { centroid, type Pt, type Ring } from './geom.ts'

/** Shapes of the turrets that stand on roofs, and of the tops of lone towers. */
export const CROWNS = ['cone', 'tent', 'star', 'dome', 'tiers', 'peak', 'round', 'square', 'penta', 'skirt'] as const
export type Crown = (typeof CROWNS)[number]
export const isCrown = (v: unknown): v is Crown => typeof v === 'string' && (CROWNS as readonly string[]).includes(v)
/** Tones of drawn roofs that are lighter than those of the houses. */
export const TONES = ['mid', 'pale'] as const
export type Tone = (typeof TONES)[number]
/** An open platform behind battlements: something else may stand on it. */
export const isOpen = (c: Crown): boolean => c === 'round' || c === 'square' || c === 'penta'

/** Size of a turret that somebody chose, against its usual one. */
export const TURRET_SIZE = [0.5, 1.8] as const

/** A turret of a drawn map. */
export interface Turret {
  /** Number of the building it belongs to. */
  house: number
  at: Pt
  /** Reach of its roof, metres; of a square one to the middle of a side. */
  r: number
  /** Radians. */
  turn: number
  form: Crown
  /** Lighter than the roof of its house. */
  tone?: Tone
  /** The whole building is this tower. */
  whole?: true
}
export type Shape = Pick<Turret, 'at' | 'r' | 'turn' | 'form' | 'tone'>

/** Walls under a roof of the reach 1, and how many there are. */
const BODY: Record<Crown, readonly [sides: number, reach: number]> = { cone: [10, 0.86], tent: [8, 0.7], star: [8, 0.22], dome: [12, 0.92], tiers: [4, 0.7], peak: [4, 0.86], round: [12, 0.94], square: [4, 0.94], penta: [5, 0.95], skirt: [12, 0.92] }
export const sidesOf = (c: Crown): number => BODY[c][0]
/** From the middle to a corner of the walls. */
export const bodyRadius = ({ form, r }: Pick<Shape, 'form' | 'r'>): number => r * BODY[form][1] * (BODY[form][0] === 4 ? Math.SQRT2 : 1)
export const phaseOf = ({ form, turn }: Pick<Shape, 'form' | 'turn'>): number => turn + (BODY[form][0] === 4 ? Math.PI / 4 : 0)
/** Outline of its walls, counter-clockwise. */
export const bodyOf = (t: Shape): Ring => { const n = sidesOf(t.form), b = bodyRadius(t), p = phaseOf(t); return Array.from({ length: n }, (_, i): Pt => [t.at[0] + Math.cos(p + (i * 2 * Math.PI) / n) * b, t.at[1] + Math.sin(p + (i * 2 * Math.PI) / n) * b]) }

/** The turrets that the map gives a building, where they are now: they go along when the user moves it. */
export function turretsOn(city: Pick<City, 'given'>, h: Building): Turret[] {
  const own = (city.given?.turrets ?? []).filter(t => t.house === h.id), old = h.was
  if (!old || !own.length || old.ring.length !== h.ring.length) return own
  const a = centroid(old.ring), b = centroid(h.ring), way = (r: Ring, c: Pt) => Math.atan2(r[0]![1] - c[1], r[0]![0] - c[0]), by = way(h.ring, b) - way(old.ring, a), c = Math.cos(by), s = Math.sin(by)
  return own.map(t => { const x = t.at[0] - a[0], y = t.at[1] - a[1]; return { ...t, at: [b[0] + x * c - y * s, b[1] + x * s + y * c], turn: t.turn + by } })
}
