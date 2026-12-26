import { mix, rgb, shade, type MaterialId, type Rgb } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'

export const TIMBER: Rgb = [118, 92, 66]
export const TIMBER_DARK: Rgb = [84, 64, 47]
export const IRON: Rgb = [58, 58, 62]
export const VOID: Rgb = [38, 34, 31]
export const CANVAS: Rgb = [240, 230, 208]
export const CLOTHS: readonly Rgb[] = [[178, 62, 48], [58, 96, 138], [196, 150, 60], [92, 126, 76], [128, 72, 104]]

export interface WallColours { stone: Rgb; base: Rgb; trim: Rgb; walk: Rgb; roof: Rgb; cover: MaterialId; cloth: Rgb }

export function wallColours(o: StyleOptions): WallColours {
  const stone = rgb(o.walls.stoneColour), cover = o.buildings.roofCover
  return {
    stone, base: mix(shade(stone, 0.84), [104, 108, 84], 0.12), trim: mix(stone, [255, 250, 238], 0.3), walk: shade(stone, 0.92),
    roof: rgb(o.walls.roofColour), cover: cover === 'thatch' ? 'shingle' : cover, cloth: CLOTHS[Math.abs(Math.round(o.seed)) % CLOTHS.length]!,
  }
}
