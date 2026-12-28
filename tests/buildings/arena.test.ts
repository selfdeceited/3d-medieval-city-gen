import { describe, expect, it } from 'vitest'
import { barriersOf } from '../../src/build/barriers.ts'
import { arenaOf, halvesOf } from '../../src/core/arena.ts'
import { kindsOf, noEdits } from '../../src/core/edits.ts'
import { dist, type Pt } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { formOf, isPrecinct, Lot } from '../../src/core/halls.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { inShape } from '../../src/plan/poly.ts'

const lot = (deep: number, wide: number) => [[-deep / 2, -wide / 2], [deep / 2, -wide / 2], [deep / 2, wide / 2], [-deep / 2, wide / 2]] as Pt[]

describe('an arena', () => {
  it('is told from its name in many languages, and needs room', () => {
    for (const name of ['Амфитеатр', 'Большая арена', 'Колизей', 'Ипподром', 'Amphitheatre', 'The Hippodrome', 'Kolosseum', 'Coliseo', 'Amfiteatr', '竞技场', '闘技場']) expect(formOf({ name, size: [90, 110] }, 0), name).toBe('arena')
    for (const name of ['Храм под куполом', 'Pantheon', 'Kuppelbau', 'ドーム']) expect(formOf({ name, size: [60, 60] }, 0), name).toBe('dome')
    expect([formOf({ name: 'Arena', size: [20, 24] }, 0), formOf({ name: 'Pantheon', size: [20, 24] }, 0), formOf({ name: 'Harrenhal', size: [90, 90] }, 0)]).toEqual(['great', 'temple', 'palace'])
    expect(isPrecinct({ size: [90, 110], form: 'arena' })).toBe(true)
  })
  it('keeps its seats on the lot and its passage open, round or long', () => {
    for (const [deep, wide] of [[30, 30], [96, 116], [116, 96], [90, 240], [240, 90], [300, 300]] as const) {
      const a = arenaOf(lot(deep, wide)), what = `${deep}×${wide}`
      expect(a.circus, what).toBe(Math.max(deep, wide) > 200 && deep !== wide)
      for (const d of [0, a.deep / 2, a.deep]) for (const h of halvesOf(a, d)) {
        expect(h.length, what).toBe(a.n + 1)
        for (const [u, v] of h) { expect(Math.abs(v), what).toBeGreaterThan(a.gap - 0.01); expect(Math.abs(u), what).toBeLessThan(deep / 2); expect(Math.abs(v), what).toBeLessThan(wide / 2) }
        for (let i = 1; i < h.length; i++) expect(dist(h[i - 1] as Pt, h[i] as Pt), what).toBeLessThan(15)
      }
    }
  })
  it('stands before the walls with a road to its gate, and one can walk right through it', () => {
    let plan = buildPlan(readBrief({ site: 'plain', relief: 'flat', seed: 3, population: 4000, walls: 'full', harbour: false }))
    plan = applyEdit(plan, { do: 'add', kind: 'hall', at: [620, -60], hall: { form: 'arena' } })
    expect([faults(plan), plan.issues, plan.halls[0]!.size]).toEqual([[], [], [96, 116]])
    const city = interpret(parseCityText(writeMap(mapOf(plan, 'x')), 'x')), options = defaultOptions(), edits = noEdits(), ground = new Ground(city, prepareGround(city), options), h = city.given!.built![0]!, l = new Lot(h.ring), a = arenaOf(h.ring)
    expect(Math.min(...plan.roads.flatMap(r => r.line).map(p => dist(p, l.p(l.D, 0))))).toBeLessThan(10)
    const { solids } = barriersOf(city, { ground, options, edits, kinds: kindsOf(city, options, edits) }, [[l.at[0] - 80, l.at[1] - 80], [l.at[0] + 80, l.at[1] - 80], [l.at[0] + 80, l.at[1] + 80], [l.at[0] - 80, l.at[1] + 80]])
    for (let u = -l.D - 2; u <= l.D + 2; u += 1) for (const v of [-1, 0, 1]) expect(inShape(l.p(u, v), solids), `${u} ${v}`).toBe(false)
    for (const [u, v] of a.half(a.deep / 2)) for (const s of [-1, 1]) expect(inShape(l.p(u, s * (v + 0.3)), solids), `${u} ${v}`).toBe(true)
  })
})
