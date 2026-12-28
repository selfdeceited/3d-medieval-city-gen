import { describe, expect, it } from 'vitest'
import { buildCity } from '../../src/build/index.ts'
import { noEdits } from '../../src/core/edits.ts'
import { dist, lineDistance, scale, sub, unit, type Pt } from '../../src/core/geom.ts'
import { prepareGround } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { defaultOptions } from '../../src/core/options.ts'
import { writeMap } from '../../src/core/ownMap.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { readProject, writeProject } from '../../src/core/project.ts'
import { Solid, Walker, type World } from '../../src/core/walk.ts'
import { readBrief } from '../../src/plan/brief.ts'
import { mapOf } from '../../src/plan/map.ts'
import { buildPlan } from '../../src/plan/plan.ts'

const make = (b: object) => { const plan = buildPlan(readBrief({ population: 3500, ...b })), map = mapOf(plan, 'Проба'), text = writeMap(map); return { plan, map, text, city: interpret(parseCityText(text, 'Проба')) } }
const ford = make({ site: 'ford', seed: 3 })

describe('our own map', () => {
  it('comes back from a file as it was', () => {
    const { text, map } = ford, back = parseCityText(text, 'Проба')
    expect(JSON.parse(writeMap(back as typeof map))).toEqual(JSON.parse(text))
    expect(back.buildings).toHaveLength(map.buildings.length)
  })
  it('names what is wrong in a broken file', () => {
    const broken = (f: (m: any) => void) => () => { const m = JSON.parse(ford.text); f(m); parseCityText(JSON.stringify(m), 'Проба') }
    expect(broken(m => { m.version = 99 })).toThrow(/newer version/)
    expect(broken(m => { delete m.given })).toThrow(/given/)
    expect(broken(m => { m.given.roles.pop() })).toThrow(/roles/)
    expect(broken(m => { m.given.fronts[1] = 500 })).toThrow(/fronts/)
    expect(broken(m => { m.buildings[0] = [[0, 0], [1, null], [1, 1]] })).toThrow(/buildings/)
    expect(broken(m => { m.given.land.heights.pop() })).toThrow(/heights/)
  })
  it('lives in a project, and an edited house stays the same', () => {
    const edits = noEdits(), project = readProject(writeProject({ name: 'Проба', map: ford.text, options: defaultOptions(), edits, hour: 12 } as Parameters<typeof writeProject>[0]))!
    expect(interpret(parseCityText(project.map, 'Проба')).houses.map(h => [h.id, h.ring])).toEqual(ford.city.houses.map(h => [h.id, h.ring]))
  })
})

describe('a plan in 3D', () => {
  it('takes roles, walls and gates from the plan', () => {
    const { map, city, plan } = ford
    expect(city.houses).toHaveLength(map.buildings.length)
    for (const role of ['castle', 'cathedral', 'church'] as const) expect(city.houses.filter(h => h.role === role).length, role).toBe(map.given.roles.filter(r => r === role).length)
    expect(city.circuits.filter(c => c.role === 'citadel')).toHaveLength(plan.castle ? 1 : 0)
    expect(city.circuits.flatMap(c => c.gates).length).toBeGreaterThan(2)
  })
  it('knows the street wall of every house', () => {
    const { map, city } = ford
    let known = 0
    city.houses.forEach(h => { const f = map.given.fronts[h.id]!; if (f < 0) return; known++; expect(h.edges.findIndex(e => e.street)).toBe(f) })
    expect(known).toBeGreaterThan(400)
  })
  it('puts a hill where the plan has it, and the relief changes its strength', () => {
    const { plan, city } = make({ site: 'hill', seed: 4 }), ground = prepareGround(city), at = (relief: number) => { const o = defaultOptions(); o.environment.relief = relief; const g = buildCity(city, ground, o, noEdits()).built.ground; return (p: Pt) => g.height(...p) }
    const spots: Pt[] = plan.districts.slice(0, 12).map(d => { const r = d.shape[0]!; return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length] }), wanted = spots.map(p => plan.site.grid.read(plan.site.height, p)), top = wanted.indexOf(Math.max(...wanted)), low = wanted.indexOf(Math.min(...wanted))
    const usual = at(defaultOptions().environment.relief), flat = at(0.1), rise = (h: (p: Pt) => number) => h(spots[top]!) - h(spots[low]!)
    expect(rise(usual) / (wanted[top]! - wanted[low]!)).toBeGreaterThan(0.75)
    expect(rise(usual) / (wanted[top]! - wanted[low]!)).toBeLessThan(1.25)
    expect(rise(flat)).toBeLessThan(0.5 * rise(usual))
  })
  it('leaves every lane open to a walker', () => {
    const { map, city } = make({ site: 'cape', seed: 3, population: 2500 }), r = buildCity(city, prepareGround(city), defaultOptions(), noEdits()), { ground } = r.built, level = (x: number, y: number) => ground.height(x, y)
    const solids = [...r.houses, ...r.parts].filter(p => p.layer === 'base').map(p => new Solid(p, level)), world: World = { level, shore: -0.9, inside: (x, y) => ground.contains(x, y), solids: (x, y) => solids.filter(s => s.near(x, y, 1)), trunks: () => [] }
    const walls = map.given.circuits.flatMap(c => c.spans), k = new Walker(world), stuck: string[] = []
    for (const l of map.given.lanes) {
      let on = false
      for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1]!, b = l.pts[i]!, n = Math.ceil(dist(a, b) / 2); for (let j = 1; j <= n; j++) {
        const to: Pt = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]
        if (!on) { if (k.fits(to)) { k.place(to); on = true } continue }
        for (let s = 0; s < 60 && dist(k.at, to) > 0.8; s++) k.move(...scale(unit(sub(to, k.at)), 0.15))
        // A lane may end at the town wall.
        if (dist(k.at, to) > 2.2) { on = false; if (!walls.some(s => lineDistance(to, s) < 7)) stuck.push(to.map(Math.round).join()) }
      } }
    }
    expect(stuck).toEqual([])
  })
})
