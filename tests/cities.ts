import { readdirSync, readFileSync } from 'node:fs'
import type { City } from '../src/core/city.ts'
import { interpret } from '../src/core/interpret.ts'
import { defaultOptions, type StyleOptions } from '../src/core/options.ts'
import { nameFromFile, parseCityText } from '../src/core/parse.ts'

export const FILES = ['public/samples', 'tests/fixtures'].flatMap(d => readdirSync(d).filter(f => f.endsWith('.json')).map(f => `${d}/${f}`))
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

/** Options with natural hills of a given strength, a castle hill to match, and any landform. */
export function landOf(relief: number, land: Partial<StyleOptions['land']> = {}): StyleOptions {
  const o = defaultOptions()
  o.environment.relief = relief
  o.land = { ...o.land, castle: 18 * relief, ...land }
  return o
}
