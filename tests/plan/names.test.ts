import { describe, expect, it, test } from 'vitest'
import { useWords } from '../../src/core/lang.ts'
import { lineDistance } from '../../src/core/geom.ts'
import { readMap, writeMap } from '../../src/core/ownMap.ts'
import { alongLine } from '../../src/core/table.ts'
import { readBrief, type Brief } from '../../src/plan/brief.ts'
import { written, type Edit } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { called } from '../../src/plan/names.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { inShape } from '../../src/plan/poly.ts'
import ru from '../../src/words/ru.json' with { type: 'json' }

test('a word fits both a street and a lane', () => {
  useWords('ru', ru)
  try { expect(['{f} Street', '{m} Lane'].map(form => ['Garden', 'Bridge', 'Fisher', 'Bear', 'Firewood', 'Far'].map(w => called(form, w)))).toEqual([['Садовая', 'Мостовая', 'Рыбацкая', 'Медвежья', 'Дровяная', 'Дальняя'].map(w => `${w} улица`), ['Садовый', 'Мостовой', 'Рыбацкий', 'Медвежий', 'Дровяной', 'Дальний'].map(w => `${w} переулок`)]) } finally { useWords('en') }
  expect(called('{f} Street', 'Garden')).toBe('Garden Street')
})

const change = (b: Brief, e: Edit): Brief => written(buildPlan(b), e)

describe('names of a town', () => {
  const plan = buildPlan(readBrief({ site: 'ford', seed: 3, population: 4000, walls: 'land', works: true } as never)), map = mapOf(plan, 'Брод'), streets = map.given.streets!
  it('are all different, and the same every time', () => {
    const quarters = plan.districts.map(d => d.name)
    expect(quarters.every(Boolean)).toBe(true)
    expect(new Set(quarters).size).toBe(quarters.length)
    expect(streets.length).toBeGreaterThan(20)
    expect(new Set(streets.map(s => s.name)).size).toBe(streets.length)
    expect(mapOf(buildPlan(readBrief({ site: 'ford', seed: 3, population: 4000, walls: 'land', works: true } as never)), 'Брод').given.streets).toEqual(streets)
  })
  it('follow from what is there', () => {
    const near = (name: string) => streets.find(s => s.name === name)!
    expect(lineDistance(plan.castleGate!.at, near('Castle Street').pts)).toBeLessThan(30)
    const market = streets.filter(s => s.main).some(s => inShape(s.pts[0]!, [plan.market]) || lineDistance(s.pts.at(-1)!, plan.market, true) < 6)
    expect(market).toBe(true)
  })
  it('stay in a file', () => {
    const back = readMap(JSON.parse(writeMap(map)), 'Брод', r => { throw new Error(r) })
    expect(back.given.streets!.map(s => s.name)).toEqual(streets.map(s => s.name))
    expect(back.districts.map(d => d.name)).toEqual(plan.districts.map(d => d.name))
  })
  it('give way to the one the user chose, until it is taken back', () => {
    const d = plan.districts[3]!, named = change(plan.brief, { do: 'set', key: `district:${d.id}`, to: { name: 'Драконий угол' } }), at = (b: typeof named) => buildPlan(b).districts.find(o => o.id === d.id)!.name
    expect(at(named)).toBe('Драконий угол')
    expect(at(change(named, { do: 'set', key: `district:${d.id}`, to: { name: '' } }))).toBe(d.name)
  })
})

test('a name goes along the straight part of a line and never upside down', () => {
  expect(alongLine([[0, 0], [30, 0]], 40)).toBeNull()
  expect(alongLine([[100, 10], [0, 10]], 40)).toMatchObject({ y: 10, turn: 0 })
  expect(alongLine([[0, 0], [20, 0], [20, 20], [0, 20], [0, 40]], 50)).toBeNull()
})
