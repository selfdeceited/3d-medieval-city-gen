import { readdirSync, readFileSync } from 'node:fs'
import { buildEnvironment } from '../../src/build/environment/index.ts'
import type { TreeBatch } from '../../src/build/result.ts'
import type { City } from '../../src/core/city.ts'
import { Ground, prepareGround, type GroundGrid } from '../../src/core/ground.ts'
import { interpret } from '../../src/core/interpret.ts'
import { MeshSink, type MeshPart, type V3 } from '../../src/core/mesh.ts'
import { defaultOptions, type StyleOptions } from '../../src/core/options.ts'
import { parseCityText } from '../../src/core/parse.ts'

export interface Loaded { name: string; city: City; grid: GroundGrid }

export const cities: Loaded[] = ['public/samples', 'tests/fixtures'].flatMap(dir => readdirSync(dir).filter(f => f.endsWith('.json')).map(f => {
  const name = f.replace('.json', ''), city = interpret(parseCityText(readFileSync(`${dir}/${f}`, 'utf8'), name))
  return { name, city, grid: prepareGround(city) }
}))

export const options = (change: (o: StyleOptions) => void = () => {}): StyleOptions => { const o = defaultOptions(); change(o); return o }

export function build({ city, grid }: Loaded, o: StyleOptions): { ground: Ground; parts: MeshPart[]; trees: TreeBatch[] } {
  const ground = new Ground(city, grid, o.environment.relief), sink = new MeshSink(), trees = buildEnvironment(city, ground, o, sink)
  return { ground, parts: sink.finish(), trees }
}

export type Triangle = readonly [V3, V3, V3]

export function* triangles(parts: readonly MeshPart[]): Generator<Triangle> {
  for (const { positions: p, indices } of parts) {
    const v = (i: number): V3 => { const k = indices[i]! * 3; return [p[k]!, p[k + 1]!, p[k + 2]!] }
    for (let i = 0; i < indices.length; i += 3) yield [v(i), v(i + 1), v(i + 2)]
  }
}

/** Part of a polygon inside a box, by clipping against its six planes. */
export function insideBox(t: readonly V3[], lo: V3, hi: V3): V3[] {
  let poly = t.slice()
  for (let axis = 0; axis < 3; axis++) for (const [limit, sign] of [[lo[axis]!, 1], [hi[axis]!, -1]] as const) {
    const next: V3[] = []
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!, da = (a[axis]! - limit) * sign, db = (b[axis]! - limit) * sign
      if (da >= 0) next.push(a)
      if (da >= 0 !== db >= 0) { const k = da / (da - db); next.push([0, 1, 2].map(j => a[j]! + (b[j]! - a[j]!) * k) as unknown as V3) }
    })
    poly = next
  }
  return poly
}
