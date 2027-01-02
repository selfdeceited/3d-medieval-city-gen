import { expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { ThingLayer, trunksOf, Ways } from '../../src/build/things/lay.ts'
import { noEdits } from '../../src/core/edits.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { streetMask } from '../../src/core/streets.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

it('stalls of a market stand in rows, back to back', () => {
  const p = buildPlan(readBrief({ site: 'ford', population: 8000, seed: 1, epochs: 1, walls: 'land' })), c = interpret(parseCityText(writeMap(mapOf(p, 'x')), 'x')), o = defaultOptions(), t = c.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }
  const { built, trees } = buildCity(c, prepareGround(c), o, noEdits()), all = new ThingLayer(c, built.ground, new Ways(streetMask(c, box, 1024), box), o).lay(built.kinds, o, noEdits(), trunksOf(trees)), stalls = all.filter(q => q.kind === 'stall')
  expect(stalls.length).toBeGreaterThan(12)
  // They look two opposite ways only.
  const first = stalls[0]!.turn
  for (const s of stalls) expect(Math.abs(Math.sin(s.turn - first))).toBeLessThan(0.1)
  // Nearly each has a neighbour beside it in its row.
  const beside = stalls.filter(s => stalls.some(q => q !== s && Math.abs((q.x - s.x) * Math.cos(s.turn) + (q.y - s.y) * Math.sin(s.turn)) < 0.5 && Math.hypot(q.x - s.x, q.y - s.y) < 4.8))
  expect(beside.length / stalls.length).toBeGreaterThan(0.85)
  // Nothing stands right before a counter.
  for (const s of stalls) expect(all.filter(q => q !== s && Math.hypot(q.x - s.x - Math.cos(s.turn) * 2.6, q.y - s.y - Math.sin(s.turn) * 2.6) < 0.8).map(q => q.kind)).toEqual([])
}, 30000)
