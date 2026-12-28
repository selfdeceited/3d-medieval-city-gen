import { describe, expect, it } from 'vitest'
import { lineDistance, type Pt } from '../../src/core/geom.ts'
import { ownAvenues, touch } from '../../src/plan/avenues.ts'
import { BriefError, readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { applyEdit, EditError, placesOf, settle } from '../../src/plan/edit.ts'
import { flaws, weave } from '../../src/plan/fabric.ts'
import { mapOf } from '../../src/plan/map.ts'
import { drawnTown } from '../../src/plan/outline.ts'
import { buildPlan, type Plan } from '../../src/plan/plan.ts'
import { areaOf, common, crossings, cut, grow, walkLine } from '../../src/plan/poly.ts'
import { makeSite } from '../../src/plan/site.ts'

const ring = (rx: number, ry: number, n = 20): Pt[] => Array.from({ length: n }, (_, i): Pt => [Math.round(rx * Math.cos((i * 2 * Math.PI) / n)), Math.round(ry * Math.sin((i * 2 * Math.PI) / n))])
const cross = [{ width: 12, line: [[-600, 20], [0, 30], [600, 10]] as Pt[] }, { width: 8, line: [[-160, 260], [-150, -240]] as Pt[] }, { width: 8, line: [[170, 230], [180, 25]] as Pt[] }]
const brief = (more: object = {}) => readBrief({ site: 'plain', relief: 'flat', epochs: 2, walls: 'land', castle: false, harbour: false, seed: 11, pins: [{ what: 'market', at: [0, 30] }], outline: [ring(480, 280)], avenues: cross, ...more })
const now = (p: Plan) => p.stages.at(-1)!

describe('main streets and a border from a map', () => {
  const p = buildPlan(brief())
  it('takes exactly the land inside the border', () => {
    expect(faults(p)).toEqual([])
    expect(flaws(p, weave(p))).toEqual([])
    const drawn = [ring(480, 280)]
    expect(areaOf(common(now(p), drawn)) / areaOf(drawn)).toBeGreaterThan(0.99)
    expect(areaOf(cut(now(p), drawn)) / areaOf(drawn)).toBeLessThan(0.01)
    expect(p.issues).toEqual([])
  })
  it('counts the people from the land', () => {
    // Forty-two hectares: about four thousand people.
    expect(p.facts.hectares).toBeGreaterThan(38)
    expect(p.brief.population).toBeGreaterThan(3000)
    expect(p.brief.population).toBeLessThan(4600)
    expect(brief({ population: 9000 }).population).toBe(9000)
  })
  it('lays the streets where they were drawn, with gates in the wall', () => {
    const streets = p.roads.filter(r => r.kind === 'avenue')
    expect(streets).toHaveLength(3)
    for (const w of cross) for (const q of walkLine(w.line, 20)) if (Math.abs(q[0]) < 440 && Math.abs(q[1]) < 220) expect(Math.min(...streets.map(r => lineDistance(q, r.line)))).toBeLessThan(4)
    expect(streets.map(r => r.width).sort()).toEqual([12, 8, 8])
    for (const w of p.walls) for (const h of crossings(cross[0]!.line, w.line)) expect(Math.min(...p.gates.map(o => Math.hypot(o.at[0] - h.at[0], o.at[1] - h.at[1])))).toBeLessThan(10)
    // No district lies across a main street.
    for (const d of p.districts) for (const q of walkLine([[-400, 27], [400, 18]], 30)) expect(d.shape.some(r => lineDistance(q, r, true) < 1) || !d.shape.length || areaOf(common(d.shape, [[[q[0] - 1, q[1] - 1], [q[0] + 1, q[1] - 1], [q[0] + 1, q[1] + 1], [q[0] - 1, q[1] + 1]]]))).toBeFalsy()
    expect(mapOf(p, 'x').roads.some(r => r.width === 12)).toBe(true)
  })
  it('keeps a street that was traced carelessly out of the canal beside it', () => {
    const canal = [[-600, -90], [0, -80], [600, -95]] as Pt[], q = buildPlan(brief({ canals: [{ line: canal, width: 16 }], avenues: [...cross, { width: 8, line: [[-300, -78], [-150, -88], [0, -72], [150, -84], [300, -80]] }] }))
    expect(faults(q)).toEqual([])
    const along = q.roads.filter(r => r.kind === 'avenue').at(-1)!.line
    // It changes sides once, straight across, as it was drawn on both.
    expect(walkLine(along, 3).filter(o => lineDistance(o, canal) < 8).length * 3).toBeLessThan(25)
    for (const b of q.bridges) expect(Math.hypot(b.line[0][0] - b.line[1][0], b.line[0][1] - b.line[1][1])).toBeLessThan(45)
  })
  it('joins ends that nearly meet', () => {
    const [a, b] = ownAvenues(makeSite(brief()), [{ width: 8, line: [[-200, 0], [200, 0]] }, { width: 8, line: [[50, 200], [52, 18]] }], null)
    expect(touch(a!.line, b!.line)).toBe(true)
  })
  it('builds up a narrow strip between the border and the water', () => {
    const site = makeSite(readBrief({ site: 'bay', facing: 's', population: 5000, seed: 4 })), box = (y: number): Pt[] => [[-150, -300], [150, -300], [150, y], [-150, y]]
    const land = common(site.firm, [box(100)]), drawn = grow(land, -25), town = drawnTown(site, drawn)
    // The strip along the shore only, not the land on the other three sides.
    expect(areaOf(town) - areaOf(drawn)).toBeGreaterThan(300 * 15)
    expect(areaOf(town)).toBeLessThan(areaOf(land) * 0.97)
  })
  it('says what lies outside the border', () => {
    expect(buildPlan(brief({ pins: [{ what: 'market', at: [0, 420] }] })).issues.some(i => i.reason.includes('outside the border'))).toBe(true)
    expect(() => brief({ outline: [[[0, 0], [1, 1]]] })).toThrow(BriefError)
    expect(() => brief({ avenues: [{ line: [[0, 0], [90, 0]], width: 90 }] })).toThrow(BriefError)
  })
})

describe('edits of main streets and of the border', () => {
  const p = buildPlan(readBrief({ site: 'ford', population: 3000, seed: 5 }))
  it('fixes the border the town has, moves a point of it and lets it go', () => {
    const fixed = applyEdit(p, { do: 'add', kind: 'outline' })
    expect(areaOf(common(now(fixed), now(p))) / areaOf(now(p))).toBeGreaterThan(0.95)
    const one = placesOf(fixed).find(o => o.key === 'outline:0')!, east = one.line!.reduce((a, q, i) => (q[0] > one.line![a]![0] ? i : a), 0), at = one.line![east]!
    const wider = applyEdit(fixed, { do: 'move', key: `outline:0:${east}`, at: [at[0] + 60, at[1]] })
    expect(areaOf(now(wider))).toBeGreaterThan(areaOf(now(fixed)) + 500)
    // Between the last point and the first.
    const n = one.line!.length, a = one.line![0]!, b = one.line![n - 1]!
    expect(placesOf(applyEdit(fixed, { do: 'move', key: `outline:0:${n - 0.5}`, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] })).find(o => o.key === 'outline:0')!.line).toHaveLength(n + 1)
    expect(() => applyEdit(fixed, { do: 'add', kind: 'outline' })).toThrow(EditError)
    expect(applyEdit(wider, { do: 'remove', key: 'outline:0' }).brief.outline).toBeUndefined()
    expect(JSON.stringify(now(buildPlan(settle(wider))))).toBe(JSON.stringify(now(wider)))
  })
  it('adds, widens, bends and removes a main street', () => {
    const [x, y] = p.anchors.market, one = applyEdit(p, { do: 'add', kind: 'avenue', line: [[x - 150, y + 40], [x, y + 45], [x + 120, y + 40]] })
    expect(one.roads.some(r => r.kind === 'avenue')).toBe(true)
    expect(applyEdit(one, { do: 'set', key: 'avenue:0', to: { width: 14 } }).roads.find(r => r.kind === 'avenue')!.width).toBe(14)
    expect(applyEdit(one, { do: 'move', key: 'avenue:0:1', at: [x, y + 60] }).brief.avenues![0]!.line[1]).toEqual([x, y + 60])
    expect(applyEdit(one, { do: 'remove', key: 'avenue:0' }).brief.avenues).toBeUndefined()
    expect(() => applyEdit(p, { do: 'add', kind: 'avenue', line: [[x, y + 40], [x + 5, y + 40]] })).toThrow(EditError)
  })
})
