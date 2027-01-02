import { tr } from '../core/lang.ts'
import { fileName, foundryScene, guideOf, iconOf, type Place, type Units } from '../core/foundry.ts'
import { dist, lerp, type Pt } from '../core/geom.ts'
import { titleOf, type HallForm } from '../core/halls.ts'
import { across, districtTitle, under, type Board } from '../core/table.ts'
import { KINDS } from '../core/trades.ts'
import { crc32, zip } from '../core/zip.ts'
import type { Engine } from './engine.ts'
import type { Look } from './graphics.ts'
import type { CityScene } from './scene.ts'

export interface FoundryWish { board: Board; look: Look; units: Units; grid: boolean; doors: boolean; lamps: boolean; places: boolean }

/** Folder of the pictures inside the data folder of Foundry. */
const FOLDER = 'city3d'
/** More walls than this make Foundry slow on usual machines. */
const MANY = 6000

const HALL_ICONS: Partial<Record<HallForm, string>> = { inn: 'tankard', barracks: 'sword', arsenal: 'sword', market: 'coins', guild: 'hanging-sign', customs: 'coins', granary: 'barrel', keep: 'castle', lighthouse: 'tower', arena: 'sword', dome: 'temple', round: 'city', temple: 'temple', abbey: 'temple', leper: 'heal', manor: 'house', townhall: 'city' }

export async function packScene(scene: CityScene, engine: Engine, { board, look, units, grid, doors, lamps, places }: FoundryWish): Promise<{ file: Blob; told: string }> {
  // Another part of the same city gets another name, or its picture would take the place of this one.
  const { cols, rows, cell, pixels } = board, w = cols * cell, h = rows * cell, info = engine.info!
  const barriers = await engine.barriers(([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([x, y]) => under(board, [(x * w) / 2, (y * h) / 2])))
  const canvas = await scene.tablePicture({ at: board.at, turn: board.turn, w, h, fine: pixels / cell, look, day: true }), small = new OffscreenCanvas(300, 200), k = Math.max(300 / canvas.width, 200 / canvas.height)
  small.getContext('2d')!.drawImage(canvas, 150 - (canvas.width * k) / 2, 100 - (canvas.height * k) / 2, canvas.width * k, canvas.height * k)
  // A browser that cannot write WebP gives PNG instead.
  const [picture, thumb] = await Promise.all([canvas.convertToBlob({ type: 'image/webp', quality: 0.88 }), small.convertToBlob({ type: 'image/webp', quality: 0.8 })])
  const name = `${fileName(info.name)}-${cols}x${rows}-${crc32(new TextEncoder().encode(JSON.stringify(board))).toString(36).slice(0, 4)}`, end = picture.type === 'image/webp' ? 'webp' : 'png', path = (tail: string) => `${FOLDER}/${name}${tail}.${end}`
  const made = foundryScene({ name: info.name, board, units, grid, picture: path(''), thumb: path('-small'), night: scene.dark, barriers, doors, lamps: lamps ? scene.lights : [], places: places ? [...placesOf(engine), ...namesOn(engine, board)] : [] })
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer()), text = (s: string) => new TextEncoder().encode(s)
  const file = await zip([{ name: path(''), data: await bytes(picture) }, { name: path('-small'), data: await bytes(thumb) }, { name: `${name}.json`, data: text(JSON.stringify(made)) }, { name: tr('How to import.txt'), data: text('\ufeff' + guideOf(FOLDER, `${name}.json`)) }])
  const gates = made.walls.filter(v => v.door).length, n = made.walls.length
  return { file, told: tr('Walls {0}, doors {1}, lamps {2}, notes {3}.{4}', n, gates, made.lights.length, made.notes.length, n > MANY ? tr(' That is a lot of walls, Foundry may slow down: a smaller board is better.') : '') }
}

/** Everything but homes gets a pin with its name. */
function placesOf({ facts, info }: Engine): Place[] {
  const trades = [...facts].flatMap(([id, f]): Place[] => { const icon = f.ruin ? undefined : iconOf(f.kind), plot = info!.plots[id]; return icon && plot && !plot.gone ? [{ at: plot.centre, title: f.model?.title ?? KINDS[f.kind].title, icon }] : [] })
  const middle = (r: readonly (readonly [number, number])[]) => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length] as const
  return [...trades, ...info!.halls.map(({ ring, form, name }): Place => ({ at: middle(ring), title: name ?? titleOf(form), icon: HALL_ICONS[form] ?? 'castle' }))]
}

/** Named streets and quarters that the board shows, each with one pin in the middle of what can be seen of it. */
function namesOn({ info }: Engine, board: Board): Place[] {
  const { districts, plots, streets } = info!, w = (board.cols * board.cell) / 2, h = (board.rows * board.cell) / 2, seen = (p: Pt) => { const [x, y] = across(board, p); return Math.abs(x) < w && Math.abs(y) < h }
  const ways = streets.flatMap((s): Place[] => { const pts = walked(s.pts, 4).filter(seen); return pts.length * 4 >= 24 ? [{ at: pts[pts.length >> 1]!, title: s.name, icon: 'direction' }] : [] })
  const quarters = districts.flatMap((d, i): Place[] => {
    const own = plots.filter(p => p.district === i && !p.gone && seen(p.centre))
    if (own.length < 6) return []
    const middle: Pt = [own.reduce((s, p) => s + p.centre[0], 0) / own.length, own.reduce((s, p) => s + p.centre[1], 0) / own.length]
    // Beside a door and not on a roof, where the pins of the trades are.
    return [{ at: own.reduce((a, b) => (dist(b.door, middle) < dist(a.door, middle) ? b : a)).door, title: districtTitle(d.name), icon: 'village' }]
  })
  const icons = { gate: 'door-exit', square: 'city', land: 'mountain' } as const, own = info!.labels.filter(l => seen(l.at)).map((l): Place => ({ at: l.at, title: l.name, icon: icons[l.of] }))
  return [...quarters, ...own, ...ways]
}
function walked(l: readonly Pt[], step: number): Pt[] {
  return l.flatMap((q, i) => { const p = l[i - 1]; if (!p) return [q]; const n = Math.max(1, Math.round(dist(p, q) / step)); return Array.from({ length: n }, (_, k) => lerp(p, q, (k + 1) / n)) })
}
