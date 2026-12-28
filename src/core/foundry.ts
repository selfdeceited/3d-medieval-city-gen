import { tr } from './lang.ts'
import { add, dist, dot, lerp, outward, scale, sub, unit, type Pt, type Ring } from './geom.ts'
import { across, shotSize, type Board } from './table.ts'
import type { Kind } from './trades.ts'

/** A door in the outline of a building: the middle of it, the way out and its width. */
export interface Door { at: Pt; out: Pt; width: number }
/** What stops people and hides the view, as flat outlines on the map. */
export interface Barriers {
  /** Buildings, towers and town walls: outer rings and the yards inside them. */
  solids: readonly Ring[]
  doors: readonly Door[]
  /** Passages of the gates from one side to the other. */
  gates: readonly (readonly [Pt, Pt])[]
  fences: readonly (readonly Pt[])[]
}

/**
 * Scenes are written as Foundry 12 keeps them. Newer versions read the number and bring the scene up to date themselves,
 * so one file does for all of them.
 */
const VERSION = '12.343'
/** Values of Foundry: 0 lets through, 10 hides what lies behind the second such wall, 20 stops. */
const FREE = 0, SECOND = 10, STOP = 20
/** A roof stays in sight and what is behind the house does not. */
const HOUSE = { move: STOP, sight: SECOND, light: SECOND, sound: SECOND }, FENCE = { move: STOP, sight: FREE, light: FREE, sound: FREE }, GATE = { move: STOP, sight: STOP, light: STOP, sound: STOP }

export type Units = 'ft' | 'm'
/** Tables count 5 feet for 1.5 metres. */
export const distanceOf = (metres: number, units: Units): number => Math.round((units === 'ft' ? (metres * 10) / 3 : metres) * 100) / 100

export interface Lamp { x: number; y: number; power: number }
export interface Place { at: Pt; title: string; icon: string }
export interface TableScene {
  name: string
  board: Board
  units: Units
  /** Lines drawn by Foundry. */
  grid: boolean
  /** Path of the picture inside the data folder of Foundry, and of its small copy. */
  picture: string
  thumb: string
  /** 0 by day, 1 in the dead of night. */
  night: number
  barriers: Barriers
  doors: boolean
  lamps: readonly Lamp[]
  places: readonly Place[]
}

interface Wall { _id: string; c: [number, number, number, number]; move: number; sight: number; light: number; sound: number; door: number; ds: number }
export interface FoundryScene { walls: Wall[]; lights: { x: number; y: number }[]; notes: { text: string; x: number; y: number }[]; width: number; height: number; [key: string]: unknown }

const idOf = (kind: string, i: number): string => kind + String(i).padStart(16 - kind.length, '0')

export function foundryScene({ name, board, units, grid, picture, thumb, night, barriers, doors, lamps, places }: TableScene): FoundryScene {
  const [width, height] = shotSize(board), fine = board.pixels / board.cell, middle: Pt = [width / 2, height / 2], place = (p: Pt): Pt => add(middle, scale(across(board, p), fine))
  const walls: Wall[] = [], inside = ([x, y]: Pt) => x >= 0 && y >= 0 && x < width && y < height, far = (metres: number) => distanceOf(metres, units)
  const put = (a: Pt, b: Pt, kind: typeof HOUSE, door = 0, ds = 0) => {
    const l = clipped(a, b, width, height)
    if (!l) return
    const c = [...l[0], ...l[1]].map(Math.round) as Wall['c']
    if (c[0] !== c[2] || c[1] !== c[3]) walls.push({ _id: idOf('wall', walls.length), c, ...kind, door, ds })
  }
  const holes = doors ? doorways(barriers) : new Map<string, [Pt, Pt][]>()
  barriers.solids.forEach((ring, r) => ring.forEach((a, i) => {
    let from = a
    for (const [p, q] of holes.get(`${r},${i}`) ?? []) { put(place(from), place(p), HOUSE); put(place(p), place(q), HOUSE, 1); from = q }
    put(place(from), place(ring[(i + 1) % ring.length]!), HOUSE)
  }))
  for (const l of barriers.fences) l.slice(1).forEach((b, i) => put(place(l[i]!), place(b), FENCE))
  // The gates of the picture stand open.
  for (const [a, b] of barriers.gates) put(place(a), place(b), GATE, 1, 1)

  const lit = lamps.map(l => ({ at: place([l.x, l.y]), power: l.power })).filter(l => inside(l.at)), still = lit.length > 80
  return {
    name, active: false, navigation: true, width, height, padding: 0, background: { src: picture }, thumb, backgroundColor: '#22282a',
    grid: { type: 1, size: board.pixels, color: '#0c1010', alpha: grid ? 0.35 : 0, distance: far(board.cell), units },
    tokenVision: true, fog: { exploration: true },
    // By day everything in sight is lit; in the dark only lamps and torches help.
    environment: { darknessLevel: Math.round(night * 85) / 100, globalLight: { enabled: true, darkness: { min: 0, max: 0.5 } } },
    walls,
    lights: lit.map(({ at, power }, i) => ({
      _id: idOf('light', i), x: Math.round(at[0]), y: Math.round(at[1]), walls: true, vision: false,
      config: { dim: far(9 * Math.sqrt(power)), bright: far(3.6 * Math.sqrt(power)), color: '#ff9d45', alpha: 0.35, angle: 360, luminosity: 0.5, attenuation: 0.6, animation: { type: still ? null : 'torch', speed: 2, intensity: 2 }, darkness: { min: 0.35, max: 1 } },
    })),
    notes: places.map(p => ({ ...p, at: place(p.at) })).filter(p => inside(p.at)).map(({ at, title, icon }, i) => ({
      _id: idOf('note', i), entryId: null, pageId: null, x: Math.round(at[0]), y: Math.round(at[1]), texture: { src: `icons/svg/${icon}.svg` }, iconSize: Math.max(32, Math.min(80, Math.round(board.pixels * 0.6))), text: title, fontSize: 28, textAnchor: 1, global: false,
    })),
    _stats: { coreVersion: VERSION },
  }
}

/** Doors on the outlines that are left once houses have grown together, by ring and side, in order along it. */
function doorways({ solids, doors }: Barriers): Map<string, [Pt, Pt][]> {
  const found = new Map<string, { t: number; half: number }[]>(), CELL = 12, near = new Map<string, [number, number][]>()
  solids.forEach((ring, r) => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!, n = Math.max(1, Math.ceil(dist(a, b) / CELL)), seen = new Set<string>()
    for (let k = 0; k <= n; k++) { const p = lerp(a, b, k / n); for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) seen.add(`${Math.floor(p[0] / CELL) + u},${Math.floor(p[1] / CELL) + v}`) }
    for (const key of seen) { const l = near.get(key); if (l) l.push([r, i]); else near.set(key, [[r, i]]) }
  }))
  for (const { at, out, width } of doors) {
    let best: { key: string; t: number; half: number } | null = null, close = 0.8
    for (const [r, i] of near.get(`${Math.floor(at[0] / CELL)},${Math.floor(at[1] / CELL)}`) ?? []) {
      const ring = solids[r]!, a = ring[i]!, b = ring[(i + 1) % ring.length]!, l = dist(a, b), half = Math.min(width, l) / 2
      if (l < 0.6 || dot(outward(a, b), out) < 0.8) continue
      const t = Math.max(half, Math.min(l - half, dot(sub(at, a), unit(sub(b, a))))), d = dist(at, lerp(a, b, t / l))
      if (d < close) { close = d; best = { key: `${r},${i}`, t, half } }
    }
    if (!best) continue
    const l = found.get(best.key) ?? [], { t, half } = best
    // Two doors in one place would lie on each other.
    if (l.every(o => Math.abs(o.t - t) >= o.half + half)) found.set(best.key, [...l, { t, half }])
  }
  return new Map([...found].map(([key, l]) => {
    const [r, i] = key.split(',').map(Number) as [number, number], ring = solids[r]!, a = ring[i]!, d = unit(sub(ring[(i + 1) % ring.length]!, a))
    return [key, l.sort((p, q) => p.t - q.t).map(({ t, half }): [Pt, Pt] => [add(a, scale(d, t - half)), add(a, scale(d, t + half))])]
  }))
}

/** The part of a line on the picture. */
export function clipped(a: Pt, b: Pt, w: number, h: number): [Pt, Pt] | null {
  let from = 0, to = 1
  const d = sub(b, a)
  for (const [p, q] of [[-d[0], a[0]], [d[0], w - a[0]], [-d[1], a[1]], [d[1], h - a[1]]] as const) {
    if (p === 0) { if (q < 0) return null } else if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p)
  }
  return from < to ? [lerp(a, b, from), lerp(a, b, to)] : null
}

const ICONS: Partial<Record<Kind, string>> = {
  smithy: 'combat', carpenter: 'hanging-sign', pottery: 'hanging-sign', weaver: 'hanging-sign', tannery: 'hanging-sign', brewery: 'barrel', mill: 'windmill', bakery: 'hanging-sign', butcher: 'bones', grocer: 'item-bag', tailor: 'hanging-sign', apothecary: 'poison',
  townhall: 'city', hospital: 'heal', school: 'book', watch: 'shield', stable: 'pawprint', warehouse: 'chest', bathhouse: 'waterfall', tavern: 'tankard', church: 'temple', cathedral: 'temple', castle: 'castle',
}
/** Icons that every Foundry has; ordinary houses get none. */
export const iconOf = (kind: Kind): string | null => ICONS[kind] ?? null

const LATIN: Record<string, string> = { ł: 'l', ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }
/** A name for files that no server stumbles over. */
export const fileName = (name: string): string => [...name.toLowerCase()].map(c => LATIN[c] ?? c).join('').normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'city'

export const guideOf = (folder: string, scene: string): string => tr('How to import the scene into Foundry VTT (versions 12–14)\n\n1. Unpack the archive.\n2. Copy the folder “{0}” into the Data folder of your Foundry.\n   On Windows it is usually %localappdata%\\FoundryVTT\\Data.\n   If Foundry runs on a server, make the folder “{1}” in its file browser and upload the pictures there.\n3. In Foundry open the Scenes tab and create an empty scene.\n4. Right-click it, choose “Import Data” and pick the file “{2}”.\n\nWalls, doors, lamps and notes will be in their places.\nHouses hide what is behind them, but their roofs are visible. The city gates are open, the doors of houses are closed.\nLamps burn when the darkness of the scene is above 0.35.\n', folder, folder, scene).replace(/\n/g, '\r\n')
