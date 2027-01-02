import { NO_CUSTOMS } from './customs.ts'
import { armsOf } from '../../core/arms.ts'
import type { City } from '../../core/city.ts'
import { turretsOn } from '../../core/crowns.ts'
import { districtLook, kindsOf, noEdits, wardIn, type Edits } from '../../core/edits.ts'
import type { Ground } from '../../core/ground.ts'
import { editOf } from '../../core/makes.ts'
import { ruinsOf } from '../../core/ruins.ts'
import type { MeshSink } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { ownKind, thing } from '../../core/things.ts'
import { isLandmark, type Kind } from '../../core/trades.ts'
import { drawModelHouse } from '../models/house.ts'
import { Brush, facade } from './brush.ts'
import { lighthouseOn } from './halls.ts'
import { doorEdge, drawHouse, houseStyle, type HouseFact, type HouseStyle } from './house.ts'
import { drawFallen, drawRuin } from './ruin.ts'
import { roomBefore } from './stoop.ts'
import { drawLandmark, landmarkStyle } from './landmarks.ts'

export interface BuildingsRequest { edits?: Edits; kinds?: readonly Kind[]; only?: (id: number) => boolean }

/** Draws all buildings, or those picked by `only`, and tells what became of them, by building id. */
export function buildBuildings(city: City, ground: Ground, options: StyleOptions, sink: MeshSink, { edits = noEdits(), kinds = kindsOf(city, options, edits), only }: BuildingsRequest = {}): Map<number, HouseFact> {
  // Houses that are gone still count, so that the others keep their height.
  const areas = city.houses.map(h => h.area).sort((a, b) => a - b), median = areas[areas.length >> 1] ?? 1, facts = new Map<number, HouseFact>()
  const styles = new Map<number, HouseStyle>(), degreeOf = (h: { id: number; district: number }) => edits.houses[h.id]?.fantasy ?? edits.districts[h.district]?.fantasy ?? options.fantasy.degree
  const grand = options.landmarks.masonry === 'stone' ? sink : sink.swap('masonry', options.landmarks.masonry)
  const styleOf = (district: number) => {
    let s = styles.get(district)
    if (!s) { const look = districtLook(options, wardIn(city, district, edits), edits.districts[district]); styles.set(district, (s = houseStyle({ ...options, buildings: look.buildings, fantasy: { ...options.fantasy, degree: edits.districts[district]?.fantasy ?? options.fantasy.degree } }, median, look.thatch, armsOf(city)))) }
    return s
  }
  /** Shacks outside the wall: one low floor of boards and clay under straw. */
  const shack = (): HouseStyle => {
    if (hut) return hut
    const { buildings: b, thatch } = districtLook(options, 'poor', undefined)
    return (hut = houseStyle({ ...options, buildings: { ...b, minFloors: 1, maxFloors: 1, heightScale: b.heightScale * 0.84, stone: 0, brick: 0, base: 0, planks: Math.max(b.planks, 0.6), timber: b.timber * 0.5, jetty: 0, turrets: 0, crowns: 0, balconies: 0, carving: 0, ...NO_CUSTOMS } }, median, thatch && 0.8))
  }
  let hut: HouseStyle | null = null
  const room = roomBefore(city), ruins = ruinsOf(city, options, edits)
  for (const h of city.houses) {
    if (h.gone || (only && !only(h.id))) continue
    const kind = kinds[h.id] ?? h.role, brush = new Brush(isLandmark(kind) ? grand : sink, h.centre), edit = editOf(city, h.id, edits), own = edit?.model ? thing(ownKind(edit.model)).model : undefined
    // A ruin that the user changes in any way is built up again.
    const make = city.given?.makes?.[h.id]
    const ruin = ruins.get(h.id)
    if (ruin === 'drawn') { facts.set(h.id, drawRuin(h, ground, styleOf(h.district), brush, make === 'stump')); continue }
    if (ruin) { const grand = isLandmark(kind); facts.set(h.id, drawFallen(h, ground, h.poor ? shack() : styleOf(h.district), brush, { kind: ruin, was: grand ? kind : 'house', grand, green: options.environment.grassColour, ...(grand ? { stone: landmarkStyle(options, 0, city).stone } : {}) })); continue }
    if (make === 'beacon' && !edits.houses[h.id]) { facts.set(h.id, lighthouseOn(h.ring, facade(h.ring, Math.max(0, doorEdge(h.ring, h.edges))).n, h.id, ground, options, sink)); continue }
    if (own) { facts.set(h.id, drawModelHouse(h, ground, own, brush, kind)); continue }
    facts.set(h.id, isLandmark(kind) ? drawLandmark(h, ground, landmarkStyle(edit?.style ? { ...options, landmarks: { ...options.landmarks, temple: edit.style } } : options, degreeOf(h), city), brush, kind, edit) : drawHouse(h, ground, h.poor ? shack() : styleOf(h.district), brush, kind, edit, room, turretsOn(city, h).filter(t => !t.whole || !edits.houses[h.id]?.roof)))
  }
  return facts
}
