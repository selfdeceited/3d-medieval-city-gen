import { readdirSync, readFileSync } from 'node:fs'
import type { City } from '../../src/core/city.ts'
import { Ground, prepareGround, type GroundGrid } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink, type MeshPart } from '../../src/core/mesh.ts'
import { defaultOptions, type StyleOptions } from '../../src/core/options.ts'
import { parseCityText } from '../../src/core/parse.ts'
import { buildBuildings } from '../../src/build/buildings/index.ts'

export interface Loaded { name: string; city: City; grid: GroundGrid; ground: Ground }

const load = (dir: string, file: string): City => interpret(parseCityText(readFileSync(`${dir}/${file}`, 'utf8'), file))
const files = ['public/samples', 'tests/fixtures'].flatMap(d => readdirSync(d).filter(f => f.endsWith('.json')).map(f => [d, f] as const))

export const allCities = (): City[] => files.map(([d, f]) => load(d, f))

export function loadCity(name: string): Loaded {
  const [d, f] = files.find(([, file]) => file === `${name}.json`)!
  const city = load(d, f)
  const grid = prepareGround(city)
  return { name, city, grid, ground: new Ground(city, grid, defaultOptions().environment.relief) }
}

export function build({ city, ground }: Loaded, edit: (o: StyleOptions) => void = () => {}, only?: (id: number) => boolean): MeshPart[] {
  const options = defaultOptions()
  edit(options)
  const sink = new MeshSink()
  buildBuildings(only ? { ...city, houses: city.houses.filter(h => only(h.id)) } : city, ground, options, sink)
  return sink.finish()
}

export function heights(parts: readonly MeshPart[]): { min: number; max: number } {
  let min = Infinity, max = -Infinity
  for (const p of parts) for (let i = 2; i < p.positions.length; i += 3) { min = Math.min(min, p.positions[i]!); max = Math.max(max, p.positions[i]!) }
  return { min, max }
}

export const triangles = (parts: readonly MeshPart[]): number => parts.reduce((s, p) => s + p.indices.length / 3, 0)
