import { describe, expect, it } from 'vitest'
import { edited, kindsOf, noEdits, type Edits } from '../../src/core/edits.ts'
import { defaultOptions, LIMITS, PRESETS, type StyleOptions } from '../../src/core/options.ts'
import { MOST_SHOTS, cleanEdits, cleanOptions, readProject, writeProject } from '../../src/core/project.ts'
import { KINDS, type Kind, type KindGroup } from '../../src/core/trades.ts'
import { cellOf } from '../../src/core/mesh.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { buildCity, patchCity } from '../../src/build/index.ts'
import { city, NAMES } from '../cities.ts'

const lowfair = city('lowfair'), kinds = (edit = (_: StyleOptions) => {}, edits: Edits = noEdits(), of = lowfair): Kind[] => { const o = defaultOptions(); edit(o); return kindsOf(of, o, edits) }
const group = (k: Kind): KindGroup => KINDS[k].group

describe('trades', () => {
  it('fills a town with variety', () => {
    const k = kinds(), found = new Set(k.filter(x => !['home', 'landmark'].includes(group(x))))
    for (const must of ['hospital', 'school', 'townhall', 'tavern'] as const) expect(found).toContain(must)
    expect(found.size).toBeGreaterThanOrEqual(12)
    expect(k.filter(x => x === 'house').length / k.length).toBeGreaterThan(0.5)
    expect(kinds()).toEqual(k)
  })
  it('keeps landmarks and plot numbers on every map', () => {
    for (const n of NAMES) { const c = city(n), k = kinds(undefined, undefined, c); expect(k.length).toBe(c.houses.length); c.houses.forEach((h, i) => { expect(h.id).toBe(i); if (h.role !== 'house') expect(k[i]).toBe(h.role) }) }
  })
  it('puts shops towards the centre and watch houses at the gates', () => {
    const k = kinds(), byCentre = lowfair.houses.slice().sort((a, b) => b.centrality - a.centrality), half = byCentre.length >> 1, shops = (l: typeof byCentre) => l.filter(h => group(k[h.id]!) === 'shop').length
    expect(shops(byCentre.slice(0, half))).toBeGreaterThan(shops(byCentre.slice(half)) * 1.5)
    const gates = lowfair.circuits.filter(c => c.role === 'city').flatMap(c => c.gates)
    for (const h of lowfair.houses) if (k[h.id] === 'watch') expect(Math.min(...gates.map(g => Math.hypot(g.pos[0] - h.centre[0], g.pos[1] - h.centre[1])))).toBeLessThan(90)
  })
  it('changes shares without moving the other buildings', () => {
    const all = kinds()
    for (const [key, g] of [['shops', 'shop'], ['workshops', 'workshop']] as const) {
      const none = kinds(o => { o.trades[key] = 0 }), more = kinds(o => { o.trades[key] = 0.4 })
      expect(none.some(k => group(k) === g)).toBe(false)
      if (key === 'shops') all.forEach((k, i) => { if (group(k) !== 'shop') expect(none[i]).toBe(k); else { expect(none[i]).toBe('house'); expect(more[i]).toBe(k) } })
      expect(more.filter(k => group(k) === g).length).toBeGreaterThan(all.filter(k => group(k) === g).length)
    }
    expect(kinds(o => { o.trades.civic = 0 }).some(k => group(k) === 'civic')).toBe(false)
  })
})

describe('edits', () => {
  const grid = prepareGround(lowfair), base = defaultOptions(), full = buildCity(lowfair, grid, base, noEdits())
  const id = lowfair.houses.find(h => h.role === 'house' && h.district >= 0)!.id, district = lowfair.houses[id]!.district

  it('change one building and leave the rest', () => {
    const p = patchCity(lowfair, full.built, base, { ...noEdits(), houses: { [id]: { kind: 'church' } } })!
    expect(p.cells).toEqual([cellOf(lowfair.houses[id]!.centre)])
    for (const [k, f] of p.facts) expect(f).toEqual(k === id ? expect.objectContaining({ kind: 'church' }) : full.facts.get(k))
  })
  it('a patched city equals a city built at once', () => {
    const edits: Edits = { places: {}, houses: { [id]: { kind: 'smithy', floors: 2 } }, districts: { [district]: { shops: 0.5, roof: 'hip', wallColours: ['#336699'] } } }
    const p = patchCity(lowfair, full.built, base, edits)!, whole = buildCity(lowfair, grid, base, edits), order = (a: { material: string; layer: string; cell: string }) => a.material + a.layer + a.cell
    const sorted = (l: typeof p.houses) => l.slice().sort((a, b) => order(a).localeCompare(order(b)))
    expect(sorted([...full.houses.filter(h => !p.cells.includes(h.cell)), ...p.houses])).toEqual(sorted(whole.houses))
    expect(patchCity(lowfair, p.built, base, noEdits())!.facts.get(id)).toEqual(full.facts.get(id))
    expect(patchCity(lowfair, full.built, { ...base, seed: 5 }, edits)).toBeNull()
  })
  it('go from building to district to city', () => {
    const edits: Edits = { places: {}, houses: { [id]: { floors: 6 } }, districts: { [district]: { minFloors: 5, maxFloors: 5, workshops: 0, shops: 0 } } }, { facts } = buildCity(lowfair, grid, base, edits)
    expect(facts.get(id)!.floors).toBe(6)
    for (const h of lowfair.houses) {
      const f = facts.get(h.id)!
      if (h.district !== district) expect(f).toEqual(full.facts.get(h.id))
      else if (h.id !== id && f.kind === 'house') expect(f.floors).toBe(5)
    }
    const cleared = edited(edits.houses, String(id), 'floors', undefined)
    expect(cleared).toEqual({})
    const back = buildCity(lowfair, grid, base, { ...edits, houses: cleared }).facts.get(id)!
    if (back.kind === 'house') expect(back.floors).toBe(5)
  })
})

describe('project file', () => {
  const map = JSON.stringify({ type: 'FeatureCollection', features: [] }), edits: Edits = { places: { h3: [{ kind: 'barrel', x: 1.5, y: -2, turn: 0.5, v: 7 }], p0: [] }, houses: { 3: { kind: 'school', roof: 'hip', wallColour: '#aabbcc' } }, districts: { '-1': { shops: 0.3, roofColours: ['#010203'] } } }
  it('returns what was saved', () => {
    for (const { options } of PRESETS) expect(readProject(writeProject({ name: 'Брод', map, options, edits, seed: 7, hour: 20.5, camera: [1, 2, 3, 4, 5, 6] }))).toEqual({ name: 'Брод', map, options, edits, seed: 7, hour: 20.5, camera: [1, 2, 3, 4, 5, 6] })
  })
  it('keeps points of the photo mode and drops broken ones', () => {
    const p = { name: 'Брод', map, options: defaultOptions(), edits }, good = { view: [1, 2.5, 3, 4, 5, 6], foot: true }
    expect(readProject(writeProject({ ...p, shots: [good] }))!.shots).toEqual([good])
    const read = (shots: unknown) => readProject(writeProject({ ...p, shots: shots as never }))!.shots
    expect(read([null, 7, { view: [1, 2] }, { view: [1, 2, 3, 4, 5, 'x'] }, { view: good.view, foot: 'yes' }])).toEqual([{ view: good.view, foot: false }])
    expect(read(Array(40).fill(good))).toHaveLength(MOST_SHOTS)
    for (const none of [undefined, [], {}, 'x']) expect(read(none)).toBeUndefined()
  })
  it('leaves other files alone and explains broken ones', () => {
    expect(readProject(map)).toBeNull()
    expect(readProject('oops')).toBeNull()
    expect(() => readProject('{"format":"city-upscale-3d","version":1}')).toThrow(/no city map/)
    expect(() => readProject('{"format":"city-upscale-3d","version":9,"map":{}}')).toThrow(/newer version/)
  })
  it('replaces bad values', () => {
    const o = cleanOptions({ seed: 'x', buildings: { maxFloors: 1e9, roofCover: 'gold', wallColours: ['red'], windows: 1 }, trades: null })
    // A file without a side for the roofs or without bridges is an old one.
    expect(o).toEqual({ ...defaultOptions(), buildings: { ...defaultOptions().buildings, ridges: 'free', maxFloors: 8 }, bridges: { main: 'stone', foot: 'wood' } })
    expect(cleanEdits({ houses: { 1: { kind: 'toString', floors: 99, junk: 1 }, x: { floors: 2 } }, districts: { '-1': { stone: -4 }, 2: 'no' } })).toEqual({ houses: { 1: { floors: 8 } }, districts: { '-1': { stone: 0 } }, places: {} })
    const barrel = { kind: 'barrel', x: 1, y: 2, turn: 0, v: 5 }
    expect(cleanEdits({ places: { h1: [barrel, { ...barrel, kind: 'toString' }, { kind: 'crate', x: 'a', y: 0 }, null], p0: [], __proto__x: [barrel], q9: [barrel], s1: 7 } }).places).toEqual({ h1: [barrel], p0: [] })
  })
  it('has a range for every number', () => {
    const walk = (v: unknown, path: string): void => { if (typeof v === 'number') expect(LIMITS[path], path).toBeDefined(); else if (typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v!)) walk(x, path ? `${path}.${k}` : k) }
    walk(defaultOptions(), '')
  })
})
