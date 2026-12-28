import { expect, it } from 'vitest'
import { interpret } from '../../src/core/interpret.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { armsOf } from '../../src/core/arms.ts'
import { townArms } from '../../src/plan/arms.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { applyEdit, settle } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const raw = { site: 'ford', population: 2500, seed: 4, epochs: 1 }, p = buildPlan(readBrief(raw)), arms = townArms(p)

it('the town gets its arms with the plan and brings them to the scene', () => {
  const c = interpret(parseCityText(writeMap(mapOf(p, 'Проба')), 'x'))
  expect(armsOf(c)).toEqual(arms)
  expect(c.given!.seed).toBe(4)
})
it('a draft remembers them, whatever becomes of the town', () => {
  const kept = settle(p)
  expect(kept.arms).toEqual(arms)
  expect(townArms(buildPlan(readBrief(JSON.parse(JSON.stringify(kept)))))).toEqual(arms)
})
it('one part is changed by hand and the rest stays readable', () => {
  const q = applyEdit(p, { do: 'town', to: { arms: { ...arms, charge: 'fish' } } })
  expect(townArms(q)).toEqual({ ...arms, charge: 'fish' })
  expect(q.roads).toEqual(p.roads)
})
it('unknown words in a brief are named', () => {
  expect(() => readBrief({ ...raw, arms: { charge: 'dragon' } })).toThrow(/charge/)
  expect(() => readBrief({ ...raw, arms: { colour: 'red' } })).toThrow(/colour/)
})
