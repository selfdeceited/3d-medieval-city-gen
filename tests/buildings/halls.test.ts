import { describe, expect, it } from 'vitest'
import { buildHalls } from '../../src/build/buildings/halls.ts'
import type { City } from '../../src/core/city.ts'
import type { Pt, Ring } from '../../src/core/geom.ts'
import { Ground, prepareGround } from '../../src/core/ground.ts'
import { formOf, HALL_FORMS, type HallShape } from '../../src/core/halls.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink } from '../../src/core/mesh.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { applyEdit, settle } from '../../src/plan/edit.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { heights, triangles } from './helpers.ts'

const plan = buildPlan(readBrief({ site: 'plain', relief: 'flat', seed: 6, population: 4000, squares: [[[-110, -90], [110, -90], [110, 90], [-110, 90]]], halls: [{ at: [-50, 20], size: [50, 60], name: 'Дворец герцога' }, { at: [50, 20], size: [30, 34], turn: 180, form: 'none' }] }))
const text = writeMap(mapOf(plan, 'Проба')), city = interpret(parseCityText(text, 'x')), ground = new Ground(city, prepareGround(city), defaultOptions())
const rect = (deep: number, wide: number, a = 0.4): Ring => { const c = Math.cos(a), s = Math.sin(a); return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]): Pt => [(x * deep * c - y * wide * s) / 2, (x * deep * s + y * wide * c) / 2]) }
const draw = (h: HallShape) => { const sink = new MeshSink(); buildHalls({ ...city, given: { ...city.given!, built: [h] } } as City, ground, defaultOptions(), sink); return sink.finish() }

describe('ready looks of the buildings of a plan', () => {
  it('are told from the name, and from the size without one', () => {
    const say = (name: string, size: [number, number] = [50, 60], n = 0) => formOf({ name, size }, n)
    expect([say('Королевский дворец'), say('Королевский дворец', [50, 60], 1), say('Большой зал Совета'), say('Fortress'), say('Усадьба в парке'), say('Подворье у канала'), say('Трактир «Барсучья нора»'), say('Town hall'), say('Cathedral'), say('Монастырь у реки'), say('Monastery', [30, 40])]).toEqual(['palace', 'court', 'great', 'keep', 'manor', 'inn', 'inn', 'townhall', 'temple', 'abbey', 'temple'])
    expect([formOf({ size: [60, 60] }, 0), formOf({ size: [28, 30] }, 0), formOf({ size: [20, 24] }, 0), formOf({ name: 'Серебряный дельфин', size: [14, 18] }, 0)]).toEqual(['palace', 'townhall', 'manor', 'inn'])
    expect(formOf({ name: 'Town hall', size: [30, 30], form: 'great' }, 0)).toBe('great')
  })
  it('may be round, in any language, when there is room', () => {
    for (const name of ['Круглый зал', 'Круглая палата совета', 'The Round Hall', 'Rundhalle', 'Salle ronde', 'Sala redonda', 'Salão redondo', 'Okrągła sala', '圆形大厅', '円形の広間']) expect(formOf({ name, size: [36, 36] }, 0), name).toBe('round')
    expect([formOf({ name: 'Круглый зал', size: [12, 14] }, 0), formOf({ name: 'Большой зал Совета', size: [36, 36] }, 0), formOf({ name: 'Rotunda', size: [60, 60] }, 0)]).toEqual(['great', 'great', 'dome'])
  })
  it('stay on their ground in every size, whole and not too heavy', () => {
    const wrong: string[] = []
    for (const [form] of HALL_FORMS) if (form !== 'none') for (const [deep, wide] of [[6, 7], [14, 18], [26, 30], [46, 50], [90, 120], [16, 70], [70, 18]] as const) for (const seed of [0, 1, 2, 3, 4, 5]) {
      const parts = draw({ ring: rect(deep, wide), form: formOf({ size: [deep, wide], form }, seed) as HallShape['form'], seed }), what = `${form} ${deep}×${wide} ${seed}`, { max } = heights(parts), c = Math.cos(0.4), s = Math.sin(0.4)
      let out = 0
      for (const p of parts) for (let i = 0; i < p.positions.length; i += 3) { const x = p.positions[i]!, y = p.positions[i + 1]!; if (!Number.isFinite(x + y + p.positions[i + 2]!)) throw new Error(what); out = Math.max(out, Math.abs(x * c + y * s) - deep / 2, Math.abs(y * c - x * s) - wide / 2) }
      const high = max - ground.height(0, 0), n = triangles(parts)
      if (out > 4.5 || high < 5 || high > 95 || n > 40_000) wrong.push(`${what}: ${out.toFixed(1)} m outside, ${high.toFixed(1)} m high, ${n} triangles`)
    }
    expect(wrong).toEqual([])
  })
  it('differ between neighbours', () => {
    const tops = [0, 1, 2, 3, 4].map(seed => heights(draw({ ring: rect(60, 70), form: 'palace', seed })).max.toFixed(1))
    expect(new Set(tops).size).toBe(5)
  })
  it('come to the scene with the plan, unless the place stays empty', () => {
    expect(city.given!.built!.map(h => h.form)).toEqual(['palace'])
    const keep = applyEdit(plan, { do: 'set', key: 'hall:1', to: { form: 'keep' } })
    expect(settle(keep).halls![1]!.form).toBe('keep')
    expect(settle(applyEdit(keep, { do: 'set', key: 'hall:1', to: { form: null } })).halls![1]!.form).toBeUndefined()
    expect(() => readBrief({ halls: [{ at: [0, 0], size: [20, 20], form: 'igloo' }] })).toThrow(BriefError)
  })
})
