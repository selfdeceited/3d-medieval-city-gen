import type { Building, City } from './city.ts'
import type { Edits } from './edits.ts'
import type { Pt } from './geom.ts'
import { isRuin } from './makes.ts'
import type { StyleOptions } from './options.ts'
import { noise2, Rng } from './random.ts'

/** Left long ago and grown over, or burnt down. */
export type Ruin = 'old' | 'burnt'
/** What a house is now; `drawn` is the ruin of a drawn map. */
export type State = Ruin | 'drawn'

/** Ruins lie together: a fire or an empty street takes neighbours. */
const PATCH = 70
/** 0..1, the lower the sooner it falls. Big buildings are the last ones. */
const order = (at: Pt, id: number, seed: number, grand: boolean): number => (0.72 * noise2(at[0] / PATCH, at[1] / PATCH, seed + 33) + 0.28 * new Rng(seed, id, 211).next()) * (grand ? 0.5 : 1) + (grand ? 0.5 : 0)

/** Every ruined building by its id. The share holds for each district, so changing one leaves the others as they are. Any other change of a house builds it up again. */
export function ruinsOf(city: City, o: Pick<StyleOptions, 'seed' | 'ruins'>, edits: Edits): Map<number, State> {
  const out = new Map<number, State>(), groups = new Map<number, Building[]>()
  for (const h of city.houses) {
    if (h.gone) continue
    const { ruins = o.ruins.houses } = edits.districts[h.district] ?? {}
    if (ruins > 0) { const g = groups.get(h.district); if (g) g.push(h); else groups.set(h.district, [h]) }
    if (isRuin(city.given?.makes?.[h.id]) && !edits.houses[h.id]) out.set(h.id, 'drawn')
  }
  for (const [d, all] of groups) {
    const e = edits.districts[d], share = e?.ruins ?? o.ruins.houses, kind = e?.ruin ?? o.ruins.kind
    const sorted = all.map(h => ({ h, k: order(h.centre, h.id, o.seed, h.role !== 'house') })).sort((a, b) => a.k - b.k || a.h.id - b.h.id)
    for (const { h } of sorted.slice(0, Math.round(share * all.length))) if (!edits.houses[h.id] && !out.has(h.id)) out.set(h.id, kind)
  }
  for (const [id, { ruin }] of Object.entries(edits.houses)) if (ruin && ruin !== 'none' && city.houses[Number(id)] && !city.houses[Number(id)]!.gone) out.set(Number(id), ruin)
  return out
}

/** Whether the wall has fallen at a place; the share is of its length. */
export const fallen = (at: Pt, o: Pick<StyleOptions, 'seed' | 'ruins'>): boolean => o.ruins.walls > 0 && (o.ruins.walls >= 1 || new Rng(o.seed, 212, Math.round(at[0]), Math.round(at[1])).next() < o.ruins.walls)
