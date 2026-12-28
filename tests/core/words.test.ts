import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { LANGS, count, fromServer, low, many, tr, useWords, type Lang, type Words } from '../../src/core/lang.ts'
import { wanted } from '../../src/app/words.ts'

const files = (at: string): string[] => readdirSync(at, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? files(join(at, f.name)) : /\.tsx?$/.test(f.name) ? [join(at, f.name)] : []))
const code = files('src').filter(f => !f.endsWith('lang.ts')).map(f => readFileSync(f, 'utf8')).join('\n')
/** Every text of the code that is meant for a translation, read as the code reads it. */
const asked = [...code.matchAll(/\b(tr|many\([^'"`]*?,|many)\(?\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g)].map(m => ({ key: JSON.parse(m[2]![0] === '"' ? m[2]! : `"${m[2]!.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"')}"`) as string, counted: m[1] !== 'tr' }))
const book = (lang: string): Words => JSON.parse(readFileSync(`src/words/${lang}.json`, 'utf8')) as Words
const others = Object.keys(LANGS).filter(l => l !== 'en')
const holes = (s: string) => [...new Set(s.match(/\{\d\}/g))].sort().join()
const FORMS: Record<string, number> = { ru: 3, pl: 3, 'zh-CN': 1, ja: 1 }
const ru = book('ru')

afterEach(() => useWords('en'))

describe.each(others)('the dictionary %s', lang => {
  const words = book(lang)
  it('has every text of the code', () => { expect(asked.length).toBeGreaterThan(1000); expect([...new Set(asked.map(a => a.key))].filter(k => !Object.hasOwn(words, k))).toEqual([]) })
  it('has the same texts as the other dictionaries', () => expect(Object.keys(words).sort()).toEqual(Object.keys(ru).sort()))
  it('keeps the places of numbers and names, and leaves nothing empty', () => {
    const counted = new Set(asked.filter(a => a.counted).map(a => a.key))
    expect(Object.entries(words).filter(([k, v]) => !v.trim() || (counted.has(k) ? v.split('|').some(f => holes(f) !== holes(k)) : holes(k) !== holes(v)))).toEqual([])
  })
  it('has all forms of a counted word', () => {
    expect(asked.filter(a => a.counted && words[a.key]!.split('|').length !== (FORMS[lang] ?? 2)).map(a => [a.key, words[a.key]])).toEqual([])
  })
  it('has names of streets and towns in all genders of their nouns', () => {
    const bad = Object.entries(words).filter(([k, v]) => {
      const n = v.split('|').length
      return k.endsWith('##town') ? !/^[^|]+(\|[mfn])?$/.test(v) : k.endsWith('##street') || k.endsWith('##town name') ? n > 3 : !k.includes('|') && v.includes('|')
    })
    expect(bad).toEqual([])
  })
  if (lang !== 'ru') it('has no Russian left', () => expect(Object.entries(words).filter(([, v]) => /[а-яё]/i.test(v))).toEqual([]))
})

describe('words', () => {
  it('shows the English of the code without the note for translators', () => {
    expect(tr('Bear##street')).toBe('Bear')
    expect(tr('New Yards {0}', 3)).toBe('New Yards 3')
    expect(many(1, '{0} edit|{0} edits')).toBe('1 edit')
    expect(many(1200, '{0} edit|{0} edits')).toBe('1,200 edits')
  })
  it('counts in Russian with three forms', () => {
    useWords('ru', ru)
    expect([1, 3, 5, 21].map(n => many(n, '{0} edit|{0} edits'))).toEqual(['1 правка', '3 правки', '5 правок', '21 правка'])
    expect(count(1.55, 1)).toBe('1,6')
  })
  it('keeps the capitals of German nouns', () => { useWords('de'); expect(low('Rathaus')).toBe('Rathaus'); useWords('fr'); expect(low('Mairie')).toBe('mairie') })
  it('translates what the server says, with its names inside', () => {
    useWords('ru', ru)
    expect(fromServer('The generator is already building a city, please wait.')).toBe('Генератор уже строит город, подождите.')
    expect(fromServer('Nobody wrote this')).toBe('Nobody wrote this')
  })
  it('takes the language of the address, then the kept one, then that of the browser', () => {
    const to = (asked: string | null, kept: string | null, ...browser: string[]): Lang => wanted(asked, kept, browser)
    expect(to('ja', 'ru', 'de')).toBe('ja')
    expect(to('xx', 'ru', 'de')).toBe('ru')
    expect(to(null, null, 'nl-NL', 'pt-PT', 'de')).toBe('pt-BR')
    expect(to(null, null, 'zh-TW')).toBe('zh-CN')
    expect(to(null, null, 'nl')).toBe('en')
  })
})
