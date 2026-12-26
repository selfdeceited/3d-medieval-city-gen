import { describe, expect, it } from 'vitest'
import { bridgeEnds, buildBridges } from '../../src/build/environment/bridges.ts'
import { pierLine } from '../../src/build/environment/props.ts'
import { buildWalls } from '../../src/build/environment/walls.ts'
import type { City } from '../../src/core/city.ts'
import { dist, lerp, lineDistance, sub, unit, type Pt } from '../../src/core/geom.ts'
import { Ground, WATER_LEVEL } from '../../src/core/ground.ts'
import { MeshSink, normalOf, type V3 } from '../../src/core/mesh.ts'
import { landOf } from '../cities.ts'
import { build, cities, insideBox, options, triangles, type Triangle } from './cities.ts'

const styles = [
  options(), options(o => { o.walls.towerRoof = 'open'; o.walls.battlements = false; o.environment.relief = 0; o.land.castle = 0 }),
  options(o => { o.walls.height = 5; o.walls.towerHeight = 6; o.environment.relief = 1 }), options(o => { o.walls.height = 14; o.walls.towerHeight = 22; o.environment.relief = 1 }),
]
const wallsOf = (city: City, ground: Ground, o = styles[0]!) => { const s = new MeshSink(); buildWalls(city, ground, o, s); return s.finish() }

describe.each(cities)('$name', loaded => {
  const { city, grid } = loaded

  it('keeps every gate passage open', () => {
    for (const o of styles) {
      const ground = new Ground(city, grid, o), all = [...triangles(build(loaded, o).parts)]
      for (const g of city.circuits.flatMap(c => c.gates)) {
        const [dx, dy] = g.dir, half = g.roadWidth / 2 - 0.5
        const local = ([x, y, z]: V3): V3 => { const a = x - g.pos[0], b = y - g.pos[1]; return [a * dx + b * dy, b * dx - a * dy, z] }
        const near = all.filter(t => t.some(([x, y]) => Math.hypot(x - g.pos[0], y - g.pos[1]) < 60)).map(t => t.map(local))
        for (let s = -10; s < 10; s += 1) {
          const z = Math.max(...[-half, 0, half].flatMap(w => [s, s + 1].map(k => ground.height(g.pos[0] + dx * k - dy * w, g.pos[1] + dy * k + dx * w))))
          const hit = near.find(t => insideBox(t, [s, -half, z + 0.05], [s + 1, half, z + 4]).length > 2)
          expect(hit, `gate ${g.pos.map(Math.round)} blocked ${s} m along the road`).toBeUndefined()
        }
      }
    }
  })

  it('builds no wall on the shoreline or across a river', () => {
    const ground = new Ground(city, grid, landOf(0.45)), all = [...triangles(wallsOf(city, ground))]
    for (const r of city.rivers) for (const t of all) for (const p of t) expect(lineDistance([p[0], p[1]], r.pts)).toBeGreaterThan(r.width / 2 - 6.5)
    const built = city.circuits.flatMap(c => [...c.spans.flat(), ...c.towers, ...c.gates.map(g => g.pos)])
    for (const { ring } of city.walls) ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      if (!city.water.some(w => [a, lerp(a, b, 0.5), b].every(p => lineDistance(p, w, true) < 1.5))) return
      const l = dist(a, b)
      if (l < 34) return
      for (const t of all) for (const [x, y] of t) {
        const p: Pt = [x, y]
        if (lineDistance(p, [lerp(a, b, 16 / l), lerp(a, b, 1 - 16 / l)]) < 5 && built.every(q => dist(p, q) > 12)) expect.fail(`wall on the shore at ${p.map(Math.round)}`)
      }
    })
  })

  it('closes the wall between towers and gatehouses', () => {
    const ground = new Ground(city, grid, landOf(0.45)), points = [...triangles(wallsOf(city, ground))].flat()
    for (const c of city.circuits) for (const [a, b] of c.spans) for (const p of [a, b]) {
      const top = Math.max(...points.filter(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 5).map(q => q[2]))
      expect(top - ground.height(...p)).toBeGreaterThan(styles[0]!.walls.height - 1.5)
    }
  })

  it('lays bridges above the water, from ground to ground', () => {
    const ground = new Ground(city, grid, landOf(0.45))
    for (const b of city.bridges.filter(b => b.path.every(p => ground.contains(...p)))) {
      const s = new MeshSink()
      buildBridges({ ...city, bridges: [b] }, ground, styles[0]!, s)
      const deck = [...triangles(s.finish().filter(p => p.material === (b.kind === 'road' ? 'paving' : 'planks')))].filter(up), ends = bridgeEnds(b, ground)
      const path: Pt[] = [ends[0], ...b.path.slice(1, -1), ends[1]]
      for (let i = 0; i + 1 < path.length; i++) for (let t = 0; t <= 20; t++) {
        const p = lerp(path[i]!, path[i + 1]!, t / 20), z = heightAt(deck, p)
        if ((i || t) && (i + 2 < path.length || t < 20)) expect(z, `hole in the bridge at ${p.map(Math.round)}`).toBeGreaterThan(WATER_LEVEL + 0.8)
      }
      for (const [end, next] of [[ends[0], path[1]!], [ends[1], path.at(-2)!]] as const) {
        const d = unit(sub(next, end)), z = heightAt(deck, [end[0] + d[0] * 0.2, end[1] + d[1] * 0.2])
        expect(Math.abs(z - ground.height(...end))).toBeLessThan(0.35)
        expect(ground.height(...end)).toBeGreaterThan(-0.3)
      }
    }
  })

  it('starts piers on land and ends them over water', () => {
    const ground = new Ground(city, grid, landOf(0.45))
    for (const p of city.piers) {
      const [land, sea] = pierLine(p, ground)
      expect(ground.height(...land)).toBeGreaterThan(-0.3)
      expect(ground.height(...sea)).toBeLessThan(WATER_LEVEL)
    }
  })

  it('stands on a flat base without relief, repeats itself, and stays inside the budget', () => {
    const o = options(o => { o.environment.relief = 0; o.land.castle = 0 }), a = build(loaded, o), b = build(loaded, o)
    expect(a.ground.heights.reduce((m, h) => Math.max(m, h), 0)).toBeCloseTo(0)
    expect(b.parts).toEqual(a.parts)
    expect(b.trees).toEqual(a.trees)
    // Towers and their conical roofs are the tallest things here.
    let high = 0, count = 0
    for (const t of triangles(a.parts)) { count++; for (const p of t) { high = Math.max(high, p[2]); expect(Number.isFinite(p[0] + p[1] + p[2])).toBe(true) } }
    expect(high).toBeLessThan(45)
    expect(count).toBeLessThan(250_000)
    for (const { data } of a.trees) for (let i = 0; i < data.length; i += 6) expect(Math.abs(data[i + 2]!)).toBeLessThan(0.5)
  })
})

const up = (t: Triangle) => (normalOf(t)?.[2] ?? 0) > 0.5
function heightAt(ts: readonly Triangle[], [x, y]: Pt): number {
  let z = -Infinity
  for (const [a, b, c] of ts) {
    const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det
    if (u > -0.01 && v > -0.01 && u + v < 1.01) z = Math.max(z, u * a[2] + v * b[2] + (1 - u - v) * c[2])
  }
  return z
}
