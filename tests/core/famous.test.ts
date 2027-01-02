import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FAMOUS } from '../../src/app/cities.ts'
import { interpret } from '../../src/core/interpret.ts'
import { cleanEdits, readProject } from '../../src/core/project.ts'
import { barriersOf, walledIn } from '../../src/core/relay.ts'
import { towersOf } from '../../src/core/site.ts'

const open = (file: string) => { const p = readProject(readFileSync(`public/cities/${file}.json`, 'utf8'))!; return { p, city: interpret(JSON.parse(p.map) as never) } }

describe('famous cities', () => {
  it.each(FAMOUS.map(c => c.file))('%s opens with its look, its edits and a first view', file => {
    const { p, city } = open(file)
    expect(city.houses.length).toBeGreaterThan(150)
    expect(p.camera).toHaveLength(6)
    expect(cleanEdits(p.edits)).toEqual(p.edits)
    expect(readFileSync(`public/cities/${file}.jpg`).length).toBeLessThan(60_000)
  })
  it('Illian has canals and two palaces at the great square, and no walls', () => {
    const { p, city } = open('illian'), names = city.given!.halls!.map(h => h.name)
    expect(city.circuits).toHaveLength(0)
    expect(names).toEqual(expect.arrayContaining(['King’s Palace', 'Great Hall of the Council']))
    expect(p.edits.places.s0!.filter(t => t.kind === 'own:tammaz-column')).toHaveLength(12)
  })
  it('Baldur’s Gate has a gate in its oldest wall and shops on the long bridge', () => {
    const { p, city } = open('baldurs-gate'), all = walledIn({ barriers: barriersOf(city), streets: city.roads, rivers: city.rivers, water: city.water }, p.edits.streets, p.edits.site?.walls)!.circuits
    expect(all.at(-1)!.gates.length).toBeGreaterThan(0)
    const towers = towersOf({ circuits: all, towerRadius: city.towerRadius })
    for (const [i, a] of towers.entries()) for (const b of towers.slice(i + 1)) expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) - a.r - b.r).toBeGreaterThan(1)
    expect(Object.values(p.edits.bridges!)).toEqual(['shops', 'shops'])
    for (const i of Object.keys(p.edits.bridges!)) expect(city.bridges[Number(i)]!.name).toBe('Wyrm’s Crossing')
  })
})
