import { describe, expect, it } from 'vitest'
import { reachOf, roomBefore, stoopOf } from '../../src/build/buildings/stoop.ts'
import type { City } from '../../src/core/city.ts'

const wall = { len: 9 }, door = { x: 4, width: 1.1 }

describe('the way up to a door', () => {
  it('goes straight out where the street has room', () => {
    expect(stoopOf(wall, door, 1, () => 0, Infinity)).toEqual({ way: 'out', steps: 5 })
    expect(stoopOf(wall, door, 0.32, () => 0, 0.2)).toEqual({ way: 'out', steps: 2 })
  })
  it('turns along the wall in a narrow lane and takes only what it may', () => {
    const s = stoopOf(wall, door, 1.4, () => 0, 1)
    expect(s.way).toBe('along')
    if (s.way !== 'along') return
    expect(s.deep).toBeLessThanOrEqual(1)
    expect(s.steps.at(-1)!.top).toBeLessThanOrEqual(0.23)
    expect(s.steps.every(o => o.x0 >= 0 && o.x1 <= wall.len)).toBe(true)
  })
  it('climbs from the side where the street is higher, away from a shop window', () => {
    const uphill = (x: number) => (9 - x) * 0.1, s = stoopOf(wall, door, 2, uphill, 1)
    expect(s.way === 'along' && s.side).toBe(-1)
    const shop = stoopOf(wall, { ...door, slot: [0.4, 3] }, 1.6, () => 0, 1)
    expect(shop.way === 'along' && shop.side).toBe(1)
  })
  it('puts the door at the street when no steps fit', () => {
    const s = stoopOf({ len: 3 }, { x: 1.5, width: 1.1 }, 2.6, () => 0, 1)
    expect(s.way === 'low' && s.floor).toBeCloseTo(0.12)
  })
})

describe('room for steps', () => {
  const city = { roads: [], given: { lanes: [{ pts: [[-50, 0], [50, 0]], width: 3 }] } } as unknown as City, room = roomBefore(city)
  it('leaves a passage in a lane', () => {
    const r = room([0, 1.5], 12)
    expect(r).toBeGreaterThanOrEqual(reachOf(2))
    expect(3 - r).toBeGreaterThanOrEqual(1.9)
    expect(room([0, 1.5], 2)).toBeCloseTo(reachOf(2))
  })
  it('knows no limit in the open', () => { expect(room([0, 40], 12)).toBe(Infinity) })
})
