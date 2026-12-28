import { expect, it } from 'vitest'
import { across, defaultBoard, districtTitle, fitted, quarterNames, roomFor, shotSize, tooLarge, under } from '../../src/core/table.ts'

it('a board of 40 by 30 cells of 70 pixels is a picture of 2800 by 2100', () => {
  expect(shotSize(defaultBoard())).toEqual([2800, 2100])
  expect(tooLarge(defaultBoard())).toBe(false)
  expect(tooLarge({ ...defaultBoard(), cols: 300, rows: 10, pixels: 100 })).toBe(true)
  expect(tooLarge({ ...defaultBoard(), cols: 110, rows: 110, pixels: 100 })).toBe(true)
})
it('north is at the top, and a turned board finds its way back', () => {
  const b = { at: [10, 20] as const, turn: 0 }
  expect(across(b, [13, 25])).toEqual([3, -5])
  const q = { at: [10, 20] as const, turn: 37 }, back = under(q, across(q, [-40, 77]))
  expect(back[0]).toBeCloseTo(-40); expect(back[1]).toBeCloseTo(77)
})
it('takes only what can be used', () => {
  expect(fitted('cell', 1.524, 1)).toBe(1.52)
  expect(fitted('cols', 9999, 40)).toBe(300)
  expect(fitted('pixels', NaN, 70)).toBe(70)
})
it('names lose the numbers of the plan', () => {
  expect(['Новый город 2-11', 'Предместье s-4', 'Гавань 3', 'Old Town'].map(districtTitle)).toEqual(['Новый город', 'Предместье', 'Гавань', 'Old Town'])
  expect(quarterNames([{ name: 'Новый город 1', ward: 'craft' }, { name: 'Новый город 2', ward: 'plain' }, { name: 'Гавань 3', ward: 'port' }])).toEqual([{ text: 'Ремесленный квартал' }, { text: 'Новый город' }, { text: 'Гавань', small: 'портовый' }])
})
it('a lesser label gives way', () => {
  const l = [{ x: 0, y: 0, weight: 1 }, { x: 5, y: 0, weight: 2 }, { x: 50, y: 0, weight: 0 }]
  expect(roomFor(l, () => [20, 10])).toEqual([l[1], l[2]])
})
