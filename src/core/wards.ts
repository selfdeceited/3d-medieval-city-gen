import { tr } from './lang.ts'
import { mix, rgb, type Rgb } from './mesh.ts'
import type { StyleOptions } from './options.ts'

/** Who lives in a district. It shifts shares and averages: in a real town rich and poor houses stood side by side. */
export const WARDS = [['plain', tr('Ordinary')], ['merchant', tr('Merchant##district')], ['craft', tr('Craft##district')], ['rich', tr('Rich##district')], ['poor', tr('Poor##district')], ['port', tr('Port##district')]] as const
export type Ward = (typeof WARDS)[number][0]
export const WARD_TITLES = Object.fromEntries(WARDS) as Record<Ward, string>
export const isWard = (v: unknown): v is Ward => typeof v === 'string' && Object.hasOwn(WARD_TITLES, v)

/** Shares of trades and the number of things next to the usual ones. */
const TRADES: Record<Ward, readonly [workshops: number, shops: number, things: number]> = { plain: [1, 1, 1], merchant: [0.5, 2.6, 1.15], craft: [3.4, 0.8, 1.3], rich: [0.12, 0.35, 0.8], poor: [0.8, 0.35, 1.15], port: [0.8, 0.9, 1.3] }
const towards = (from: number, to: number, k: number) => from + (to - from) * k
const hex = (c: Rgb) => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')

export interface WardLook { buildings: StyleOptions['buildings']; workshops: number; shops: number; things: number; /** Share of houses under straw where the city has better roofs. */ thatch: number }
const THATCH: Partial<Record<Ward, number>> = { poor: 0.72, craft: 0.08 }
export const STRAW = ['#a08a56', '#8d7a4c', '#7c6d49', '#94805a']

/** Where next to nothing is built of wood, trades and poor people build of clay and stone too. Jettied floors are a matter of wood as well. */
export const woodless = (b: Pick<StyleOptions['buildings'], 'timber' | 'logs' | 'planks' | 'jetty'>): boolean => b.jetty === 0 && b.timber + b.logs + b.planks < 0.2

/** The options of a city as they are in a district of this kind. Everything is relative, so it suits any style. */
export function wardLook({ buildings: b, trades: t }: Pick<StyleOptions, 'buildings' | 'trades'>, ward: Ward = 'plain'): WardLook {
  const k = b.wards, [workshops, shops, things] = TRADES[ward]
  if (ward === 'plain' || !k) return { buildings: b, workshops: t.workshops, shops: t.shops, things: 1, thatch: 0 }
  const more = (v: number, by: number) => v + (1 - v) * by * k, less = (v: number, by: number) => v * (1 - by * k), tinted = (all: string[], to: Rgb, by: number) => all.map(c => hex(mix(rgb(c), to, by * k)))
  // Tiles are dear; clay roofs of the south are the same for everybody.
  const lo = b.minFloors, hi = Math.max(lo, b.maxFloors), flat = b.roofs.flat > 0.5 * (b.roofs.gable + b.roofs.hip + b.roofs.pyramid + b.roofs.flat)
  // A town of logs and boards has few stone houses even for the rich.
  const wooden = b.logs + b.planks > 0.6 ? 0.4 : 1, dry = woodless(b), based = (by: number) => b.base && more(b.base, by), boarded = (by: number) => (dry ? 0 : more(b.planks, by))
  const looks: Record<Exclude<Ward, 'plain'>, Partial<StyleOptions['buildings']>> = {
    merchant: { minFloors: Math.round(towards(lo, Math.min(hi, lo + 1), k)), stone: more(b.stone, 0.12 * wooden), base: based(0.3), centreBias: less(b.centreBias, 0.5) },
    craft: { base: based(0.12), wallColours: tinted(b.wallColours, [176, 140, 100], 0.14) },
    rich: { minFloors: Math.round(towards(lo, Math.min(hi, lo + 1), k)), stone: more(b.stone, 0.42 * wooden), base: based(0.55), planks: less(b.planks, 0.5), carving: b.carving && more(b.carving, 0.4), balconies: b.balconies && more(b.balconies, 0.3), turrets: more(b.turrets, 0.07), crowns: b.crowns && Math.min(1, b.crowns * (1 + 1.5 * k)), wallColours: tinted(b.wallColours, [250, 244, 230], 0.25) },
    poor: {
      minFloors: Math.round(towards(lo, 1, k)), maxFloors: Math.round(towards(hi, Math.max(1, hi * 0.5), k)), stone: less(b.stone, 0.75), brick: less(b.brick, 0.6), base: less(b.base, 0.7), planks: boarded(0.3), jetty: less(b.jetty, 0.5), carving: less(b.carving, 0.8), balconies: less(b.balconies, 0.9), turrets: less(b.turrets, 1), crowns: less(b.crowns, 1), domes: less(b.domes, 0.8),
      wallColours: tinted(b.wallColours, [138, 122, 100], 0.32),
    },
    port: { stone: more(b.stone, 0.08 * wooden), planks: boarded(0.28), wallColours: tinted(b.wallColours, [150, 142, 128], 0.16) },
  }
  return { buildings: { ...b, ...looks[ward] }, workshops: Math.min(0.6, t.workshops * towards(1, workshops, k)), shops: Math.min(0.6, t.shops * towards(1, shops, k)), things: towards(1, things, k), thatch: flat || dry || b.roofCover === 'turf' || b.roofCover === 'thatch' ? 0 : (THATCH[ward] ?? 0) * k }
}
