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

it('above a bridge lie only boats that pass under it', () => {
  const p = buildPlan(readBrief({ site: 'ford', population: 8000, seed: 1, epochs: 1, walls: 'land', moats: 'all', works: true })), c = interpret(parseCityText(writeMap(mapOf(p, 'x')), 'x')), o = defaultOptions(), t = c.town, box = { x0: t.minX, y0: t.minY, w: t.maxX - t.minX, h: t.maxY - t.minY }
  const { built, trees } = buildCity(c, prepareGround(c), o, noEdits()), things = new ThingLayer(c, built.ground, new Ways(streetMask(c, box, 1024), box), o).lay(built.kinds, o, noEdits(), trunksOf(trees))
  // The river runs from the east to the west, and the bridge stands in the middle.
  const bridge = Math.max(...p.bridges.flatMap(b => b.line.map(q => q[0]))), above = things.filter(q => q.x > bridge + 5), tall = ['ship', 'cog', 'carrack', 'galley']
  expect(p.bridges.length).toBeGreaterThan(0)
  expect(above.filter(q => tall.includes(q.kind)).map(q => `${q.kind} ${q.x} ${q.y}`)).toEqual([])
  expect(above.some(q => ['barge', 'boat'].includes(q.kind))).toBe(true)
}, 30000)
