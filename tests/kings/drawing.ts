import type { Pt } from '../../src/core/geom.ts'

/** A little map in the format of Canvas of Kings, made by hand. Units, north is up as in our maps. */
type Json = Record<string, unknown>
const W = 'res://Source/World/'
export const item = (name: string, x: number, y: number, more: Json = {}): Json => ({ filename: `${W}WorldObjects/wo_${name}.tscn`, position_x: x, position_y: 0, position_z: -y, rotation_y: 0, scale_x: 1, scale_z: 1, ...more })
export const steam = (title: string, x: number, y: number, more: Json = {}): Json => ({ ...item('x', x, y, more), filename: 'steam_12345', name: title })
export const path = (name: string, line: readonly Pt[], more: Json = {}): Json => ({ filename: `${W}Paths/${name}.tscn`, main_points: line.map(([x, y]) => ({ x, z: -y })), in_out_handles: [], points_objects: [], lines_objects: [], ...more })
export const plot = (name: string, x0: number, y0: number, x1: number, y1: number, more: Json = {}): Json => path(name, [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], { is_closed: true, ...more })
export const drawing = (objects: readonly Json[], paths: readonly Json[] = []): string => JSON.stringify({ info: { application_name: 'Canvas of Kings', version: '0.1' }, objects, paths })

/** A town by the sea: a road with houses, a quarter, a terrace with stairs, a wall with a gate and an island. */
export function town(more: readonly Json[] = [], ways: readonly Json[] = []): string {
  return drawing([
    ...[-20, -15, -10, -5, 5, 10, 15, 20].flatMap(x => [item('hut_tiles_ab', x, 2.5), item(x < 0 ? 'hut_cottage_a' : 'hut_wooden_a', x, -2.5)]),
    item('tree_a', -30, 5), item('tree_a', 30, 5), item('hut_tiles_ab', 0, -40), ...more,
  ], [
    path('pa_road', [[-60, 0], [60, 0]]),
    plot('papw_ocean', -200, -200, 200, -20),
    plot('papl_stones', -4, -44, 4, -36),
    plot('papl_stones', -10, 8, 10, 24, { height_changing_position_y: 3, has_cliffs: true }),
    path('pas_stairs_stone', [[0, 6], [0, 9]]),
    path('pa_stone_wall_1', [[28, -12], [28, 30]], { points_objects: [{ filename: 'wo_tower.tscn' }, { filename: 'wo_tower.tscn' }] }),
    path('par_roof_tiles', [[-8, 20], [8, 20], [8, 12]], { lines_objects: [{ objects: [{ scale_z: 1 }] }] }),
    { ...plot('papd_craftmen', -40, 10, -20, 30), area_objects: [[item('hut_wooden_a', -30, 20)], { deep: [item('hut_wooden_a', -25, 20)] }] },
    ...ways,
  ])
}
