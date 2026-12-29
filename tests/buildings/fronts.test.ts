import { describe, expect, it } from 'vitest'
import { nearest } from '../../src/app/city/settings.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { stoneColours, wallColours } from '../../src/build/environment/palette.ts'
import { noEdits } from '../../src/core/edits.ts'
import { MeshSink, rgb } from '../../src/core/mesh.ts'
import { CHOICES, defaultOptions, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { cleanOptions } from '../../src/core/project.ts'
import { WARDS, wardLook } from '../../src/core/wards.ts'
import { build, loadCity, triangles } from './helpers.ts'

const large = loadCity('lowfair'), preset = (id: string): StyleOptions => structuredClone(PRESETS.find(p => p.id === id)!.options)
const facts = (id: string) => [...buildBuildings(large.city, large.ground, preset(id), new MeshSink(), { edits: noEdits() }).values()]
/** What makes a style, as a file keeps it. */
const saved = (o: StyleOptions) => JSON.parse(JSON.stringify(o)) as StyleOptions

describe('trades in their style', () => {
  it('shows other shop fronts in every way', () => {
    const count = CHOICES.fronts.map(([k]) => triangles(build(large, o => { o.trades.fronts = k; o.trades.shops = 0.5 })))
    expect(new Set(count).size).toBe(CHOICES.fronts.length)
    // No kind costs much more than the striped awnings.
    for (const n of count) expect(n).toBeLessThan(count[0]! * 1.08)
  })
  it.each(['desert', 'islands'])('%s has neither board houses nor pitched trades', id => {
    const all = facts(id).filter(f => f.kind !== 'mill' && !f.temple && !f.castle)
    expect(all.filter(f => f.walls === 'planks' || f.walls === 'timber')).toEqual([])
    expect(all.filter(f => ['stable', 'warehouse', 'school', 'pottery', 'hospital'].includes(f.kind) && f.roof !== 'flat').length).toBe(0)
  })
  it('still builds stables and tanneries of boards where there is wood', () => {
    expect(facts('half-timbered').some(f => f.walls === 'planks')).toBe(true)
  })
  it('keeps districts of a town without wood free of boards and straw', () => {
    for (const id of ['southern', 'desert', 'islands', 'stone-capital']) for (const [w] of WARDS) { const l = wardLook(preset(id), w); expect([l.buildings.planks, l.thatch]).toEqual([0, 0]) }
  })
})

describe('stone of the houses', () => {
  it('has a colour of its own', () => {
    const o = preset('fjord')
    expect(stoneColours(o).stone).toEqual(rgb(o.buildings.stoneColour))
    expect(wallColours(o).stone).toEqual(rgb(o.walls.stoneColour))
  })
  it('is that of the walls in an old file', () => {
    const o = saved(defaultOptions()) as unknown as { buildings: Record<string, unknown>; walls: Record<string, unknown>; trades: Record<string, unknown> }
    delete o.buildings.stoneColour; delete o.trades.fronts; o.walls.stoneColour = '#123456'
    const read = cleanOptions(o)
    expect(read.buildings.stoneColour).toBe('#123456')
    expect(read.trades.fronts).toBe('striped')
  })
})

it('finds the style that a changed look came from', () => {
  for (const p of PRESETS) {
    const o = saved(p.options)
    o.buildings.roofColours = ['#123456']; o.buildings.maxFloors = 5; o.trades.fronts = 'striped'; o.walls.height = 7
    expect(nearest(o).id).toBe(p.id)
  }
})
