import type { City } from '../../core/city.ts'
import { signedArea } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import type { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { Brush } from './brush.ts'
import { drawHouse, houseStyle } from './house.ts'
import { drawLandmark, landmarkStyle } from './landmarks.ts'

export function buildBuildings(city: City, ground: Ground, options: StyleOptions, sink: MeshSink): void {
  const areas = city.buildings.map(signedArea).sort((a, b) => a - b), style = houseStyle(options, areas[areas.length >> 1] ?? 1), grand = landmarkStyle(options)
  for (const h of city.houses) {
    const brush = new Brush(sink, h.centre)
    if (h.role === 'house') drawHouse(h, ground, style, brush)
    else drawLandmark(h, ground, grand, brush)
  }
}
