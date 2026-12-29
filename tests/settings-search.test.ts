import { expect, test } from 'vitest'
import { fitter } from '../src/app/city/sections.ts'

test('a name goes before what a setting holds', () => {
  const fit = fitter('roof')
  expect(fit('Roof covering')).toBe(4)
  expect(fit('Pitch', 'Houses Roofs')).toBe(2)
  expect(fit('Wind')).toBe(0)
})
test('endings may differ, other words may not', () => {
  expect(fitter('башня')('Высота башен')).toBe(3)
  expect(fitter('крыша')('Крыши и улица')).toBe(3)
  expect(fitter('walls')('Windmill')).toBe(0)
  expect(fitter('снег')('Следы')).toBe(0)
})
test('words stand in any order, without regard to accents', () => {
  expect(fitter('height tower')('Tower height')).toBe(4)
  expect(fitter('dacher')('Dächer')).toBe(4)
  expect(fitter('  ')('Anything')).toBe(0)
})
