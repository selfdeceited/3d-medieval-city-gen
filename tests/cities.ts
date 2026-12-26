import { readdirSync, readFileSync } from 'node:fs'
import type { City } from '../src/core/city.ts'
import { interpret } from '../src/core/interpret.ts'
import { nameFromFile, parseCityText } from '../src/core/parse.ts'

export const FILES = ['public/samples', 'tests/fixtures'].flatMap(d => readdirSync(d).map(f => `${d}/${f}`))
const cache = new Map<string, City>()

/** Loads a bundled city by its lower-case file name, e.g. "lowfair". */
export function city(name: string): City {
  let c = cache.get(name)
  if (!c) {
    const file = FILES.find(f => f.endsWith(`/${name}.json`))!
    cache.set(name, (c = interpret(parseCityText(readFileSync(file, 'utf8'), nameFromFile(file)))))
  }
  return c
}
export const NAMES = FILES.map(f => f.replace(/^.*\/|\.json$/g, ''))
