import { describe, expect, it } from 'vitest'
import { armsFor, armsInWords, armsOf, CHARGES, cleanArms, clothOf, DIVISIONS, INKS, piecesOf, SHIELD, type Arms } from '../../src/core/arms.ts'
import { pointInRing } from '../../src/core/geom.ts'

const metal = (t: string) => t === 'gold' || t === 'silver', many = Array.from({ length: 400 }, (_, i) => armsFor(i, { sea: i % 2 === 0, river: i % 3 === 0, castle: i % 5 === 0, hills: i % 7 === 0 }))

describe('arms of a town', () => {
  it('follow from its number', () => {
    expect(armsFor(17, { sea: true })).toEqual(armsFor(17, { sea: true }))
    expect(new Set(many.map(a => JSON.stringify(a))).size).toBeGreaterThan(250)
    expect(new Set(many.map(a => a.charge)).size).toBe(CHARGES.length)
  })
  it('can be told apart from afar: the figure is never of one kind with its field', () => {
    for (const a of many) {
      expect(metal(a.ink), JSON.stringify(a)).toBe(!metal(a.field))
      expect(a.second).not.toBe(a.field)
      if (a.division === 'pale' || a.division === 'quarters' || a.division === 'bend') expect(metal(a.second)).toBe(metal(a.field))
    }
  })
  it('keep what was wished', () => {
    const a = armsFor(5, {}, { field: 'green', charge: 'ship' })
    expect([a.field, a.charge]).toEqual(['green', 'ship'])
    expect(metal(a.ink)).toBe(true)
    expect(armsInWords(a)).toMatch(/корабль.*зелёный/)
  })
  it('take only known words from outside', () => {
    expect(cleanArms({ field: 'red', charge: '<b>', ink: 7, more: 1 })).toEqual({ field: 'red' })
    expect(cleanArms(null)).toEqual({})
  })
  it('stay within the shield in every form', () => {
    const wide = SHIELD.map(([x, y]): [number, number] => [x * 1.02, y * 1.02])
    for (const [division] of DIVISIONS) for (const [charge] of CHARGES) {
      const a: Arms = { field: 'red', second: 'blue', division, charge, ink: 'gold' }, pieces = piecesOf(a, SHIELD)
      expect(pieces.some(p => p.colour === 'gold')).toBe(true)
      if (division !== 'plain') expect(pieces.some(p => p.colour === 'blue')).toBe(true)
      for (const { pts } of pieces) for (const p of pts) expect(pointInRing(p, wide), `${division} ${charge} ${p}`).toBe(true)
    }
  })
  it('colour the cloth with what they are made of', () => {
    for (const a of many.slice(0, 40)) for (const u of [0.1, 0.6, 0.95]) for (const v of [0.1, 0.5, 0.9]) expect([a.field, a.second, a.ink].map(t => INKS[t])).toContainEqual(clothOf(a, u, v))
  })
  it('are given to maps from elsewhere too, and always the same', () => {
    const c = { houses: Array(120).fill(0), districts: [1, 2] }
    expect(armsOf(c)).toEqual(armsOf({ ...c }))
  })
})
