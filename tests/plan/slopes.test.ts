import { expect, it } from 'vitest'
import { dist, lerp, type Pt } from '../../src/core/geom.ts'
import { layLanes } from '../../src/plan/blocks.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { divide, toilOn } from '../../src/plan/districts.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { Rng } from '../../src/core/random.ts'
import { TOWNS } from '../../src/plan/towns.ts'

/** Shares of side streets steeper than 15 and 25 in 100. */
function steep(brief: object): [number, number] {
  const p = buildPlan(readBrief(brief)), g = p.site.grid, z = (q: Pt) => g.read(p.site.height, q)
  let all = 0, a = 0, b = 0
  for (const { line } of layLanes(p).lanes) for (let i = 1; i < line.length; i++) {
    const n = Math.max(1, Math.round(dist(line[i - 1]!, line[i]!) / 8))
    for (let k = 0; k < n; k++) { const u = lerp(line[i - 1]!, line[i]!, k / n), v = lerp(line[i - 1]!, line[i]!, (k + 1) / n), m = dist(u, v), s = Math.abs(z(u) - z(v)) / Math.max(m, 0.5); all += m; if (s > 0.15) a += m; if (s > 0.25) b += m }
  }
  return [a / all, b / all]
}

it('streets run along a slope and climb it slowly', () => {
  for (const id of ['siena', 'kazan']) {
    const [hard, hardest] = steep({ ...TOWNS.find(t => t.id === id)!.brief, population: 11000, seed: 2 })
    expect(hard, id).toBeLessThan(0.16)
    expect(hardest, id).toBeLessThan(0.04)
  }
})

it('a block on a slope is divided along it, on level ground across its length', () => {
  const ring: Pt[] = [[-50, -40], [50, -40], [50, 40], [-50, 40]], site = buildPlan(readBrief({ site: 'plain', population: 1000, epochs: 1, seed: 1 })).site, g = site.grid
  const turn = (height: Float32Array) => { const l = divide(ring, new Rng(5), 'usual', undefined, toilOn({ ...site, height }))!, d = [Math.abs(l.at(-1)![0] - l[0]![0]), Math.abs(l.at(-1)![1] - l[0]![1])]; return d[0]! > d[1]! ? 'x' : 'y' }
  expect(turn(g.make(() => 5))).toBe('y')
  expect(turn(g.make((_, y) => 60 + 0.3 * y))).toBe('x')
})
