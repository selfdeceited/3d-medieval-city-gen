import type { City } from '../../core/city.ts'
import type { Ground } from '../../core/ground.ts'
import type { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { TreeBatch } from '../result.ts'
import { buildBridges } from './bridges.ts'
import { buildCauseways } from './causeways.ts'
import { buildFences } from './fences.ts'
import { buildMills } from './mills.ts'
import { buildMoats } from './moats.ts'
import { buildMoles } from './moles.ts'
import { obstaclesOf } from './obstacles.ts'
import { buildPort } from './port.ts'
import { buildPiers, buildProps } from './props.ts'
import { buildQuarries } from './quarries.ts'
import { buildQuays } from './quays.ts'
import { buildStairs } from './stairs.ts'
import { plantTrees } from './trees.ts'
import { buildWalls } from './walls.ts'
import { buildWonders } from './wonders.ts'

export function buildEnvironment(city: City, ground: Ground, options: StyleOptions, sink: MeshSink): TreeBatch[] {
  const obstacles = obstaclesOf(city)
  buildWalls(city, ground, options, sink)
  buildFences(city, ground, options, sink)
  buildBridges(city, ground, options, sink)
  buildMoats(city, ground, options, sink)
  buildCauseways(city, ground, options, sink)
  buildQuays(city, ground, options, sink)
  buildMoles(city, ground, options, sink)
  buildPort(city, ground, options, sink)
  buildMills(city, ground, options, sink)
  buildQuarries(city, ground, options, sink)
  buildPiers(city, ground, options, sink)
  buildStairs(city, ground, options, sink)
  buildProps(city, ground, options, sink)
  const { trees, posts } = buildWonders(city, ground, options, sink, obstacles)
  return [...plantTrees(city, ground, options, obstacles, posts), ...trees]
}
