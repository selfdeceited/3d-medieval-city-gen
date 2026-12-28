import { describe, expect, it } from 'vitest'
import { barriersOf } from '../../src/build/barriers.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'
import { drawHall } from '../../src/build/buildings/halls.ts'
import { kindsOf, noEdits, type Edits } from '../../src/core/edits.ts'
import { bounds, lineDistance, pointInRing, type Pt } from '../../src/core/geom.ts'
import { MeshSink, type MeshPart } from '../../src/core/mesh.ts'
import { PRESETS, type StyleOptions, type Temple, type TemplePlan } from '../../src/core/options.ts'
import { cleanEdits } from '../../src/core/project.ts'
import { loadCity, triangles } from './helpers.ts'

const { city, ground } = loadCity('lowfair'), PLANS: TemplePlan[] = ['west', 'crossing', 'hall', 'twin']
const wooden = (temple: Temple, plan: TemplePlan | 'auto' = 'auto'): StyleOptions => { const o = structuredClone(PRESETS.find(p => p.id === 'wooden')!.options); o.landmarks.temple = temple; o.landmarks.cathedral = plan; return o }
const temples = city.houses.filter(h => h.role === 'church' || h.role === 'cathedral'), castle = city.houses.find(h => h.role === 'castle')
const draw = (o: StyleOptions, id: number, edits: Edits = noEdits()) => { const sink = new MeshSink(), fact = buildBuildings(city, ground, o, sink, { edits, only: k => k === id }).get(id)!; return { parts: sink.finish(), fact } }
const made = (parts: MeshPart[]) => new Set(parts.map(p => p.material))

/** Triangles that look away from their normal, and numbers that are not finite. */
function broken(parts: readonly MeshPart[]): number {
  let bad = 0
  for (const { positions: q, normals: n, indices } of parts) {
    if (!q.every(Number.isFinite)) bad++
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], e = [0, 1, 2].map(k => q[b + k]! - q[a + k]!), f = [0, 1, 2].map(k => q[c + k]! - q[a + k]!)
      const x = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!], l = Math.hypot(...x)
      if (l > 1e-3 && (x[0]! * n[a]! + x[1]! * n[a + 1]! + x[2]! * n[a + 2]!) / l / 127 < 0.4) bad++
    }
  }
  return bad
}
/** How far the walls and roofs come out of the plot. */
function out(parts: readonly MeshPart[], ring: readonly Pt[]): number {
  let far = 0
  for (const p of parts) if (p.layer === 'base') for (let i = 0; i < p.positions.length; i += 3) { const at: Pt = [p.positions[i]!, p.positions[i + 1]!]; if (!pointInRing(at, ring)) far = Math.max(far, lineDistance(at, ring, true)) }
  return far
}

describe('white-stone temples', () => {
  it('are sound in every form, on every plot of a real map and on straight ones', () => {
    for (const plan of PLANS) for (const h of temples) {
      const edits = noEdits(); edits.houses[h.id] = { temple: plan }
      const { parts, fact } = draw(wooden('whitestone'), h.id, edits), what = `${plan} ${h.role} ${h.id}`
      expect(broken(parts) / triangles(parts), what).toBeLessThan(2e-3)
      expect(triangles(parts), what).toBeLessThan(22000)
      expect(out(parts, h.ring), what).toBeLessThan(1.3)
      expect(fact, what).toMatchObject({ style: 'whitestone', temple: plan, walls: 'stone' })
      expect(fact.door, what).toBeDefined()
    }
  })
  it('stand on lots of the plan, from a small church to a great cathedral', () => {
    const { x, y } = (b => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }))(bounds([city.houses[0]!.ring]))
    for (const plan of PLANS) for (const [a, b] of [[14, 14], [24, 15], [30, 30], [44, 26], [60, 20]] as const) {
      const ring: Pt[] = [[x - a / 2, y - b / 2], [x + a / 2, y - b / 2], [x + a / 2, y + b / 2], [x - a / 2, y + b / 2]], sink = new MeshSink(), fact = drawHall({ ring, form: 'temple', seed: 7 } as Parameters<typeof drawHall>[0], city, ground, wooden('whitestone', plan), sink), parts = sink.finish(), what = `${plan} ${a}×${b}`
      expect(broken(parts) / triangles(parts), what).toBeLessThan(2e-3)
      expect(out(parts, ring), what).toBeLessThan(1.3)
      expect(fact, what).toMatchObject({ style: 'whitestone' })
    }
  })
  it('are of stone in a city of logs, and the castle stays of logs', () => {
    const id = temples[0]!.id, white = made(draw(wooden('whitestone'), id).parts), logs = made(draw(wooden('tented'), id).parts)
    expect([white.has('masonry'), white.has('logs')]).toEqual([true, false])
    expect([logs.has('masonry'), logs.has('logs')]).toEqual([false, true])
    if (castle) expect(made(draw(wooden('whitestone'), castle.id).parts).has('logs')).toBe(true)
  })
  it('can be the cathedral alone, or one chosen church', () => {
    const church = temples.find(h => h.role === 'church'), great = temples.find(h => h.role === 'cathedral')
    expect(church ?? great).toBeDefined()
    if (great) expect(draw(wooden('whitecathedral'), great.id).fact.style).toBe('whitestone')
    const one = (church ?? great)!, edits = noEdits()
    edits.houses[one.id] = { style: 'whitestone', kind: 'church' }
    const as = noEdits(); as.houses[one.id] = { kind: 'church' }
    expect(draw(wooden('whitecathedral'), one.id, as).fact.style).toBe('tented')
    expect(draw(wooden('tented'), one.id, edits).fact).toMatchObject({ style: 'whitestone', walls: 'stone' })
  })
  it('keep the chosen style in a saved project', () => {
    expect(cleanEdits({ houses: { 3: { style: 'whitestone' }, 4: { style: 'whitecathedral' }, 5: { style: 'x' } } }).houses).toEqual({ 3: { style: 'whitestone' } })
  })
  it('give the table walls and a door', () => {
    const h = temples[0]!, b = bounds([h.ring]), o = wooden('whitestone'), edits = noEdits(), frame: Pt[] = [[b.minX - 6, b.minY - 6], [b.maxX + 6, b.minY - 6], [b.maxX + 6, b.maxY + 6], [b.minX - 6, b.maxY + 6]], door = draw(o, h.id).fact.door!
    const found = barriersOf(city, { ground, options: o, edits, kinds: kindsOf(city, o, edits) }, frame)
    expect(found.doors.some(d => Math.hypot(d.at[0] - door.at[0], d.at[1] - door.at[1]) < 2)).toBe(true)
  })
})
