import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { drawModel } from '../../src/build/models/draw.ts'
import { cleanModels, doubts, measure, ModelError, readModel, SHAPE_NAMES, type Model } from '../../src/core/models.ts'
import { portrait } from '../../src/server/preview.ts'

const folder = new URL('../fixtures/models/', import.meta.url)
const examples = readdirSync(folder).map(f => readModel(JSON.parse(readFileSync(new URL(f, folder), 'utf8'))))
const model = (parts: unknown[], more: object = {}): Model => readModel({ id: 'x-1', title: 'Проба', sort: 'thing', parts, ...more })
/** Outline and volume of everything drawn; a closed body wound the right way has a positive volume. */
function body(m: Model): { low: number[]; top: number[]; volume: number } {
  const low = [Infinity, Infinity, Infinity], top = [-Infinity, -Infinity, -Infinity]
  let volume = 0
  for (const { arrays: a } of drawModel(m).meshes) {
    const p = (i: number) => [0, 1, 2].map(j => a.positions[a.indices[i]! * 3 + j]!) as [number, number, number]
    a.positions.forEach((v, i) => { expect(Number.isFinite(v)).toBe(true); low[i % 3] = Math.min(low[i % 3]!, v); top[i % 3] = Math.max(top[i % 3]!, v) })
    for (let i = 0; i < a.indices.length; i += 3) { const [x, y, z] = [p(i), p(i + 1), p(i + 2)]; volume += (x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0])) / 6 }
  }
  return { low, top, volume }
}

describe('reading models', () => {
  it('names the part and the reason', () => {
    const wrong = (parts: unknown[], more?: object) => { try { model(parts, more) } catch (e) { expect(e).toBeInstanceOf(ModelError); return (e as Error).message } return 'fine' }
    expect(wrong([{ shape: 'box' }])).toContain('Part 1 (box): the field size is missing')
    expect(wrong([{ shape: 'box', size: [1, 1, 1] }, { shape: 'tube', name: 'труба', radius: 1, high: 2, size: [1, 1, 1] }])).toContain('Part 2 “труба” (tube): there is no field “size”')
    expect(wrong([{ shape: 'cat' }])).toContain('There are: box')
    expect(wrong([{ shape: 'box', size: [1, 1, 1], colour: 'red' }])).toContain('#a0b1c2')
    expect(wrong([{ shape: 'box', size: [1, 1, 1], skin: 'gold' }])).toContain('gold')
    expect(wrong([{ shape: 'battlements' }])).toContain('size or radius')
    expect(wrong([{ shape: 'box', size: [40, 1, 1] }])).toContain('too large')
    expect(wrong([{ shape: 'crate', row: { count: 200, step: [0, 0, 0] }, ring: { count: 200 } }])).toContain('With the repeats')
    expect(wrong([])).toContain('has no parts')
    expect(wrong([{ shape: 'crate' }], { id: '../x' })).toContain('Id of a model')
  })
  it('leaves out of a file what does not fit', () => {
    const good = examples[0]!
    expect(cleanModels({ [good.id]: good, other: good, bad: { id: 'bad', title: 'x', sort: 'thing', parts: [{ shape: 'box' }] }, constructor: 1 })).toEqual({ [good.id]: good })
    expect(cleanModels('x')).toEqual({})
  })
  it('tells what hangs in the air', () => {
    expect(doubts(model([{ shape: 'box', size: [1, 1, 1] }, { shape: 'ball', name: 'шар', at: [0, 0, 1.5], radius: 0.3 }]))[0]).toContain('2 “шар”')
    expect(doubts(model([{ shape: 'box', at: [0, 0, 1], size: [1, 1, 1] }]))[0]).toContain('hangs')
    for (const m of examples) expect(doubts(m), m.id).toEqual([])
  })
})

describe('drawing models', () => {
  const parts: Record<string, object> = {
    box: { size: [1, 2, 3], taper: 0.5 }, tube: { radius: 1, top: 0, high: 2 }, ball: { radius: 1 }, dome: { radius: 1, form: 'onion' }, roof: { size: [4, 6, 2] }, beam: { to: [1, 1, 1], thick: 0.2, round: true }, slab: { outline: [[0, 0], [0, 2], [1, 1], [2, 0]], high: 1 }, wheel: { radius: 0.5 },
    cloth: { points: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], hangs: true }, door: { size: [1, 2], form: 'arch' }, window: { size: [1, 1], form: 'round' }, battlements: { size: [6, 4] }, steps: { size: [2, 2, 1] }, barrel: {}, crate: {}, sack: {}, basket: {},
  }
  it('knows every shape, the right way round and as large as it was measured', () => {
    expect(Object.keys(parts).sort()).toEqual([...SHAPE_NAMES].sort())
    for (const [shape, p] of Object.entries(parts)) for (const more of [{}, { turn: 30, tilt: 20, at: [1, 2, 3] }, { mirror: 'x', at: [2, 0, 0] }, { ring: { count: 3, axis: 'x', centre: [0, 0, 1] } }]) {
      const m = model([{ shape, ...p, ...more, ...(shape === 'beam' && more.at ? { to: more.at.map((v: number) => v + 1) } : {}) }]), { size, low: z, high, middle } = measure(m), b = body(m), about = `${shape} ${JSON.stringify(more)}`
      expect(drawModel(m).triangles, about).toBeGreaterThan(1)
      if (!['cloth', 'door', 'window', 'wheel', 'basket', 'sack', 'barrel'].includes(shape)) expect(b.volume, about).toBeGreaterThan(0.001)
      void middle
      expect(b.top[2]!, about).toBeLessThan(high + 0.3)
      expect(b.low[2]!, about).toBeGreaterThan(z - 0.5)
      expect(b.top[0]! - b.low[0]!, about).toBeLessThan(size[0] + 0.4)
      expect(b.top[1]! - b.low[1]!, about).toBeLessThan(size[1] + 0.4)
    }
  })
  it('stands around the middle of its foot, and a building goes into the ground', () => {
    const one = body(model([{ shape: 'box', at: [5, 3, 0], size: [2, 4, 1] }]))
    expect([one.low[0], one.top[0], one.low[1], one.top[1], one.low[2]]).toEqual([-1, 1, -2, 2, 0])
    expect(body(model([{ shape: 'box', size: [2, 4, 3] }], { sort: 'building' })).low[2]).toBeLessThan(-2)
  })
  it('makes a picture without a browser', () => { const png = portrait(examples); expect(png.subarray(1, 4).toString()).toBe('PNG'); expect(png.length).toBeGreaterThan(20_000) })
})
