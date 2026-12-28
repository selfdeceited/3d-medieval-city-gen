import { afterEach, expect, it } from 'vitest'
import { useWords } from '../../src/core/lang.ts'
import { townName } from '../../src/core/townNames.ts'
import { SITES } from '../../src/plan/brief.ts'
import ru from '../../src/words/ru.json' with { type: 'json' }

afterEach(() => useWords('en'))

it('every place gives a town a name, always the same', () => {
  for (const [site] of SITES) for (let seed = 1; seed < 40; seed++) { expect(townName(site, seed)).toMatch(/^[A-Z][a-z’]+ [A-Z][a-z]+$/); expect(townName(site, seed)).toBe(townName(site, seed)) }
  expect(new Set(Array.from({ length: 60 }, (_, i) => townName('ford', i))).size).toBeGreaterThan(25)
})
it('in a language with genders the parts of a name agree', () => {
  useWords('ru', ru)
  for (const [site] of SITES) for (let seed = 1; seed < 40; seed++) {
    const name = townName(site, seed), [kind, word] = name.split(' ') as [string, string]
    expect(kind, name).toMatch(['Устье', 'Поле'].includes(word) ? /[оеь]е$/ : /[ая]$/.test(word) || word === 'Гавань' ? /[аьяя]я$/ : /[ыио]й$/)
  }
})
