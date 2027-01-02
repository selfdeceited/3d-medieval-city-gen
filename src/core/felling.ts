import type { TreeKind } from '../build/result.ts'
import type { Pt } from './geom.ts'

/** A city keeps no more removed trees than this. */
export const MOST_FELLED = 3000
/** Plants that are one thing to the eye and to a click. Vines, reeds and flower beds belong to their field, bank or green. */
export const single = (kind: TreeKind): boolean => kind !== 'vine' && kind !== 'reed' && kind !== 'flowers'

const tenth = (v: number): number => Math.round(v * 10) / 10 || 0
/** A tree keeps its place in any style and on any land, so its point is its name. */
export const spotOf = (x: number, y: number): Pt => [tenth(x), tenth(y)]
export const keyOf = (x: number, y: number): string => `${Math.round(x * 10) || 0} ${Math.round(y * 10) || 0}`

/** The list with these trees taken away or given back, each of them once. */
export function felling(was: readonly Pt[] | undefined, trees: readonly Pt[], gone: boolean): Pt[] {
  const all = new Map((was ?? []).map(p => [keyOf(...p), p]))
  for (const [x, y] of trees) if (gone) all.set(keyOf(x, y), spotOf(x, y)); else all.delete(keyOf(x, y))
  return [...all.values()]
}
