import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { bridgeEnds } from '../../src/build/environment/bridges.ts'
import { noEdits } from '../../src/core/edits.ts'
import { add, dist, lineDistance, pointInRing, scale, sub, unit, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { Rng } from '../../src/core/random.ts'
import { Solid, Walker, type World } from '../../src/core/walk.ts'
import { city } from '../cities.ts'

function world(name: string) {
  const c = city(name), { houses, parts, built: { ground } } = buildCity(c, prepareGround(c), defaultOptions(), noEdits()), level = (x: number, y: number) => ground.height(x, y)
  const solids = [...houses, ...parts].filter(p => p.layer === 'base').map(p => new Solid(p, level))
  const w: World = { level, shore: -0.9, inside: (x, y) => ground.contains(x, y), solids: (x, y) => solids.filter(s => s.near(x, y, 1)), trunks: () => [] }
  return { c, ground, w }
}
const go = (k: Walker, to: Pt, metres: number) => { for (let s = 0; s < metres && dist(k.at, to) > 0.3; s += 0.1) k.move(...scale(unit(sub(to, k.at)), 0.1)) }
const towns = ['lowfair', 'daggerfire'].map(n => ({ n, ...world(n) }))

describe('walking', () => {
  it.each(towns)('$n: nobody gets into a house or the water', ({ c, w, ground }) => {
    const r = new Rng(4), k = new Walker(w), bad: string[] = []
    let walked = 0, starts = 0
    for (const h of c.houses.filter((_, i) => i % 9 === 0)) {
      const i = h.edges.reduce((m, e, j) => (e.clearance > h.edges[m]!.clearance ? j : m), 0), a = h.ring[i]!, b = h.ring[(i + 1) % h.ring.length]!, d = unit(sub(b, a)), at: Pt = [(a[0] + b[0]) / 2 + d[1] * 1.5, (a[1] + b[1]) / 2 - d[0] * 1.5]
      if (h.edges[i]!.clearance < 3 || !k.fits(at)) continue
      starts++
      k.place(at)
      // Straight at the house first, then anywhere at a run.
      go(k, h.centre, 4)
      const pressed = k.at
      go(k, at, 3)
      if (dist(pressed, k.at) < Math.min(0.3, dist(pressed, at) * 0.5)) bad.push(`stuck at house ${h.id}`)
      for (let leg = 0; leg < 12; leg++) {
        const turn = r.range(0, 6.28), before = k.at
        for (let s = 0; s < 25; s++) k.move(Math.cos(turn) * 0.6, Math.sin(turn) * 0.6)
        walked += dist(before, k.at)
        const home = c.houses.find(o => pointInRing(k.at, o.ring))
        if (home && lineDistance(k.at, home.ring, true) > 0.05) bad.push(`in house ${home.id} at ${k.at}`)
        if (k.z < -0.9) bad.push(`in water at ${k.at}`)
        if (k.z > ground.height(...k.at) + 6) bad.push(`too high at ${k.at}`)
      }
    }
    expect(bad).toEqual([])
    expect(starts).toBeGreaterThan(10)
    expect(walked / starts).toBeGreaterThan(20)
  }, 30_000)

  it.each(towns)('$n: gates and bridges can be crossed', ({ c, w, ground }) => {
    const k = new Walker(w), stuck: string[] = []
    let gates = 0
    for (const [i, g] of c.circuits.flatMap(x => x.gates).entries()) {
      const from = add(g.pos, scale(g.dir, 11)), to = add(g.pos, scale(g.dir, -11))
      if (!k.fits(from)) continue
      gates++
      k.place(from); go(k, to, 60)
      if (dist(k.at, to) > 3) stuck.push(`gate ${i}: ${dist(k.at, to)}`)
    }
    for (const [i, b] of c.bridges.entries()) {
      const [from, to] = bridgeEnds(b, ground)
      k.place(from)
      for (const p of [...b.path.slice(1, -1), to]) go(k, p, dist(from, to) * 2)
      if (dist(k.at, to) > 2) stuck.push(`bridge ${i} ${b.kind}: ${dist(k.at, to)}`)
    }
    expect(stuck).toEqual([])
    expect(gates).toBeGreaterThan(1)
    if (c.name.toLowerCase() === 'lowfair') expect(c.bridges.length).toBeGreaterThan(0)
  })
})

it('goes around a cart, which is no reason to look for another place to start', () => {
  const w: World = { level: () => 0, shore: -1, inside: () => true, solids: () => [], trunks: () => [{ x: 5, y: 0.1, r: 0.9, thing: true }] }, k = new Walker(w)
  k.place([0, 0])
  let near = Infinity
  for (let i = 0; i < 100; i++) { k.move(0.1, 0); near = Math.min(near, dist(k.at, [5, 0.1])) }
  expect(near).toBeGreaterThan(1.2)
  expect(k.at[0]).toBeGreaterThan(6)
  expect(k.clearOfTrees([5, 2], 3)).toBe(true)
})
