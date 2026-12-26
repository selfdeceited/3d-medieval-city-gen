import { describe, expect, it } from 'vitest'
import { districtLook, kindsOf, noEdits, wardIn, type Edits } from '../../src/core/edits.ts'
import { signedArea } from '../../src/core/geom.ts'
import { buildCity } from '../../src/build/index.ts'
import type { HouseFact } from '../../src/build/buildings/house.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions, PRESETS } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { KINDS } from '../../src/core/trades.ts'
import { WARDS, wardLook, type Ward } from '../../src/core/wards.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { drawPlan, WARD_COLOURS } from '../../src/plan/draw.ts'
import { applyEdit } from '../../src/plan/edit.ts'
import { weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { edgeDistance } from '../../src/plan/poly.ts'

const make = (b: object) => buildPlan(readBrief(b)), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const towns = (['ford', 'cape', 'hill', 'fork'] as const).map((site, i) => make({ site, seed: 3 + i, population: 7000 })), base = towns[0]!, cloth = weave(base), text = writeMap(mapOf(base, 'x', cloth)), city = interpret(parseCityText(text, 'x'))

describe('who lives in a district', () => {
  it('follows the place', () => {
    const far = (w: Ward) => mean(towns.flatMap(p => p.districts.filter(d => d.ward === w).map(d => edgeDistance(d.shape[0]![0]!, [p.market]) / p.site.R)))
    for (const p of towns) expect(p.districts.some(d => d.ward === 'merchant' && p.market.some(q => edgeDistance(q, d.shape) < 40))).toBe(true)
    expect(far('merchant')).toBeLessThan(far('rich'))
    expect(far('rich')).toBeLessThan(far('poor'))
    expect(new Set(towns.flatMap(p => p.districts.map(d => d.ward))).size).toBe(WARDS.length)
  })
  it('shows in the size of houses', () => {
    const size = (w: Ward) => mean(towns.flatMap(p => { const ids = new Set(p.districts.filter(d => d.ward === w).map(d => d.id)); return weave(p).houses.filter(h => h.role === 'house' && ids.has(h.district)).map(h => signedArea(h.ring)) }))
    expect(size('rich')).toBeGreaterThan(1.25 * size('poor'))
  })
  it('can be changed on a draft and given back', () => {
    const d = base.districts.find(o => o.ward !== 'poor' && o.kind === 'new')!, key = `district:${d.id}`, q = applyEdit(base, { do: 'set', key, to: { ward: 'poor' } })
    expect(q.districts.map(o => [o.id, o.id === d.id ? 'poor' : o.ward])).toEqual(base.districts.map(o => [o.id, o.id === d.id ? 'poor' : o.ward]))
    expect(q.districts.find(o => o.id === d.id)!.ward).toBe('poor')
    expect(q.roads).toEqual(base.roads)
    const others = (w: typeof cloth) => w.houses.filter(h => h.role === 'house' && h.district !== d.id).map(h => h.ring)
    expect(others(weave(q))).toEqual(others(cloth))
    // The density stays when the kind goes, and the other way round.
    const both = applyEdit(q, { do: 'set', key, to: { density: 1.5 } })
    expect(both.brief.areas).toMatchObject([{ density: 1.5, ward: 'poor' }])
    expect(applyEdit(both, { do: 'set', key, to: { ward: null } }).brief.areas).toMatchObject([{ density: 1.5 }])
    expect(weave(applyEdit(q, { do: 'set', key, to: { ward: null } })).houses).toEqual(cloth.houses)
    expect(() => applyEdit(base, { do: 'set', key, to: { width: 3 } })).toThrow('ward')
  })
  it('rejects unknown kinds', () => { for (const areas of [[{ at: [0, 0] }], [{ at: [0, 0], ward: 'toString' }]]) expect(() => readBrief({ site: 'ford', areas })).toThrow('areas[0]') })
  it('colours the plan', () => { const s = drawPlan(base, { labels: false, fabric: cloth }); for (const w of new Set(base.districts.map(d => d.ward))) expect(s).toContain(WARD_COLOURS[w]) })
})

describe('districts of the scene', () => {
  const o = defaultOptions()
  it('come with the map; an older map has none', () => {
    expect(city.districts.map(d => d.ward)).toEqual(base.districts.map(d => d.ward))
    const old = JSON.parse(text) as { districts: { ward?: string }[] }
    for (const d of old.districts) delete d.ward
    old.districts[0]!.ward = 'constructor'
    expect(interpret(parseCityText(JSON.stringify(old), 'x')).districts.every(d => d.ward === undefined)).toBe(true)
  })
  it('have trades of their own', () => {
    const share = (w: Ward, group: string, e = noEdits(), opts = o) => { const k = kindsOf(city, opts, e), h = city.houses.filter(x => x.role === 'house' && wardIn(city, x.district, noEdits()) === w); return h.filter(x => KINDS[k[x.id]!].group === group).length / h.length }
    expect(share('craft', 'workshop')).toBeGreaterThan(2.5 * share('rich', 'workshop'))
    expect(share('merchant', 'shop')).toBeGreaterThan(1.5 * share('craft', 'shop'))
    const own: Edits = { ...noEdits(), districts: Object.fromEntries(city.districts.map((_, i) => [i, { workshops: 0 }])) }
    expect(share('craft', 'workshop', own)).toBeLessThan(0.03)
  })
  it('look alike when the difference is off', () => {
    const plain = { ...o, buildings: { ...o.buildings, wards: 0 } }, bare = { ...city, districts: city.districts.map(({ ward: _, ...d }) => d) }
    expect(kindsOf(city, plain, noEdits())).toEqual(kindsOf(bare, o, noEdits()))
    for (const [w] of WARDS) expect(wardLook(plain, w).buildings).toEqual(plain.buildings)
  })
  it('keep within the limits of every style, and an edit is stronger', () => {
    for (const { options } of PRESETS) for (const [w] of WARDS) {
      const { buildings: b, ...rest } = wardLook(options, w)
      for (const k of ['stone', 'brick', 'planks', 'base', 'jetty', 'carving', 'balconies', 'turrets'] as const) { expect(b[k]).toBeGreaterThanOrEqual(0); expect(b[k]).toBeLessThanOrEqual(1) }
      expect(b.minFloors).toBeLessThanOrEqual(Math.max(b.maxFloors, options.buildings.minFloors))
      for (const v of [rest.workshops, rest.shops]) expect(v).toBeLessThanOrEqual(0.6)
      for (const c of b.wallColours) expect(c).toMatch(/^#[0-9a-f]{6}$/)
    }
    const poor = districtLook(o, 'poor', undefined), mine = districtLook(o, 'poor', { roofCover: 'tile' })
    expect(poor.thatch).toBeGreaterThan(0.5)
    expect(mine).toEqual({ ...poor, thatch: 0 })
  })
  it('look different', () => {
    const facts = buildCity(city, prepareGround(city), o, noEdits()).facts, homes = (w: Ward) => city.houses.filter(h => h.role === 'house' && wardIn(city, h.district, noEdits()) === w).map(h => facts.get(h.id)!), part = (w: Ward, is: (f: HouseFact) => boolean) => homes(w).filter(is).length / homes(w).length
    expect(mean(homes('rich').map(f => f.floors))).toBeGreaterThan(mean(homes('poor').map(f => f.floors)) + 1)
    expect(part('rich', f => f.walls === 'stone')).toBeGreaterThan(2 * part('poor', f => f.walls === 'stone'))
    expect(part('poor', f => f.cover === 'thatch')).toBeGreaterThan(0.5)
    expect(part('rich', f => f.cover === 'thatch')).toBe(0)
  })
  it('are kept in a project file', () => { expect(cleanEdits({ districts: { 1: { ward: 'rich' }, 2: { ward: 'valueOf' } } }).districts).toEqual({ 1: { ward: 'rich' } }) })
})
