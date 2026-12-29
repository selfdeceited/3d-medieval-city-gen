import { mix, rgb, shade, type MaterialId, type Rgb } from '../../core/mesh.ts'
import { armsFor, INKS, type Arms } from '../../core/arms.ts'
import { grown, LOOKS } from '../../core/fantasy.ts'
import type { StyleOptions } from '../../core/options.ts'

export const TIMBER: Rgb = [118, 92, 66]
export const TIMBER_DARK: Rgb = [84, 64, 47]
export const IRON: Rgb = [58, 58, 62]
export const VOID: Rgb = [38, 34, 31]
export const CANVAS: Rgb = [240, 230, 208]
export const CLOTHS: readonly Rgb[] = [[178, 62, 48], [58, 96, 138], [196, 150, 60], [92, 126, 76], [128, 72, 104]]

export interface WallColours { stone: Rgb; base: Rgb; trim: Rgb; walk: Rgb; roof: Rgb; cover: MaterialId; /** Steepness of tower roofs against the usual one. */ pitch: number; cloth: Rgb; /** What flags, banners and shields show. */ arms: Arms
  /** Sweep of the pointed roofs, 0..1. */
  curve: number
  /** Roofs of stepped terraces. */
  stepped: boolean
  metal: Rgb | null
  /** Set when crystals or lights crown the towers. */
  light: Rgb | null
}

export function wallColours(o: StyleOptions, arms: Arms = armsFor(o.seed)): WallColours {
  const { kind, degree } = o.fantasy, look = LOOKS[kind], much = degree * 0.75
  const stone = mix(rgb(o.walls.stoneColour), rgb(look.stone), much), cover = o.buildings.roofCover
  return {
    stone, base: mix(shade(stone, 0.84), [104, 108, 84], 0.12), trim: mix(stone, [255, 250, 238], 0.3), walk: shade(stone, 0.92),
    curve: kind === 'elven' ? grown(degree, 0.15, 0.8) : 0, stepped: kind === 'dwarven' && degree > 0.45, metal: degree > 0 ? rgb(look.metal) : null, light: degree > 0.2 ? rgb(look.light) : null,
    pitch: o.walls.towerPitch,
    roof: mix(rgb(o.walls.roofColour), rgb(look.roof), much), cover: cover === 'thatch' || cover === 'turf' || o.walls.material === 'logs' || o.walls.material === 'palisade' ? 'shingle' : cover, cloth: INKS[arms.field], arms,
  }
}

/** The same for what is built of the stone of the houses: bridges, quays, wells. A town within logs has no bridges of brown stone. */
export const stoneColours = (o: StyleOptions, arms?: Arms): WallColours => wallColours({ ...o, walls: { ...o.walls, stoneColour: o.buildings.stoneColour } }, arms)
