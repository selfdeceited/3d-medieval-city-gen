import type { WallCircuit } from './city.ts'
import { dist, dot, lineDistance, sub, unit, type Pt, type Ring } from './geom.ts'
import { flanks, towerSize, towersOf, type Tower } from './site.ts'

/** Free wall between two towers, in metres: less looks like a heap of towers, and nobody ever paid for that. */
const APART = { city: 14, citadel: 7, gate: 8 } as const
/** An end of the wall this close to the castle runs into its tower. */
const JOIN = 16
/** Room for the corner turrets of the castle itself. */
const TURRET = 4.5
/** The same between towers of walls that the user builds or moves: roofs and feet reach out past the stone. The user decides on the rest. */
const CLEAR = 4

const same = (a: Pt, b: Pt) => dist(a, b) < 0.5
/** How much a tower is needed; the straighter the wall, the less. */
function need(c: WallCircuit, at: Pt): number {
  const ways = c.spans.flatMap(s => (same(s[0], at) ? [unit(sub(s[1], s[0]))] : same(s[1], at) ? [unit(sub(s[0], s[1]))] : []))
  if (c.waters?.some(w => same(w.a, at) || same(w.b, at))) return 11
  return ways.length < 2 ? 8 : 1 + dot(ways[0]!, ways[1]!)
}

/**
 * Leaves the towers that a wall needs: at gates, where it meets water or ends, on sharp corners, and then at even distances.
 * Where a tower goes, the wall simply turns. In a small yard the towers are slim, or they would stand in the castle.
 */
export function ordered(circuits: readonly WallCircuit[], towerRadius: number, castle: Ring | null = null): WallCircuit[] {
  const out = circuits.map((c): WallCircuit => {
    const usual = towerSize({ towerRadius }, c), room = castle && c.role === 'citadel' ? Math.min(...c.towers.map(t => lineDistance(t, castle, true))) - TURRET : usual
    return { ...c, spans: [...c.spans], towers: [...c.towers], ...(room < usual ? { slim: Math.max(0.5 * usual, room) } : {}) }
  }), city = { circuits: out, towerRadius }
  const keeps = out.filter(c => c.role === 'citadel').flatMap(c => c.towers)
  for (const c of out) if (c.role === 'city') for (const t of [...c.towers]) {
    const ends = c.spans.filter(s => s.some(p => same(p, t))), near = keeps.filter(k => dist(k, t) < JOIN).sort((a, b) => dist(a, t) - dist(b, t))[0]
    if (ends.length !== 1 || !near || c.waters?.some(w => same(w.a, t) || same(w.b, t))) continue
    c.spans = c.spans.map(s => (s === ends[0] ? (same(s[0], t) ? [near, s[1]] : [s[0], near]) : s))
    c.towers = c.towers.filter(o => o !== t)
  }
  const all = towersOf(city), kept: Tower[] = all.filter(t => t.of === 'gate')
  for (const { t, n } of all.filter(t => t.of !== 'gate').map(t => ({ t, n: t.of === 'citadel' ? 9 : need(out.find(o => o.towers.includes(t.at))!, t.at) })).sort((a, b) => b.n - a.n)) {
    // Only the banks have to have theirs.
    if (n < 10 && kept.some(k => dist(k.at, t.at) - k.r - t.r < APART[k.of === 'gate' ? (t.of === 'citadel' ? 'citadel' : 'gate') : t.of === 'citadel' ? 'citadel' : k.of])) { for (const c of out) c.towers = c.towers.filter(o => o !== t.at); continue }
    kept.push(t)
  }
  return out
}

/**
 * Walls that the user has built or moved give way to towers that are there already: no two towers run into each other.
 * Gates lose the tower on that side, corners theirs; `crowded` are those corners. What the map itself has side by side stays.
 */
export function parted(circuits: readonly WallCircuit[], built: ReadonlySet<WallCircuit>, map: readonly WallCircuit[], towerRadius: number): { circuits: WallCircuit[]; crowded: Pt[] } {
  const city = { towerRadius }, old = towersOf({ circuits: [...map], towerRadius }), crowded: Pt[] = []
  type Stands = Pick<Tower, 'at' | 'r'> & { old: boolean }
  const told = (t: Pick<Tower, 'at' | 'r'>): Stands => ({ at: t.at, r: t.r, old: old.some(o => same(o.at, t.at)) }), kept = towersOf({ circuits: circuits.filter(c => !built.has(c)), towerRadius }).map(told)
  const fits = (t: Stands): boolean => { const ok = kept.every(k => (k.old && t.old && !same(k.at, t.at)) || dist(k.at, t.at) - k.r - t.r >= CLEAR); if (ok) kept.push(t); return ok }
  const gated = circuits.map((c): WallCircuit => !built.has(c) ? c : { ...c, gates: c.gates.map(g => {
    // Both sides of one gate belong together and never disturb each other.
    const free = flanks(city, g, c.role === 'citadel').filter(f => !g.bare?.includes(f.way)).map(f => ({ way: f.way, t: told(f) })), at = kept.length, stay = free.filter(f => { const ok = fits(f.t); kept.length = at; return ok })
    kept.push(...stay.map(f => f.t))
    const bare = ([1, -1] as const).filter(w => !stay.some(f => f.way === w))
    return bare.length ? { ...g, bare } : g
  }) })
  const gone = new Set<Pt>()
  const corners = gated.flatMap((c, i) => built.has(circuits[i]!) ? towersOf({ circuits: [{ ...c, gates: [] }], towerRadius }).map(t => ({ t: told(t), n: need(c, t.at) })) : [])
  for (const { t } of corners.sort((a, b) => b.n - a.n)) if (!fits(t)) { gone.add(t.at); crowded.push(t.at) }
  return { circuits: gone.size ? gated.map(c => (c.towers.some(p => gone.has(p)) ? { ...c, towers: c.towers.filter(p => !gone.has(p)) } : c)) : gated, crowded }
}
