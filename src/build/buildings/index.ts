import type { City } from '../../core/city.ts'
import { districtBuildings, kindsOf, noEdits, type Edits } from '../../core/edits.ts'
import { signedArea } from '../../core/geom.ts'
import type { Ground } from '../../core/ground.ts'
import type { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { isLandmark, type Kind } from '../../core/trades.ts'
import { Brush } from './brush.ts'
import { drawHouse, houseStyle, type HouseFact, type HouseStyle } from './house.ts'
import { drawLandmark, landmarkStyle } from './landmarks.ts'

export interface BuildingsRequest { edits?: Edits; kinds?: readonly Kind[]; only?: (id: number) => boolean }

/** Draws all buildings, or those picked by `only`, and tells what became of them, by building id. */
export function buildBuildings(city: City, ground: Ground, options: StyleOptions, sink: MeshSink, { edits = noEdits(), kinds = kindsOf(city, options, edits), only }: BuildingsRequest = {}): Map<number, HouseFact> {
  const areas = city.buildings.map(signedArea).sort((a, b) => a - b), median = areas[areas.length >> 1] ?? 1, grand = landmarkStyle(options), facts = new Map<number, HouseFact>()
  const styles = new Map<number, HouseStyle>()
  const styleOf = (district: number) => {
    let s = styles.get(district)
    if (!s) styles.set(district, (s = houseStyle({ ...options, buildings: districtBuildings(options.buildings, edits.districts[district]) }, median)))
    return s
  }
  for (const h of city.houses) {
    if (only && !only(h.id)) continue
    const brush = new Brush(sink, h.centre), kind = kinds[h.id] ?? h.role, edit = edits.houses[h.id]
    facts.set(h.id, isLandmark(kind) ? drawLandmark(h, ground, grand, brush, kind, edit) : drawHouse(h, ground, styleOf(h.district), brush, kind, edit))
  }
  return facts
}
