import { describe, expect, it } from 'vitest'
import { gateNames } from '../../src/core/gates.ts'
import { interpret } from '../../src/core/interpret.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { applyAll } from '../../src/plan/batch.ts'
import { BriefError, defaultBrief, readBrief } from '../../src/plan/brief.ts'
import { drawPlan } from '../../src/plan/draw.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { gatesOf, nameStreets } from '../../src/plan/names.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'

const start = buildPlan(settle(buildPlan({ ...defaultBrief(), seed: 5, population: 4000, hills: [{ at: [300, 250], radius: 120, height: 20 }] })))
const streets = (p: Plan) => nameStreets(p, weave(p).lanes), named = (p: Plan, key: string) => placesOf(p).find(o => o.key === key)!
const cityOf = (p: Plan) => interpret(parseCityText(writeMap(mapOf(p, 'Town')), 'Town.city3d.json'))

describe('names of the user', () => {
  it('go to streets, gates, squares, hills and the land in one batch, and come back when emptied', () => {
    const before = streets(start), side = before.find(s => !s.main)!, main = before[0]!, gates = placesOf(start).filter(o => o.kind === 'gate')
    expect(gates.length).toBe(gatesOf(start).length)
    const p = applyAll(start, [
      { do: 'set', key: side.key, to: { name: 'Candle Row' } }, { do: 'set', key: main.key, to: { name: '  King’s Way ' } }, { do: 'set', key: 'gate:0', to: { name: 'Lion Gate' } },
      { do: 'add', kind: 'label', at: [-320, -200], name: 'Gull Bay' }, { do: 'add', kind: 'square', at: start.anchors.market }, { do: 'set', key: 'square:0', to: { name: 'Old Fair' } }, { do: 'set', key: 'hill:0', to: { name: 'Crow Hill' } },
    ])
    const now = streets(p), city = cityOf(p)
    expect(now.filter(s => s.own).map(s => s.name).sort()).toEqual(['Candle Row', 'King’s Way'])
    expect(new Set(now.map(s => s.name)).size).toBe(now.length)
    expect(named(p, 'gate:0')).toMatchObject({ name: 'Lion Gate', called: 'Lion Gate' })
    expect(named(p, 'square:0').name).toBe('Old Fair')
    // The same names come into 3D.
    expect(gateNames(city).map(g => g.title)).toContain('Lion Gate')
    expect(city.given!.titles![0]).toBe('Old Fair')
    expect(city.given!.labels!.map(l => l.name).sort()).toEqual(['Crow Hill', 'Gull Bay'])
    expect(city.given!.streets!.map(s => s.name)).toContain('Candle Row')
    const svg = drawPlan(p, { labels: true, fabric: weave(p) })
    for (const n of ['Candle Row', 'Lion Gate', 'Old Fair', 'Crow Hill', 'Gull Bay']) expect(svg).toContain(`>${n}<`)
    const back = applyAll(p, [...now.filter(s => s.own).map(s => ({ do: 'set' as const, key: s.key, to: { name: '' } })), { do: 'set', key: 'gate:0', to: { name: '' } }, { do: 'set', key: 'square:0', to: { name: ' ' } }, { do: 'set', key: 'hill:0', to: { name: '' } }, { do: 'remove', key: 'label:0' }])
    expect(back.brief.names).toBeUndefined()
    expect(back.brief.labels).toBeUndefined()
    expect(back.brief.hills![0]).not.toHaveProperty('name')
    expect(named(back, 'gate:0').name).toBe(gates[0]!.name)
  })

  it('leave the names of all other streets as they were', () => {
    const before = streets(start), s = before.at(-1)!, after = streets(applyEdit(start, { do: 'set', key: s.key, to: { name: 'Candle Row' } }))
    expect(after.filter((o, i) => o.name !== before[i]!.name).map(o => o.name)).toEqual(['Candle Row'])
    expect(after.at(-1)!.key).toBe(s.key)
  })

  it('stay with their gate and main street when the town grows', () => {
    const main = streets(start)[0]!, p = applyAll(start, [{ do: 'set', key: 'gate:0', to: { name: 'Lion Gate' } }, { do: 'set', key: main.key, to: { name: 'King’s Way' } }, { do: 'town', to: { population: 4800 } }])
    expect(placesOf(p).filter(o => o.name === 'Lion Gate')).toHaveLength(1)
    expect(streets(p).filter(s => s.name === 'King’s Way')).toHaveLength(1)
  })

  it('move with a square and go away with it', () => {
    let p = applyAll(start, [{ do: 'add', kind: 'square', at: start.anchors.market }, { do: 'set', key: 'square:0', to: { name: 'Old Fair' } }])
    const at = named(p, 'square:0').at
    p = applyEdit(p, { do: 'move', key: 'square:0', at: [at[0] + 40, at[1]] })
    expect(named(p, 'square:0').name).toBe('Old Fair')
    expect(applyEdit(p, { do: 'remove', key: 'square:0' }).brief.names).toBeUndefined()
  })

  it('are checked', () => {
    expect(() => applyEdit(start, { do: 'set', key: 'way:abc', to: { name: 'x' } })).toThrow(EditError)
    expect(() => applyEdit(start, { do: 'set', key: 'gate:0', to: { width: 5 } })).toThrow(EditError)
    expect(() => applyEdit(start, { do: 'move', key: 'gate:0', at: [0, 0] })).toThrow(EditError)
    expect(() => applyEdit(start, { do: 'set', key: 'gate:99', to: { name: 'x' } })).toThrow(EditError)
    expect(() => readBrief({ names: [{ of: 'house', at: [0, 0], name: 'x' }] })).toThrow(BriefError)
    expect(() => readBrief({ labels: [{ at: [0, 0], name: ' ' }] })).toThrow(BriefError)
    expect(() => readBrief({ labels: [{ at: [0, 0], name: 'x'.repeat(61) }] })).toThrow(BriefError)
  })
})
