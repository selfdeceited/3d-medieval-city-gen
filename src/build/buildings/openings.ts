import { GLASS_DARK, litGlass, shade, type Rgb, type V3 } from '../../core/mesh.ts'
import type { Openings } from '../../core/options.ts'
import type { Rng } from '../../core/random.ts'
import { block, panel, point, strip, type Brush, type Facade } from './brush.ts'
import type { Stoop } from './stoop.ts'

export interface WindowLook { frame: Rgb; shutters: Rgb | null; width: number; height: number; head?: Openings }

/** Two casements in a wooden frame. x is the middle, z the sill. */
export function drawWindow(brush: Brush, f: Facade, x: number, z: number, look: WindowLook, lit: boolean, scale = 1): void {
  const w = (look.width * scale) / 2, h = look.height * scale, wood = brush.detail('planks'), glass = brush.detail('glass'), g = lit ? litGlass(...point(f, x, z, 0)) : GLASS_DARK
  if (look.head && look.head !== 'square') {
    const pointed = look.head === 'pointed', n = pointed ? 2 : 3
    wood.polygon(archOutline(f, x, z - 0.12, w * 2 + 0.2, h + 0.24, 0.05, pointed, n), look.frame)
    glass.polygon(archOutline(f, x, z, w * 2, h, 0.065, pointed, n), g)
    strip(wood, f, x, z, x, z + h - 0.05, 0.07, 0.075, look.frame)
  } else {
    panel(wood, f, x - w - 0.09, x + w + 0.09, z - 0.12, z + h + 0.09, 0.05, look.frame)
    panel(glass, f, x - w, x - 0.035, z, z + h, 0.065, g)
    panel(glass, f, x + 0.035, x + w, z, z + h, 0.065, g)
  }
  if (!look.shutters) return
  panel(wood, f, x - w * 2 - 0.1, x - w - 0.1, z - 0.04, z + h + 0.04, 0.085, look.shutters)
  panel(wood, f, x + w + 0.1, x + w * 2 + 0.1, z - 0.04, z + h + 0.04, 0.085, look.shutters)
}

/** `low` is the ground under the steps. */
export function drawDoor(brush: Brush, f: Facade, x: number, high: number, stoop: Stoop, low: number, width: number, wood: Rgb, frame: Rgb, stone: Rgb, head: Openings = 'square', boards = false): void {
  const m = brush.detail('planks'), h = 2.1, w = width / 2, floor = stoop.way === 'low' ? stoop.floor : high
  // The foot of the wall stands out a little.
  const off = stoop.way === 'low' ? 0.1 : 0
  if (head === 'square') {
    panel(m, f, x - w - 0.14, x + w + 0.14, floor, floor + h + 0.16, 0.06 + off, frame)
    panel(m, f, x - w, x + w, floor, floor + h, 0.08 + off, wood)
    block(m, f, x - w - 0.35, x + w + 0.35, floor + h + 0.22, floor + h + 0.34, 0.5, shade(frame, 0.85), true)
  } else {
    brush.detail('masonry').polygon(archOutline(f, x, floor, width + 0.5, h + 0.4, 0.05 + off, head === 'pointed'), shade(stone, 1.12))
    m.polygon(archOutline(f, x, floor, width, h + 0.12, 0.08 + off, head === 'pointed'), wood)
    strip(m, f, x, floor, x, floor + h, 0.06, 0.09 + off, shade(wood, 0.6))
  }
  const steps = brush.detail(boards ? 'planks' : 'masonry')
  if (stoop.way === 'out') for (let k = 0; k < stoop.steps; k++) block(steps, f, x - w - 0.3, x + w + 0.3, low - 0.3, floor - k * 0.2, 0.55 + k * 0.32, shade(stone, 1 - k * 0.02))
  if (stoop.way !== 'along') return
  block(steps, f, x - w - 0.3, x + w + 0.3, low - 0.3, floor, stoop.deep, stone)
  stoop.steps.forEach(({ x0, x1, top }, k) => block(steps, f, x0, x1, low - 0.3, top, stoop.deep, shade(stone, 1 - (k % 2) * 0.05)))
}

/** Outline of an opening with a pointed or round head, bottom left first. */
export function archOutline(f: Facade, x: number, z: number, width: number, height: number, off: number, pointed: boolean, n = 4): V3[] {
  const w = width / 2, rise = pointed ? width * 0.9 : w, spring = z + height - rise, out = [point(f, x - w, z, off), point(f, x + w, z, off), point(f, x + w, spring, off)]
  if (pointed) {
    // Two arcs around centres on the spring line.
    const r = (w * w + rise * rise) / (2 * w), end = Math.asin(Math.min(1, rise / r))
    for (let i = 1; i <= n; i++) { const a = (end * i) / n; out.push(point(f, x + w - r + Math.cos(a) * r, spring + Math.sin(a) * r, off)) }
    for (let i = n - 1; i >= 0; i--) { const a = (end * i) / n; out.push(point(f, x - w + r - Math.cos(a) * r, spring + Math.sin(a) * r, off)) }
  } else for (let i = 1; i <= n * 2; i++) { const a = (Math.PI * i) / (n * 2); out.push(point(f, x + Math.cos(a) * w, spring + Math.sin(a) * w, off)) }
  return out
}

/** Tall church window: stone surround, glass and tracery. */
export function drawArchWindow(brush: Brush, f: Facade, x: number, z: number, width: number, height: number, stone: Rgb, rng: Rng, pointed = true): void {
  const m = brush.detail('masonry')
  m.polygon(archOutline(f, x, z - 0.3, width + 0.7, height + 0.65, 0.05, pointed), shade(stone, 1.1))
  brush.detail('glass').polygon(archOutline(f, x, z, width, height, 0.08, pointed), rng.chance(0.3) ? litGlass(...point(f, x, z, 0)) : GLASS_DARK)
  const bars = Math.max(1, Math.round(width / 0.9) - 1), spring = z + height - width * (pointed ? 0.9 : 0.5)
  for (let i = 1; i <= bars; i++) {
    const t = x - width / 2 + (width * i) / (bars + 1)
    strip(m, f, t, z, t, spring + (bars % 2 && i === (bars + 1) / 2 ? width * 0.8 * (pointed ? 1 : 0.55) : width * 0.3), 0.14, 0.11, stone)
  }
  for (let k = z + 1.6; k < spring + 0.4; k += 1.6) strip(m, f, x - width / 2, k, x + width / 2, k, 0.1, 0.1, stone)
}

export function drawPortal(brush: Brush, f: Facade, x: number, floor: number, ground: number, width: number, height: number, stone: Rgb, wood: Rgb, pointed = true): void {
  const m = brush.detail('masonry')
  for (const [k, w] of [[0, 1.6], [1, 1.05], [2, 0.5]] as const)
    m.polygon(archOutline(f, x, floor, width + w, height + w * 0.7, 0.05 + k * 0.04, pointed), shade(stone, [1.08, 0.86, 1][k]!))
  brush.detail('planks').polygon(archOutline(f, x, floor, width, height, 0.17, pointed), wood)
  strip(m, f, x, floor, x, floor + height, 0.12, 0.2, shade(wood, 0.5))
  const steps = Math.min(8, Math.ceil((floor - ground) / 0.22))
  for (let k = 0; k < steps; k++) block(m, f, x - width / 2 - 1 - k * 0.3, x + width / 2 + 1 + k * 0.3, ground - 0.4, floor - k * 0.22, 0.9 + k * 0.4, stone)
}

export function drawRose(brush: Brush, f: Facade, x: number, z: number, r: number, stone: Rgb, lit: boolean): void {
  const disc = (radius: number, off: number) => Array.from({ length: 16 }, (_, i) => point(f, x + Math.cos((i / 8) * Math.PI) * radius, z + Math.sin((i / 8) * Math.PI) * radius, off))
  const m = brush.detail('masonry')
  m.polygon(disc(r * 1.22, 0.05), shade(stone, 1.1))
  brush.detail('glass').polygon(disc(r, 0.08), lit ? litGlass(...point(f, x, z, 0)) : GLASS_DARK)
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4, c = Math.cos(a) * r, s = Math.sin(a) * r; strip(m, f, x - c, z - s, x + c, z + s, r * 0.09, 0.11, stone) }
  m.polygon(disc(r * 0.28, 0.13), stone)
}
