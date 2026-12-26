import type { City } from '../../core/city.ts'
import type { Ground } from '../../core/ground.ts'
import type { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { rgb } from '../../core/mesh.ts'

export function buildBuildings(city: City, ground: Ground, options: StyleOptions, sink: MeshSink): void {
  for (const h of city.houses) {
    const g = ground.range(h.ring)
    sink.get('plaster', 'base', h.centre).prism(h.ring, g.min, g.max + 6, rgb(options.buildings.wallColours[0]!))
  }
}
