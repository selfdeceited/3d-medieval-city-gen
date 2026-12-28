import { expect, it } from 'vitest'
import { townName } from '../../src/core/townNames.ts'
import { SITES } from '../../src/plan/brief.ts'

it('every place gives a town a name that fits it, always the same', () => {
  for (const [site] of SITES) for (let seed = 1; seed < 40; seed++) {
    const name = townName(site, seed), [kind, word] = name.split(' ') as [string, string]
    expect(townName(site, seed)).toBe(name)
    const end = /(ье|ле)$/.test(word) && ['Устье', 'Поле'].includes(word) ? /[оеь]е$/ : /[ая]$/.test(word) || ['Гавань'].includes(word) ? /[аьяя]я$/ : /[ыио]й$/
    expect(kind, name).toMatch(end)
  }
  expect(new Set(Array.from({ length: 60 }, (_, i) => townName('ford', i))).size).toBeGreaterThan(25)
})
