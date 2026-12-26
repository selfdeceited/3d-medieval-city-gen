import { dist, lerp, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { GLASS_LIT, mix, shade, type MaterialId, type Rgb } from '../../core/mesh.ts'
import type { RoofCover } from '../../core/options.ts'
import type { Rng } from '../../core/random.ts'
import type { Kind } from '../../core/trades.ts'
import { CANVAS, TIMBER, TIMBER_DARK } from '../environment/palette.ts'
import { block, panel, plan, plate, point, walls, type Brush, type Facade } from './brush.ts'
import {
  anvil, arcade, awning, banner, barrel, bench, crate, dome, drawEmblem, gate, hanging, hangingSign, haystack, innermost, lantern, leanTo, pennant, pot, shopFront, stack, turret, windmill, woodpile,
  type Emblem, type Level,
} from './fittings.ts'
import { battlements } from './landmarks.ts'
import { ridgeOf, roofHeight, type Roof } from './roof.ts'
import { profileAt } from './roofMesh.ts'

/** The finished house a trade is fitted to. */
export interface Shell {
  /** Ground floor wall with the door, or null for a plot closed in on all sides. */
  front: Facade | null
  /** The same wall on every storey. */
  upper: readonly (Facade | null)[]
  /** Usual distance between windows. */
  bay: number
  /** Free air in front of it. */
  clearance: number
  /** Part of the front left for the trade, clear of the door. */
  slot: readonly [number, number] | null
  door: { x: number; width: number; wood: Rgb } | null
  floor: number
  storey: number
  floors: number
  eave: number
  roof: Roof
  top: Ring
  body: MaterialId
  wall: Rgb
  stone: Rgb
  roofColour: Rgb
  cover: RoofCover
  windows: boolean
  chimneys: boolean
  thickness: number
  /** Gable outline above the front wall, empty under an eave. */
  profile: readonly [number, number][]
}

const BRICK: Rgb = [158, 92, 70], EMBER: Rgb = [255, 150, 62], WHITE: Rgb = [246, 243, 234], GREEN: Rgb = [46, 104, 74]
const FRUIT: Rgb[] = [[186, 58, 44], [222, 160, 58], [118, 150, 66], [206, 106, 50]], BREAD: Rgb[] = [[204, 146, 78], [184, 120, 60], [222, 176, 110]], MEAT: Rgb[] = [[166, 58, 52], [188, 86, 74], [206, 128, 108]]
const CLOTH: Rgb[] = [[172, 52, 58], [46, 92, 140], [206, 158, 56], [74, 122, 78], [122, 66, 116], [220, 208, 184]], HERBS: Rgb[] = [[104, 138, 78], [74, 112, 70], [146, 116, 160], [214, 202, 150]]
const HIDE: Rgb[] = [[164, 112, 72], [190, 146, 100], [132, 88, 58], [208, 178, 138]]

export function drawTrade(kind: Kind, s: Shell, brush: Brush, level: Level, r: Rng): void {
  const { front: f, slot, clearance } = s, glow = s.windows ? GLASS_LIT : EMBER
  /** How far things may reach into the street: a third of it, so that carts still pass. */
  const reach = Math.max(0, Math.min(2.6, clearance * 0.33)), yard = clearance > 3.2
  const spot = (t: number, side: number) => roofSpot(s, t, side)
  const ground = f && slot ? level(plan(f, (slot[0] + slot[1]) / 2, 0.4)) : s.floor
  const x = (t: number) => slot![0] + (slot![1] - slot![0]) * t, width = slot ? slot[1] - slot[0] : 0
  const up = s.upper[1] ?? s.upper[0] ?? null
  const signZ = s.floor + Math.min(s.storey * 1.45, s.eave - s.floor - 0.1)
  const sign = (e: Emblem, field: Rgb, size = 1.1) => { if (f && s.door && clearance > 2) hangingSign(brush, up!, Math.max(0.5, Math.min(up!.len - 0.5, s.door.x)), Math.max(signZ, s.floor + 2.6 + size), e, field, size) }
  const chimney = (t: number, side: number, radius: number, rise: number, c: Rgb = BRICK, ember = false) => {
    const p = s.chimneys && spot(t, side)
    if (p) stack(brush, p.at, p.z - 2, Math.max(p.z + 1.4, s.eave + s.roof.rise + rise), radius, c, ember ? glow : null)
  }
  const shop = (cloth: Rgb, goods: readonly Rgb[], frame: Rgb) => {
    if (!f || !slot || width < 1) return
    shopFront(brush, f, slot[0] + 0.1, slot[1] - 0.1, s.floor, frame, goods, r, s.windows ? GLASS_LIT : null)
    awning(brush, f, slot[0], slot[1], s.floor + Math.min(2.75, s.storey - 0.06), Math.max(0.7, Math.min(1.7, reach * 1.2)), cloth)
  }

  /** Nearest place between two windows of an upper wall. */
  const between = (g: Facade, at: number) => { const n = Math.max(1, Math.round(g.len / s.bay)), w = g.len / n; return n < 2 ? at : Math.max(1, Math.min(n - 1, Math.round(at / w))) * w }

  switch (kind) {
    case 'smithy': {
      if (f && slot && width > 1.4) {
        const w = Math.min(1.7, width * 0.42)
        gate(brush, f, x(0.5) - w, x(0.5) + w, s.floor, ground, 2.25, [96, 70, 50], glow)
        if (reach > 1) leanTo(brush, f, slot[0], slot[1], s.floor + Math.min(3, s.eave - s.floor - 0.3), reach, 'shingle', [112, 94, 76], level)
        if (yard) { anvil(brush, f, x(0.5) + (width > 4 ? 1.2 : 0.2), Math.min(reach, 1.9) * 0.75, level); barrel(brush, f, x(0.04) + 0.2, 0.55, level, 0.9, [70, 98, 110]) }
      }
      chimney(0.75, 1.1, 1.15, 2.4, shade(BRICK, 0.72), true)
      sign('anvil', [58, 44, 42])
      break
    }
    case 'carpenter': {
      if (f && slot && width > 1.4) {
        const w = Math.min(1.8, width * 0.4)
        gate(brush, f, x(0.5) - w, x(0.5) + w, s.floor, ground, 2.35, [168, 126, 82], [212, 170, 110])
        if (yard && width > 3) woodpile(brush, f, slot[0], slot[0] + Math.min(3.2, width * 0.42), 0.62, level)
        if (yard) for (let i = 0; i < 4; i++) { const a = slot[1] - 0.15 - i * 0.16; brush.detail('planks').beam(point(f, a, ground, 0.75), point(f, a - 0.1, ground + 3, 0.1), 0.13, 0.05, shade([206, 164, 108], 0.85 + i * 0.07)) }
      }
      sign('hammer', [72, 92, 70])
      break
    }
    case 'pottery': {
      const c = innermost(s.top), p = roofHeight(s.roof, c.at), k = Math.min(2, c.r * 0.62)
      if (k > 0.7) stack(brush, c.at, s.eave + (p?.z ?? 0) - 2.4, s.eave + s.roof.rise + 3, k, [176, 98, 66], glow)
      if (f && slot && width > 1) {
        shopFront(brush, f, slot[0] + 0.1, slot[1] - 0.1, s.floor, [120, 84, 58], [[190, 104, 66], [214, 150, 96], [84, 112, 116]], r, null)
        if (yard) for (let i = 0; i < Math.min(9, width * 1.8); i++) pot(brush, f, slot[0] + 0.3 + i * 0.52, 0.85 + (i % 2) * 0.4, level, r.range(0.8, 1.5), r.pick([[188, 100, 62], [206, 132, 84], [160, 84, 56], [92, 116, 118]] as Rgb[]))
      }
      sign('jug', [86, 62, 50])
      break
    }
    case 'weaver': {
      shop([112, 74, 128], CLOTH, [92, 70, 60])
      // Freshly dyed lengths drying from the upper floor.
      const g = s.upper.at(-1)
      if (g && clearance > 2 && s.floors > 1) {
        const n = Math.min(6, Math.floor((g.len - 0.8) / 1.3)), long = Math.min(3.4, s.storey * (s.floors - 1) - 0.4)
        for (let i = 0; i < n; i++) hanging(brush, g, 0.6 + ((g.len - 1.2) * (i + 0.5)) / n, s.eave - 0.45, Math.max(0.9, Math.min(1.9, reach)), long * r.range(0.72, 1), CLOTH[(i + r.int(0, 1)) % 5]!)
      }
      sign('spool', [84, 48, 92])
      break
    }
    case 'tannery': {
      if (f && slot && width > 1.4) {
        const w = Math.min(1.4, width * 0.3)
        gate(brush, f, x(0.25) - w * 0.8, x(0.25) + w * 0.8, s.floor, ground, 2.2, [112, 84, 60], [120, 84, 52])
        if (yard) for (let i = 0; i < Math.min(3, width / 2); i++) barrel(brush, f, slot[1] - 0.6 - i * 1.15, 0.95, level, 1.35, r.pick([[126, 74, 46], [168, 128, 82], [92, 66, 58]] as Rgb[]))
      }
      // Hides stretched on the wall.
      for (const [k, g] of s.upper.entries()) if (g && (k > 0 || s.floors === 1) && clearance > 1.6) {
        const n = Math.floor((g.len - 0.4) / 1.9)
        for (let i = 0; i < n; i++) stretched(brush, g, 0.2 + ((g.len - 0.4) * (i + 0.5)) / n, s.floor + k * s.storey + s.storey * (s.floors === 1 ? 0.72 : 0.5), r.range(1.3, 1.6), r.pick(HIDE))
      }
      sign('hide', [66, 78, 60])
      break
    }
    case 'brewery': {
      if (f && slot && width > 1.4) {
        const w = Math.min(1.5, width * 0.3)
        gate(brush, f, x(0.3) - w, x(0.3) + w, s.floor, ground, 2.3, [92, 78, 60], null)
        if (yard) { const n = Math.min(4, Math.floor(width / 1.1)); for (let i = 0; i < n; i++) barrel(brush, f, slot[1] - 0.45 - i * 0.92, 0.6, level, 1.1); barrel(brush, f, slot[1] - 0.9, 1.45, level, 1.1) }
      }
      const p = spot(0.35, 0)
      if (p) turret(brush, p.at, p.dir, 2.1, p.z - 1.6, p.z + 1.1, { wall: [142, 110, 78], body: 'planks', roof: s.roofColour, cover: s.cover, spire: 1.7, top: 'louvre' })
      chimney(0.85, 1, 0.95, 1.8)
      sign('barrel', [50, 84, 62])
      break
    }
    case 'mill': {
      const c = innermost(s.top), radius = Math.max(1.5, Math.min(3.6, c.r * 0.8)), crown = s.eave + s.roof.rise
      const top = Math.max(crown + 5.2, s.floor + radius * 3.4), sails = Math.min(7.6, top - s.eave - 0.6)
      windmill(brush, c.at, f?.n ?? [1, 0], radius, s.eave - 1, top, sails, { wall: mix(s.wall, WHITE, 0.45), roof: s.roofColour, cover: s.cover === 'tile' ? 'shingle' : s.cover, turn: r.range(0.2, 1.3) })
      if (f && yard) for (let i = 0; i < 3; i++) sack(brush, f, Math.min(f.len - 0.4, (s.door?.x ?? 1) + 1.1 + i * 0.5), 0.5, level, i === 1 ? 0.45 : 0)
      break
    }
    case 'bakery': {
      shop([206, 142, 62], BREAD, [118, 80, 52])
      chimney(0.8, 0.9, 1.05, 1.9, BRICK, true)
      if (f && slot && yard) sack(brush, f, slot[0] + 0.3, 0.9, level)
      sign('loaf', [116, 62, 40])
      break
    }
    case 'butcher': {
      shop([176, 48, 44], MEAT, [104, 52, 46])
      if (f && slot) for (let i = 0; i < Math.floor(width / 0.75); i++) block(brush.detail('plaster'), f, slot[0] + 0.35 + i * 0.75, slot[0] + 0.6 + i * 0.75, s.floor + 1.5, s.floor + 2.2, 0.32, r.pick(MEAT), true, 0.12)
      sign('cleaver', [140, 42, 38])
      break
    }
    case 'grocer': {
      shop([72, 128, 82], FRUIT, [72, 88, 66])
      if (f && slot && yard) for (let i = 0; i < Math.floor(width / 1.05); i++) crate(brush, f, slot[0] + 0.55 + i * 1.05, 1.05, level, 0.8, r.pick(FRUIT))
      sign('apple', [44, 92, 62])
      break
    }
    case 'tailor': {
      shop([58, 98, 150], CLOTH, [70, 78, 104])
      if (f && slot && clearance > 2 && up && s.floors > 1) banner(brush, up, between(up, x(0.5)), s.floor + s.storey * 1.9, Math.min(1.1, width * 0.4), Math.min(1.9, s.storey * 0.7), CLOTH[r.int(0, 4)]!)
      sign('scissors', [44, 66, 112])
      break
    }
    case 'apothecary': {
      shop([128, 92, 150], HERBS, [76, 96, 82])
      if (up && s.floors > 1 && clearance > 1.6) {
        // Herbs drying and growing along the upper floor.
        const z = s.floor + s.storey + 0.55
        block(brush.detail('planks'), up, 0.5, up.len - 0.5, z - 0.3, z, 0.42, TIMBER, true)
        for (let a = 0.7; a < up.len - 0.8; a += 0.5) block(brush.detail('plaster'), up, a, a + 0.38, z, z + r.range(0.18, 0.42), 0.38, r.pick(HERBS), false, 0.08)
      }
      sign('mortar', [84, 56, 104])
      break
    }
    case 'tavern': {
      if (f && slot && width > 1) {
        shopFront(brush, f, slot[0] + 0.2, slot[1] - 0.2, s.floor, [96, 60, 40], [[202, 160, 92]], r, s.windows ? GLASS_LIT : null)
        if (yard) for (let i = 0; i < Math.min(2, Math.floor(width / 2.4)); i++) { const a = slot[0] + 1.2 + i * 2.5; bench(brush, f, a, 1.35, level, 1.7, true); bench(brush, f, a, 0.85, level, 1.7); bench(brush, f, a, 1.85, level, 1.7) }
        if (yard) barrel(brush, f, slot[1] - 0.2, 0.5, level)
      }
      if (up && s.floors > 1 && reach > 0.8) balcony(brush, up, 0.3, up.len - 0.3, s.floor + s.storey, Math.min(1.25, reach), s.floor)
      if (f && s.door) for (const d of [-1, 1]) lantern(brush, f, s.door.x + d * (s.door.width / 2 + 0.28), s.floor + 1.75, s.windows ? GLASS_LIT : null)
      sign('mug', [130, 46, 36], 1.45)
      break
    }
    case 'hospital': {
      if (f && slot && width > 1.6) arcade(brush, f, slot[0], slot[1], s.floor, 2.4, s.stone, [92, 84, 76])
      const p = spot(0.5, 0)
      if (p) turret(brush, p.at, p.dir, 2.3, p.z - 1.8, p.z + 1.3, { wall: WHITE, body: 'plaster', roof: GREEN, cover: 'slate', spire: 3, top: 'bell' })
      const g = s.upper.at(-1)
      if (g && clearance > 1.6) for (const t of g.len > 11 ? [0.25, 0.75] : [0.5]) crossBoard(brush, g, between(g, g.len * t), s.eave - s.storey * 0.5, 0.9)
      sign('cross', GREEN, 1.3)
      break
    }
    case 'school': {
      const p = spot(0.3, 0)
      if (p) turret(brush, p.at, p.dir, 2, p.z - 1.7, p.z + 1.4, { wall: mix(s.wall, WHITE, 0.4), body: 'planks', roof: s.roofColour, cover: s.cover, spire: 2.4, top: 'bell', clock: true })
      if (f && slot && width > 1.6) { const n = Math.max(1, Math.floor(width / 1.9)); for (let i = 0; i < n; i++) tallWindow(brush, f, x((i + 0.5) / n), s.floor + 0.8, s.stone, s.windows) }
      if (f && yard && slot) bench(brush, f, x(0.5), 0.6, level, Math.min(3, width * 0.6))
      sign('book', [120, 40, 44], 1.25)
      break
    }
    case 'townhall': {
      if (f && slot && width > 1.6) arcade(brush, f, slot[0], slot[1], s.floor, 2.5, s.stone, [74, 66, 60])
      const p = spot(0.5, 0), lowest = s.eave + s.roof.rise
      if (p) {
        const tip = turret(brush, p.at, p.dir, 3.4, p.z - 2.4, lowest + 2.6, { wall: mix(s.stone, WHITE, 0.25), body: 'masonry', roof: [72, 116, 104], cover: 'slate', spire: 4.2, top: 'bell', clock: true })
        pennant(brush, p.at, tip, 1.5, r.range(0, 6.28), [186, 54, 46])
      }
      const g = s.upper[1]
      if (g && clearance > 2) {
        const n = Math.max(1, Math.round(g.len / s.bay))
        for (let i = 1; i < Math.min(n, 9); i++) banner(brush, g, (g.len * i) / n, s.floor + s.storey * 2 - 0.15, Math.min(1, g.len * 0.12), s.storey * 0.8, i % 2 ? [178, 52, 46] : [50, 78, 128], 'shield')
      }
      sign('shield', [50, 70, 118], 1.3)
      break
    }
    case 'watch': {
      battlements(brush, s.top, s.eave + 0.55, shade(s.stone, 0.98), { wall: 0.25, merlon: 0.75, thickness: 0.42, pitch: 1.9 })
      const c = innermost(s.top), side = Math.min(4, c.r * 1.1)
      if (side > 1.5) {
        const dir = f?.d ?? [1, 0], h = side / 2, n: Pt = [-dir[1], dir[0]], ring = ([[-h, -h], [h, -h], [h, h], [-h, h]] as const).map(([a, b]): Pt => [c.at[0] + dir[0] * a + n[0] * b, c.at[1] + dir[1] * a + n[1] * b]), top = s.eave + 4.6
        walls(brush.base('masonry'), ring, s.eave - 0.5, top, s.stone)
        const wide = ring.map((p): Pt => [p[0] + (p[0] - c.at[0]) * 0.14, p[1] + (p[1] - c.at[1]) * 0.14])
        brush.base('masonry').prism(wide, top - 0.35, top, shade(s.stone, 1.08), { top: true, bottom: true })
        battlements(brush, wide, top, shade(s.stone, 1.02), { wall: 0.3, merlon: 0.7, thickness: 0.3, pitch: 1.4 })
        pennant(brush, c.at, top, 3.6, r.range(0, 6.28), [52, 84, 140])
      }
      if (f && slot && width > 1.4) { const w = Math.min(1.3, width * 0.35); gate(brush, f, x(0.5) - w, x(0.5) + w, s.floor, ground, 2.4, [94, 70, 50], null) }
      if (f && s.door) for (const d of [-1, 1]) lantern(brush, f, s.door.x + d * (s.door.width / 2 + 0.28), s.floor + 1.75, s.windows ? GLASS_LIT : null)
      if (up && s.floors > 1 && clearance > 1.6 && slot) banner(brush, up, between(up, x(0.5)), s.floor + s.storey * 2 - 0.2, 1.1, s.storey * 0.85, [52, 84, 140], 'shield')
      sign('shield', [52, 84, 140])
      break
    }
    case 'stable': {
      if (f && slot && width > 1.4) {
        const n = Math.max(1, Math.floor(width / 1.7)), w = width / n
        for (let i = 0; i < n; i++) stall(brush, f, slot[0] + i * w + w * 0.14, slot[0] + (i + 1) * w - w * 0.14, s.floor, i % 3 === 1 ? [120, 78, 52] : null)
        if (yard) { haystack(brush, f, slot[1] - 0.8, 1.15, level, Math.min(1, clearance / 6)); block(brush.detail('planks'), f, slot[0] + 0.2, slot[0] + Math.min(2.6, width * 0.45), ground - 0.1, ground + 0.55, 1.2, TIMBER, false, 0.6) }
      }
      hatch(brush, s, [206, 172, 88])
      sign('horseshoe', [92, 54, 40])
      break
    }
    case 'warehouse': {
      if (f && slot && width > 1.4) {
        const w = Math.min(1.5, width * 0.36), m = x(0.5)
        gate(brush, f, m - w, m + w, s.floor, ground, 2.4, [104, 78, 54], null)
        // Loading doors one above another under a hoist.
        for (let k = 1; k < s.floors; k++) {
          const g = s.upper[k]!, z = s.floor + k * s.storey + 0.15
          panel(brush.detail('planks'), g, m - 0.95, m + 0.95, z, z + 2.05, 0.1, shade(TIMBER, 0.72))
          panel(brush.detail('planks'), g, m - 0.8, m + 0.8, z, z + 1.9, 0.115, k % 2 ? [122, 58, 44] : [70, 92, 84])
          panel(brush.detail('planks'), g, m - 0.03, m + 0.03, z, z + 1.9, 0.13, shade(TIMBER, 0.6))
          block(brush.detail('planks'), g, m - 0.95, m + 0.95, z - 0.12, z, 0.42, TIMBER, true)
        }
        const g = s.upper.at(-1)!, high = profileAt(s.profile, m), z = high > 2.6 ? s.eave + Math.min(high - 0.6, 3) : s.eave - s.thickness - 0.32, out = Math.max(1, Math.min(1.9, reach + 0.5))
        brush.base('planks').beam(point(g, m, z, 0), point(g, m, z, out), 0.26, 0.3, TIMBER_DARK)
        brush.detail('planks').beam(point(g, m, z, out - 0.25), point(g, m, s.floor + s.storey * 1.1, out - 0.25), 0.06, 0.06, CANVAS)
        const at = plan(g, m, out - 0.25), load = s.floor + s.storey * 1.1
        brush.detail('planks').box(at, g.d, 0.95, 0.75, load - 0.8, load, shade(TIMBER, 1.3), { top: true, bottom: true })
        if (yard) for (let i = 0; i < Math.min(4, Math.floor(width / 1.3)); i++) { const a = i % 2 ? slot[1] - 0.5 - i * 0.45 : slot[0] + 0.5 + i * 0.45; crate(brush, f, a, 0.75, level, 0.95); if (r.chance(0.5)) crate(brush, f, a, 0.75, level, 0.75, undefined, 0.66) }
      }
      sign('crate', [84, 74, 62])
      break
    }
    case 'bathhouse': {
      const c = innermost(s.top), big = Math.min(4.6, c.r * 0.74), copper: Rgb = [92, 142, 128]
      if (big > 1) dome(brush, c.at, big, s.eave, copper, s.stone)
      for (const p of s.top) {
        // Small vaults in the corners that have room for them.
        const l = dist(p, c.at), k = Math.min(1.5, big * 0.36), q = lerp(p, c.at, Math.min(0.9, (k * 1.75 + 0.6) / l))
        if (dist(q, c.at) > big * 1.1 + k * 1.1 && innerRoom(s.top, q) > k * 1.2) dome(brush, q, k, s.eave, copper, s.stone)
      }
      if (f && slot && width > 1.6) arcade(brush, f, slot[0], slot[1], s.floor, 2.3, s.stone, [70, 104, 112])
      chimney(0.9, 0, 0.7, 2.6, shade(s.stone, 0.9))
      sign('drop', [44, 98, 118])
      break
    }
  }
}

const innerRoom = (ring: Ring, p: Pt) => ring.reduce((m, a, i) => {
  const b = ring[(i + 1) % ring.length]!, d = unit(sub(b, a))
  return Math.min(m, d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0]))
}, Infinity)

/** Place on the ridge at t = 0..1, `side` metres off it. On a flat roof: near the middle. */
function roofSpot(s: Shell, t: number, side: number): { at: Pt; dir: Pt; z: number } | null {
  const line = ridgeOf(s.roof)
  if (!line) {
    const c = innermost(s.top), dir = s.front?.d ?? ([1, 0] as Pt), k = (t - 0.5) * c.r * 1.5
    return c.r > 0.8 ? { at: [c.at[0] + dir[0] * k - dir[1] * side, c.at[1] + dir[1] * k + dir[0] * side], dir, z: s.eave } : null
  }
  const [p, q] = line, l = dist([p[0], p[1]], [q[0], q[1]]), dir = l > 0.3 ? unit(sub([q[0], q[1]], [p[0], p[1]])) : ([1, 0] as Pt)
  for (const k of [side, -side, 0]) {
    const at: Pt = [p[0] + (q[0] - p[0]) * t - dir[1] * k, p[1] + (q[1] - p[1]) * t + dir[0] * k], here = roofHeight(s.roof, at)
    if (here) return { at, dir, z: s.eave + here.z }
  }
  return null
}

function stretched(brush: Brush, f: Facade, x: number, z: number, size: number, c: Rgb): void {
  const w = brush.detail('planks'), k = size / 2 + 0.08
  for (const d of [-1, 1]) { panel(w, f, x + d * k - 0.05, x + d * k + 0.05, z - k, z + k, 0.1, TIMBER_DARK); panel(w, f, x - k, x + k, z + d * k - 0.05, z + d * k + 0.05, 0.1, TIMBER_DARK) }
  const pts = [[-0.45, -0.45], [-0.15, -0.3], [0.15, -0.3], [0.45, -0.45], [0.32, 0], [0.45, 0.42], [0.14, 0.32], [0, 0.47], [-0.14, 0.32], [-0.45, 0.42], [-0.32, 0]] as const
  brush.detail('plaster').polygon(pts.map(([a, b]) => point(f, x + a * size, z + b * size, 0.09)), c)
}

function crossBoard(brush: Brush, f: Facade, x: number, z: number, size: number): void {
  brush.detail('plaster').polygon(Array.from({ length: 14 }, (_, i) => point(f, x + Math.cos((i / 7) * Math.PI) * size * 0.8, z + Math.sin((i / 7) * Math.PI) * size * 0.8, 0.12)), GREEN)
  drawEmblem(brush, f, x, z, size * 1.35, 0.14, 'cross')
}

function sack(brush: Brush, f: Facade, x: number, off: number, level: Level, lift = 0): void {
  const at = plan(f, x, off), z = level(at) + lift, m = brush.detail('plaster'), c: Rgb = [216, 200, 164]
  m.box(at, f.d, 0.46, 0.38, z - 0.05, z + 0.55, c); m.box(at, f.d, 0.2, 0.18, z + 0.55, z + 0.72, shade(c, 0.85))
}

function tallWindow(brush: Brush, f: Facade, x: number, z: number, stone: Rgb, glass: boolean): void {
  const m = brush.detail('masonry')
  panel(m, f, x - 0.72, x + 0.72, z - 0.15, z + 1.75, 0.05, shade(stone, 1.14))
  if (glass) panel(brush.detail('glass'), f, x - 0.55, x + 0.55, z, z + 1.6, 0.07, GLASS_LIT)
  panel(m, f, x - 0.04, x + 0.04, z, z + 1.6, 0.085, stone); panel(m, f, x - 0.55, x + 0.55, z + 0.95, z + 1.03, 0.085, stone)
}

/** Box with a half door; sometimes a horse looks out. */
function stall(brush: Brush, f: Facade, x0: number, x1: number, floor: number, horse: Rgb | null): void {
  const m = brush.detail('planks'), d = brush.detail('plaster'), mid = (x0 + x1) / 2
  panel(m, f, x0 - 0.12, x1 + 0.12, floor, floor + 2.25, 0.06, TIMBER_DARK)
  panel(d, f, x0, x1, floor + 1.15, floor + 2.12, 0.075, [38, 32, 28])
  panel(m, f, x0, x1, floor + 0.05, floor + 1.15, 0.09, [150, 108, 70])
  if (!horse) return
  block(d, f, mid - 0.16, mid + 0.16, floor + 1.1, floor + 1.95, 0.4, horse, true)
  block(d, f, mid - 0.12, mid + 0.12, floor + 1.5, floor + 1.85, 0.85, shade(horse, 1.1), true, 0.4)
}

/** Loft door in the gable, or above the stalls when the eave runs along the street. */
function hatch(brush: Brush, s: Shell, hay: Rgb): void {
  const f = s.upper.at(-1)
  if (!f || s.clearance < 1.6) return
  const peak = s.profile.reduce((a, p) => (p[1] > a[1] ? p : a), [0, 0] as readonly [number, number])
  if (peak[1] < 2.8) return
  const [x, z] = [peak[0], s.eave + 0.35]
  panel(brush.detail('planks'), f, x - 0.75, x + 0.75, z - 0.1, z + 1.5, 0.1, TIMBER_DARK)
  block(brush.detail('thatch'), f, x - 0.6, x + 0.6, z, z + 1, 0.4, hay, true)
}

function balcony(brush: Brush, f: Facade, x0: number, x1: number, z: number, depth: number, floor: number): void {
  const m = brush.base('planks'), d = brush.detail('planks'), c = shade(TIMBER, 0.95), n = Math.max(1, Math.round((x1 - x0) / 2.4))
  block(m, f, x0, x1, z - 0.18, z, depth, c, true)
  for (const h of [0.92, 0.5]) d.beam(point(f, x0, z + h, depth - 0.06), point(f, x1, z + h, depth - 0.06), 0.09, 0.09, c)
  for (const x of [x0 + 0.05, x1 - 0.05]) d.beam(point(f, x, z + 0.92, 0), point(f, x, z + 0.92, depth - 0.06), 0.09, 0.09, c)
  for (let i = 0; i <= n; i++) {
    const x = x0 + 0.08 + ((x1 - x0 - 0.16) * i) / n
    d.beam(point(f, x, z - 0.1, depth - 0.06), point(f, x, z + 0.95, depth - 0.06), 0.12, 0.12, c)
    if (z - floor > 2) plate(d, point(f, x + 0.06, z - 0.95, 0), point(f, x + 0.06, z - 0.18, depth * 0.8), point(f, x - 0.06, z - 0.18, depth * 0.8), point(f, x - 0.06, z - 0.95, 0), shade(c, 0.8))
  }
}
