import type { City } from './city.ts'
import type { Pt } from './geom.ts'
import { tr } from './lang.ts'

const WINDS = [tr('East##gate'), tr('North-east##gate'), tr('North##gate'), tr('North-west##gate'), tr('West##gate'), tr('South-west##gate'), tr('South##gate'), tr('South-east##gate')] as const
const CARDINAL = [0, 2, 4, 6]
const winding = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** Gates by side of the world, each with its own name as far as eight winds allow, in the order they came. A name of the user goes before it, and the others keep theirs. */
export function namesOfGates(gates: readonly { pos: Pt; name?: string }[], centre: Pt): string[] {
  const turn = (p: Pt) => Math.atan2(p[1] - centre[1], p[0] - centre[0]), used = new Set<number>(), out: string[] = []
  const off = (g: { pos: Pt }, k: number) => winding(turn(g.pos), (k * Math.PI) / 4)
  const best = (g: { pos: Pt }, among: readonly number[]) => among.reduce((m, k) => (off(g, k) < off(g, m) ? k : m))
  // Gates that look straight at a side of the world choose first.
  for (const { g, i } of gates.map((g, i) => ({ g, i })).sort((a, b) => off(a.g, best(a.g, CARDINAL)) - off(b.g, best(b.g, CARDINAL)))) {
    const side = best(g, CARDINAL), free = [0, 1, 2, 3, 4, 5, 6, 7].filter(k => !used.has(k)), k = used.has(side) ? (free.length ? best(g, free) : side) : side
    used.add(k)
    out[i] = g.name ?? tr('{0} Gate##side of the world', WINDS[k])
  }
  return out
}
/** Gates of the town wall with what they are called; those of an old wall inside lead nowhere but on. */
export function gateNames(city: Pick<City, 'circuits' | 'centre'>): { title: string; at: Pt }[] {
  const gates = city.circuits.filter(c => c.role === 'city' && !c.inner).flatMap(c => c.gates), names = namesOfGates(gates, city.centre)
  return gates.map((g, i) => ({ title: names[i]!, at: g.pos }))
}
