import { describe, expect, it } from 'vitest'
import { buildWalls } from '../../src/build/environment/walls.ts'
import type { WallCircuit } from '../../src/core/city.ts'
import { dist, lineDistance, type Pt, type Ring } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { ordered } from '../../src/core/ramparts.ts'
import { towersOf } from '../../src/core/site.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { towersAlong } from '../../src/plan/towers.ts'
import { cities } from '../environment/cities.ts'

const wall = (line: readonly Pt[], o: Partial<WallCircuit> = {}): WallCircuit => ({ role: 'city', width: 3, spans: line.slice(1).map((p, i) => [line[i]!, p] as const), towers: [...line], gates: [], ...o })
const own = (['ford', 'bay'] as const).map((site, i) => ({ name: site, city: interpret(mapOf(buildPlan(readBrief({ site, population: 1800, seed: 5 + i })), site)) }))

describe('towers of a wall', () => {
  it('stay where the wall ends and turns sharply, not on every small bend', () => {
    const line: Pt[] = [[0, 0], [40, 0], [48, 1], [56, 3], [100, 10], [108, 60], [112, 100]], [c] = ordered([wall(line)], 8)
    expect(c!.towers).toContainEqual([0, 0])
    expect(c!.towers).toContainEqual([100, 10])
    expect(c!.towers).toContainEqual([112, 100])
    expect(c!.towers.filter(t => t[0] > 30 && t[0] < 60)).toHaveLength(1)
    // The wall itself is as it was.
    expect(c!.spans).toEqual(wall(line).spans)
  })
  it('stand on both banks whatever is beside them', () => {
    const line: Pt[] = [[0, 0], [10, 0]], [c] = ordered([wall(line, { waters: [{ a: [0, 0], b: [10, 0] }] as unknown as WallCircuit['waters'] & object })], 8)
    expect(c!.towers).toHaveLength(2)
  })
  it('are not doubled where the wall comes to the castle', () => {
    const yard: Pt[] = [[100, -20], [140, -20], [140, 20], [100, 20]], keep = wall([...yard, yard[0]!], { role: 'citadel', towers: yard }), [c] = ordered([wall([[0, 0], [50, 0], [92, -14]]), keep], 8)
    expect(c!.towers).not.toContainEqual([92, -14])
    expect(c!.spans.at(-1)![1]).toEqual([100, -20])
  })
  it('are slim in a small yard', () => {
    const yard: Pt[] = [[0, 0], [40, 0], [40, 40], [0, 40]], castle: Ring = [[7, 7], [33, 7], [33, 33], [7, 33]], keep = wall([...yard, yard[0]!], { role: 'citadel', towers: yard })
    const slim = ordered([keep], 8, castle)[0]!.slim!
    expect(slim).toBeLessThan(8 * 0.86)
    expect(slim).toBeGreaterThanOrEqual(8 * 0.43)
    expect(ordered([keep], 8)[0]!.slim).toBeUndefined()
  })
  it('never touch each other in a city', () => {
    for (const { name, city } of [...cities, ...own]) {
      const all = towersOf(city), banks = city.circuits.flatMap(c => c.waters?.flatMap(w => [w.a, w.b]) ?? []), bank = (p: Pt) => banks.some(b => dist(b, p) < 0.5)
      for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
        if ((a.of === 'gate' && b.of === 'gate') || (bank(a.at) || bank(b.at))) continue
        expect(dist(a.at, b.at) - a.r - b.r, `${name} ${a.at} ${b.at}`).toBeGreaterThan(5)
      }
    }
  })
  it('stand clear of the castle in it', () => {
    for (const { name, city } of own) {
      const castle = city.houses.find(h => h.role === 'castle')
      for (const t of towersOf(city)) if (castle && t.of === 'citadel') expect(lineDistance(t.at, castle.ring, true), name).toBeGreaterThan(t.r)
    }
  })
  it('rise above the wall that comes to them, and the wall has no holes', () => {
    const o = defaultOptions()
    for (const { city } of own) {
      const g = new Ground(city, prepareGround(city), o), s = new MeshSink()
      buildWalls(city, g, o, s)
      const p = s.finish().flatMap(m => [...m.positions])
      expect(p.every(Number.isFinite)).toBe(true)
      const top = (q: Pt, r: number) => { let z = -Infinity; for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i]! - q[0], p[i + 1]! - q[1]) < r) z = Math.max(z, p[i + 2]!); return z }
      const walls = city.circuits.filter(c => c.role === 'city')
      for (const c of walls) {
        for (const t of c.towers) expect(top(t, 6) - g.height(...t)).toBeGreaterThan(8)
        for (const [a, b] of c.spans) if (dist(a, b) > 8) for (const f of [0.25, 0.5, 0.75]) { const m: Pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; expect(top(m, 4) - g.height(...m), `${a} ${b}`).toBeGreaterThan(4) }
      }
    }
  })
})

describe('towers on the plan', () => {
  it('stand at even distances between corners, ends and gates', () => {
    const line: Pt[] = [[0, 0], [150, 0], [300, 0], [300, 200]], t = towersAlong(line, 50, [[150, 0]])
    expect(t).toContainEqual([0, 0])
    expect(t).toContainEqual([300, 0])
    expect(t).toContainEqual([300, 200])
    // The gate has towers of its own.
    expect(t.some(p => dist(p, [150, 0]) < 40)).toBe(false)
    const s = [...t, [150, 0] as Pt].map(p => p[0] + p[1]).sort((a, b) => a - b)
    for (let i = 1; i < s.length; i++) expect(s[i]! - s[i - 1]!).toBeCloseTo(50, 5)
  })
  it('do not mind the wiggles of the line', () => {
    const line = Array.from({ length: 31 }, (_, i): Pt => [i * 10, i % 2 ? 1.5 : -1.5]), t = towersAlong(line, 60, [])
    expect(t).toHaveLength(6)
  })
  it('have no pair at the seam of a closed wall', () => {
    const line: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]], t = towersAlong(line, 50, [])
    expect(t).toHaveLength(8)
  })
})
