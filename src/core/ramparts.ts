import type { WallCircuit } from './city.ts'
import { dist, dot, lineDistance, sub, unit, type Pt, type Ring } from './geom.ts'
import { towerSize, towersOf, type Tower } from './site.ts'

/** Free wall between two towers, in metres: less looks like a heap of towers, and nobody ever paid for that. */
const APART = { city: 14, citadel: 7, gate: 8 } as const
/** An end of the wall this close to the castle runs into its tower. */
const JOIN = 16
/** Room for the corner turrets of the castle itself. */
const TURRET = 4.5

/**
 * Leaves the towers that a wall needs: at gates, where it meets water or ends, on sharp corners, and then at even distances.
 * Where a tower goes, the wall simply turns. In a small yard the towers are slim, or they would stand in the castle.
 */
export function ordered(circuits: readonly WallCircuit[], towerRadius: number, castle: Ring | null = null): WallCircuit[] {
  const out = circuits.map((c): WallCircuit => {
    const usual = towerSize({ towerRadius }, c), room = castle && c.role === 'citadel' ? Math.min(...c.towers.map(t => lineDistance(t, castle, true))) - TURRET : usual
    return { ...c, spans: [...c.spans], towers: [...c.towers], ...(room < usual ? { slim: Math.max(0.5 * usual, room) } : {}) }
  }), city = { circuits: out, towerRadius }
  const same = (a: Pt, b: Pt) => dist(a, b) < 0.5, keeps = out.filter(c => c.role === 'citadel').flatMap(c => c.towers)
  for (const c of out) if (c.role === 'city') for (const t of [...c.towers]) {
    const ends = c.spans.filter(s => s.some(p => same(p, t))), near = keeps.filter(k => dist(k, t) < JOIN).sort((a, b) => dist(a, t) - dist(b, t))[0]
    if (ends.length !== 1 || !near || c.waters?.some(w => same(w.a, t) || same(w.b, t))) continue
    c.spans = c.spans.map(s => (s === ends[0] ? (same(s[0], t) ? [near, s[1]] : [s[0], near]) : s))
    c.towers = c.towers.filter(o => o !== t)
  }
  const all = towersOf(city), kept: Tower[] = all.filter(t => t.of === 'gate')
  /** How much a tower is needed; the straighter the wall, the less. */
  const need = (t: Tower): number => {
    if (t.of === 'citadel') return 9
    const c = out.find(o => o.towers.includes(t.at))!, ways = c.spans.flatMap(s => (same(s[0], t.at) ? [unit(sub(s[1], s[0]))] : same(s[1], t.at) ? [unit(sub(s[0], s[1]))] : []))
    if (c.waters?.some(w => same(w.a, t.at) || same(w.b, t.at))) return 11
    return ways.length < 2 ? 8 : 1 + dot(ways[0]!, ways[1]!)
  }
  for (const { t, n } of all.filter(t => t.of !== 'gate').map(t => ({ t, n: need(t) })).sort((a, b) => b.n - a.n)) {
    // Only the banks have to have theirs.
    if (n < 10 && kept.some(k => dist(k.at, t.at) - k.r - t.r < APART[k.of === 'gate' ? (t.of === 'citadel' ? 'citadel' : 'gate') : t.of === 'citadel' ? 'citadel' : k.of])) { for (const c of out) c.towers = c.towers.filter(o => o !== t.at); continue }
    kept.push(t)
  }
  return out
}
