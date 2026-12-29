import { describe, expect, it } from 'vitest'
import { buildBridges } from '../../src/build/environment/bridges.ts'
import { dist } from '../../src/core/geom.ts'
import { Ground, prepareGround, WATER_LEVEL } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { flowOf } from '../../src/core/water.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

describe('piers of a bridge', () => {
  it('stand in the water of a running river, along the stream', () => {
    const city = interpret(parseCityText(writeMap(mapOf(buildPlan(readBrief({ site: 'ford', seed: 11, population: 9000, walls: 'full' })), 'x')), 'x')), grid = prepareGround(city), ground = new Ground(city, grid, defaultOptions()), sink = new MeshSink()
    buildBridges(city, ground, defaultOptions(), sink)
    expect(sink.piers.length).toBeGreaterThan(1)
    const flow = flowOf(city, grid)
    for (const { from, to, half } of sink.piers) {
      const m = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as const, k = Math.round((m[1] - grid.y0) / grid.cell) * grid.nx + Math.round((m[0] - grid.x0) / grid.cell), v = [flow[k * 2]!, flow[k * 2 + 1]!] as const, l = dist(from, to)
      expect(ground.height(...m)).toBeLessThan(WATER_LEVEL)
      expect(half).toBeLessThan(l)
      expect(Math.abs((to[0] - from[0]) * v[0] + (to[1] - from[1]) * v[1]) / l / Math.hypot(...v)).toBeGreaterThan(0.7)
    }
  })
})
