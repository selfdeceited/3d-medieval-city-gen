import { expect, it } from 'vitest'
import { dist, lineDistance, signedArea, type Pt, type Ring } from '../../src/core/geom.ts'
import { castleHill } from '../../src/core/land.ts'
import { readMap, writeMap } from '../../src/core/ownMap.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { weave } from '../../src/plan/fabric.ts'
import { boxOf } from '../../src/plan/faces.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { areaOf, crossings, cut, join } from '../../src/plan/poly.ts'
import { glacis } from '../../src/plan/site.ts'

const plan = (v: object) => buildPlan(readBrief(v)), middle = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const share = (a: number[], t: number) => a.sort((x, y) => x - y)[Math.floor(a.length * t)]!

it.each([{ site: 'plain', river: 'stream', population: 5000 }, { site: 'fork', population: 9000 }, { site: 'ford', population: 8000 }, { site: 'mouth', population: 8000 }])('puts two towers face to face where the wall meets a river: %o', brief => {
  let met = 0
  for (const seed of [2, 3]) {
    const p = plan({ ...brief, seed })
    expect(faults(p)).toEqual([])
    for (const o of p.site.rivers) for (const h of p.stages.at(-1)!.flatMap(r => crossings(o.line, r, true))) if (p.site.grid.read(p.site.sea, h.at) > 60) { met++; expect(p.waters.some(w => dist(middle(w.a, w.b), h.at) < 3), `${seed}: ${h.at}`).toBe(true) }
    const m = mapOf(p, 'x'), city = m.given.circuits.find(c => c.role === 'city')!
    expect(city.waters ?? []).toHaveLength(p.waters.length)
    for (const w of city.waters ?? []) {
      expect(dist(w.a, w.b)).toBeLessThan(w.width + 13)
      for (const q of [w.a, w.b]) expect(Math.min(...city.towers.map(t => dist(t, q)), ...city.gates.flatMap(g => g.jambs.map(j => dist(j, q))))).toBeLessThan(18)
      // Nothing else of the wall stands in the water next to it.
      for (const o of p.site.rivers) for (const s of city.spans) if (dist(s[0], w.a) < 150) expect(crossings(s, o.line)).toEqual([])
    }
    expect(readMap(JSON.parse(writeMap(m)), 'x', r => { throw Error(r) }).given.circuits.find(c => c.role === 'city')!.waters?.map(w => w.arches)).toEqual(city.waters?.map(w => w.arches))
  }
  expect(met).toBeGreaterThan(0)
})

it('keeps the ground around a castle bare and its own quarter off it', () => {
  for (const [site, population, seed] of [['hill', 5000, 1354], ['mouth', 8000, 1354], ['ford', 12000, 5]] as const) {
    const p = plan({ site, population, seed }), belt = glacis({ population }), near = weave(p).houses.filter(h => h.role !== 'castle').map(h => Math.min(...h.ring.map(q => lineDistance(q, p.castle!, true))))
    expect(Math.min(...near), site).toBeGreaterThan(belt - 1)
    for (const n of p.nuclei) if (n.kind === 'castle') expect(lineDistance(n.at, p.castle!, true)).toBeGreaterThan(belt)
  }
})

it('lets the town rise with its castle', () => {
  const ring: Ring = [[-30, -30], [30, -30], [30, 30], [-30, 30]], bare = 24
  for (const height of [15, 40, 70]) for (const steep of [0, 0.45]) {
    const at = castleHill(ring, height, steep, bare)
    expect(at([0, 0])).toBe(height)
    for (let d = bare; d < 500; d += 2) { const fall = (at([30 + d, 0]) - at([32 + d, 0])) / 2; expect(fall).toBeGreaterThanOrEqual(0); expect(fall, `${height} ${steep} ${d}`).toBeLessThan(0.2) }
  }
  // A rock: the houses stay where they were.
  expect(castleHill(ring, 40, 1, bare)([30 + bare, 0])).toBeCloseTo(0)
})

it('divides blocks into compact yards and gardens', () => {
  for (const [site, population] of [['mouth', 8000], ['hill', 5000]] as const) {
    const p = plan({ site, population, seed: 1354 }), w = weave(p), all = w.yards.filter(y => signedArea(y.ring) > 60), boxes = all.map(y => boxOf(y.ring)), fences = mapOf(p, 'x', w).given.fences.map(f => dist(f.pts[0]!, f.pts.at(-1)!))
    expect(share(boxes.map(b => b.long / b.wide), 0.9)).toBeLessThan(2.3)
    expect(share(fences, 0.99)).toBeLessThan(42)
    // Every house has its yard, and no two yards claim the same land.
    const homes = w.houses.flatMap((h, i) => (h.role === 'house' && !h.back ? [i] : []))
    expect(w.yards.flatMap(y => y.houses).sort((a, b) => a - b)).toEqual(homes)
    const land = w.yards.map(y => [y.ring])
    expect(w.yards.reduce((s, y) => s + signedArea(y.ring), 0) - areaOf(join(...land))).toBeLessThan(0.004 * areaOf(join(...land)))
    expect(areaOf(cut(join(...homes.map(i => [w.houses[i]!.ring])), join(...land)))).toBeLessThan(0.01 * areaOf(join(...land)))
  }
})
