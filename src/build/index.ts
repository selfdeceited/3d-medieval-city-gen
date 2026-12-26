import type { City } from '../core/city.ts'
import { Ground, type GroundGrid } from '../core/ground.ts'
import { MeshSink } from '../core/mesh.ts'
import type { StyleOptions } from '../core/options.ts'
import { buildBuildings } from './buildings/index.ts'
import { buildEnvironment } from './environment/index.ts'
import type { CityMeshes } from './result.ts'

export function buildCity(city: City, grid: GroundGrid, options: StyleOptions): CityMeshes & { ground: Ground } {
  const ground = new Ground(city, grid, options.environment.relief), sink = new MeshSink()
  buildBuildings(city, ground, options, sink)
  const trees = buildEnvironment(city, ground, options, sink)
  return { ground, parts: sink.finish(), trees }
}
