import { describe, expect, it } from 'vitest'
import { readBrief } from '../../src/plan/brief.ts'
import { faults } from '../../src/plan/check.ts'
import { buildPlan } from '../../src/plan/plan.ts'
import { TOWNS } from '../../src/plan/towns.ts'

/** Towns that came out wrong once, found among thousands: node tools/plans.ts <site> <count> <seed> works */
const city = (site: string, seed: number, population: number, epochs: number, walls: string) => ({ site, seed, population, epochs, walls })
const land = (sea: string, river: string, relief: string, seed: number, population: number, epochs: number, walls: string, more = {}) => ({ ...city('plain', seed, population, epochs, walls), sea, river, relief, springs: false, ...more })
describe('rare towns are sound', () => {
  it.each([
    ['a wall at a river keeps clear of a mill', city('gorge', 5004, 15000, 2, 'land')],
    ['and so does a wall on arches', city('ait', 5014, 3000, 3, 'land')],
    ['a quay leaves out a spit', land('bay', 'stream', 'ridge', 5063, 8000, 1, 'none')],
    ['a wall on its way to the water ends at another', { ...TOWNS.find(t => t.id === 'paris')!.brief, seed: 5017 }],
    ['a thin tongue of the shore has no two walls', city('ait', 20077, 5000, 3, 'full')],
    ['a street on a former wall ends at the castle', city('ridges', 20061, 1200, 2, 'full')],
    ['a road over the mouth of a river has a bridge', land('horn', 'wide', 'bowl', 5085, 1200, 2, 'full', { centres: 1 })],
    ['a town between two rivers and the sea has room', land('cape', 'fork', 'hill', 5047, 5000, 3, 'none')]
  ])('%s', (_, brief) => { expect(faults(buildPlan(readBrief({ ...brief, works: true })))).toEqual([]) })
})
