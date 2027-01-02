import type { City } from '../../core/city.ts'
import type { Edits } from '../../core/edits.ts'
import type { Ground } from '../../core/ground.ts'
import { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import type { TreeBatch } from '../result.ts'
import { buildBridges } from './bridges.ts'
import { buildBarrows } from './barrows.ts'
import { buildCamps } from './camps.ts'
import { buildCauseways } from './causeways.ts'
import { buildFences } from './fences.ts'
import { buildGarlands } from './garlands.ts'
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

/** Parts of a city as a program that opens its model lists them. */
export type PartGroup = 'landmarks' | 'fortifications' | 'fences' | 'bridges' | 'waterfront' | 'mills' | 'quarries' | 'streets' | 'props' | 'camps' | 'wonders'

export function buildEnvironment(city: City, ground: Ground, options: StyleOptions, to: MeshSink | ((group: PartGroup) => MeshSink), eaves: ReadonlyMap<number, number> = new Map(), edits: Pick<Edits, 'bridges'> = {}): TreeBatch[] {
  const obstacles = obstaclesOf(city), sink = to instanceof MeshSink ? () => to : to
  buildWalls(city, ground, options, sink('fortifications'))
  buildFences(city, ground, options, sink('fences'))
  buildBridges(city, ground, options, sink('bridges'), edits.bridges)
  buildMoats(city, ground, options, sink('fortifications'))
  buildCauseways(city, ground, options, sink('streets'))
  buildQuays(city, ground, options, sink('waterfront'))
  buildMoles(city, ground, options, sink('waterfront'))
  buildPort(city, ground, options, sink('waterfront'))
  buildCamps(city, ground, options, sink('camps'))
  buildBarrows(city, ground, options, sink('camps'))
  buildMills(city, ground, options, sink('mills'))
  buildQuarries(city, ground, options, sink('quarries'))
  buildPiers(city, ground, options, sink('waterfront'))
  buildStairs(city, ground, options, sink('streets'))
  buildProps(city, ground, options, sink('props'))
  buildGarlands(city, ground, eaves, sink('props'))
  const { trees, posts } = buildWonders(city, ground, options, sink('wonders'), obstacles)
  return [...plantTrees(city, ground, options, obstacles, posts), ...trees]
}
