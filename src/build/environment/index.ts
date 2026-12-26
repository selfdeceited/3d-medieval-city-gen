import type { City } from '../../core/city.ts'
import type { Ground } from '../../core/ground.ts'
import type { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { TreeBatch } from '../result.ts'
import { buildBridges } from './bridges.ts'
import { obstaclesOf } from './obstacles.ts'
import { buildPiers, buildProps } from './props.ts'
import { plantTrees } from './trees.ts'
import { buildWalls } from './walls.ts'

export function buildEnvironment(city: City, ground: Ground, options: StyleOptions, sink: MeshSink): TreeBatch[] {
  const obstacles = obstaclesOf(city)
  buildWalls(city, ground, options, sink)
  buildBridges(city, ground, options, sink)
  buildPiers(city, ground, options, sink)
  buildProps(city, ground, options, sink, obstacles)
  return plantTrees(city, ground, options, obstacles)
}
