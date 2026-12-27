import { describe, expect, it } from 'vitest'
import { readBrief, type Brief } from '../../src/plan/brief.ts'
import { quaysOf } from '../../src/plan/canals.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, placesOf } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { areaOf, common } from '../../src/plan/poly.ts'
import { readMap, writeMap } from '../../src/core/ownMap.ts'
import { lineDistance, type Pt } from '../../src/core/geom.ts'

const net = (r: number): Brief['canals'] => [-0.45, 0, 0.45].map(k => ({ width: 16, line: [[-1.6 * r, k * r - 0.1 * r], [0, k * r], [1.6 * r, k * r + 0.12 * r]] as Pt[] })).concat([-0.4, 0.4].map(k => ({ width: 14, line: [[k * r, -0.42 * r], [k * r + 20, 0.42 * r]] as Pt[] })))
const brief = (more: object = {}) => readBrief({ site: 'plain', relief: 'flat', population: 6000, epochs: 2, walls: 'none', castle: false, harbour: false, seed: 11, canals: net(370), ...more })

describe('canals', () => {
  const p = buildPlan(brief()), now = p.stages.at(-1)!
  it('do not stop the town: the islands between them are built over', () => {
    expect(faults(p)).toEqual([])
    expect(flaws(p, weave(p))).toEqual([])
    const inner = p.site.plots
    expect(inner.length).toBeGreaterThan(1)
    for (const o of inner) expect(areaOf(common(o, now)) / areaOf(o)).toBeGreaterThan(0.9)
  })
  it('have bridges about every hundred metres and streets along the water', () => {
    expect(p.bridges.length).toBeGreaterThan(12)
    expect(p.quays.length).toBeGreaterThan(5)
    for (const [i, a] of p.bridges.entries()) for (const b of p.bridges.slice(i + 1)) expect(Math.hypot(a.line[0][0] - b.line[0][0], a.line[0][1] - b.line[0][1])).toBeGreaterThan(8)
    expect(quaysOf(p.site, now)).toEqual(p.quays)
  })
  it('work on every kind of land, with walls and a castle', () => {
    for (const [site, seed, walls] of [['ford', 3, 'land'], ['bay', 4, 'full'], ['mouth', 5, 'land'], ['cape', 6, 'none'], ['hill', 7, 'full']] as const) {
      const q = buildPlan(brief({ site, seed, walls, castle: true, harbour: true, relief: undefined, canals: net(370)!.slice(0, 2) }))
      expect([site, faults(q), flaws(q, weave(q))]).toEqual([site, [], []])
    }
  }, 60_000)
  it('can be added, moved, narrowed and removed', () => {
    const bare = buildPlan(brief({ canals: undefined })), c = { width: 16, line: [[-500, -120], [0, -130], [500, -110]] as Pt[] }, one = applyEdit(bare, { do: 'add', kind: 'canal', line: c.line })
    expect(one.brief.rivers).toBeUndefined()
    expect(one.bridges.length).toBeGreaterThan(3)
    expect(placesOf(one).find(o => o.key === 'river:0')).toMatchObject({ kind: 'canal', name: 'Канал', width: 16 })
    const thin = applyEdit(one, { do: 'set', key: 'river:0', to: { width: 9 } })
    expect(thin.brief.canals![0]!.width).toBe(9)
    expect(applyEdit(thin, { do: 'move', key: 'river:0:1', at: [0, -150] }).brief.canals![0]!.line[1]).toEqual([0, -150])
    expect(applyEdit(one, { do: 'remove', key: 'river:0' }).site.canals).toEqual([])
  }, 60_000)
  it('lose one bridge without losing the others', () => {
    const all = placesOf(p).filter(o => o.kind === 'bridge'), gone = all[Math.floor(all.length / 2)]!, q = applyEdit(p, { do: 'remove', key: gone.key })
    expect(q.bridges.some(b => lineDistance(gone.at, b.line) < 8)).toBe(false)
    const kept = all.filter(o => o !== gone && q.bridges.some(b => lineDistance(o.at, b.line) < 20)).length
    expect(kept).toBeGreaterThan(0.85 * (all.length - 1))
  }, 60_000)
  it('keep their stone banks in a saved map', () => {
    const m = mapOf(p, 'x'), back = readMap(JSON.parse(writeMap(m)), 'x', r => { throw new Error(r) })
    expect(back.given.quays!.length).toBe(p.quays.length)
    expect(back.rivers.filter(r => r.canal).length).toBe(5)
  })
  it('refuse nonsense', () => {
    expect(() => brief({ canals: [{ line: [[0, 0]], width: 10 }] })).toThrow('от 2 до 80')
    expect(() => brief({ canals: [{ line: [[0, 0], [9, 9]], width: 90 }] })).toThrow('canals[0].width')
  })
})
