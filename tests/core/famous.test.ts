import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FAMOUS } from '../../src/app/cities.ts'
import { interpret } from '../../src/core/interpret.ts'
import { alike } from '../../src/core/alike.ts'
import { cleanEdits, readProject, writeProject } from '../../src/core/project.ts'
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
  it('no churches stand in Edoras and Illian, and nothing had to be razed for that', () => {
    for (const file of ['edoras', 'illian']) { const { p, city } = open(file); expect(city.houses.filter(h => h.role === 'church' || h.role === 'cathedral')).toEqual([]); expect(p.edits.streets).toBeUndefined() }
    expect(open('baldurs-gate').city.houses.some(h => h.role === 'cathedral')).toBe(true)
  })
  it('a saved one remembers what it began as', () => {
    const { p } = open('edoras'), again = readProject(writeProject({ ...p, city: 'edoras' }))!
    expect(again.city).toBe('edoras')
    expect(again.map).toBe(p.map)
    expect(alike(again.edits, p.edits) && alike(again.options, p.options)).toBe(true)
    expect(alike(again.edits, { ...p.edits, bridges: { 0: 'shops' } })).toBe(false)
    expect(readProject(writeProject({ ...p, city: '../x' }))).not.toHaveProperty('city')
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
