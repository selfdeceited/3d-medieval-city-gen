import { buildCity, patchCity, type Built } from '../build/index.ts'
import { doorEdge } from '../build/buildings/house.ts'
import { tidy } from '../build/buildings/plan.ts'
import { paintGround } from '../build/environment/paint.ts'
import type { City } from '../core/city.ts'
import { linear } from '../core/colour.ts'
import { dist, lerp, outward } from '../core/geom.ts'
import { prepareGround, type GroundGrid } from '../core/ground.ts'
import { interpret } from '../core/interpret.ts'
import type { MeshPart } from '../core/mesh.ts'
import type { StyleOptions } from '../core/options.ts'
import { CityFormatError, parseCityText } from '../core/parse.ts'
import type { StreetMask } from '../core/streets.ts'
import type { GroundRequest, GroundResponse } from './ground.worker.ts'
import type { GroundMaps, Request, Response } from './protocol.ts'

const TOWN_MAP = 4096
const WHOLE_MAP = 2048
const TOWN_MASK = 2048
const WHOLE_MASK = 1024
let first: Ask, second: Ask, tiles: Promise<Uint8Array>
let current: { city: City; grid: GroundGrid; last: Built | null; masks: Promise<[StreetMask, StreetMask]> } | null = null
const send = (r: Response, transfer: Transferable[] = []) => self.postMessage(r, { transfer })

self.onmessage = async (e: MessageEvent<Request>) => {
  const m = e.data
  try {
    if (m.type === 'helpers') { [first, second] = m.ports.map(helper) as [Ask, Ask]; tiles = second<Uint8Array>({ type: 'tiles' }) }
    else if (m.type === 'load') load(m.id, m.name, m.text)
    else await build(m)
  } catch (error) {
    if (!(error instanceof CityFormatError)) console.error(error)
    if (m.type !== 'helpers') send({ type: 'failed', id: m.id, message: error instanceof CityFormatError ? error.message : `Не удалось построить город: ${(error as Error).message}` })
  }
}

function load(id: number, name: string, text: string): void {
  const city = interpret(parseCityText(text, name)), grid = prepareGround(city)
  // The grid is rounded up to whole cells; paint and plant right up to its edge.
  city.extent = { minX: grid.x0, minY: grid.y0, maxX: grid.x0 + (grid.nx - 1) * grid.cell, maxY: grid.y0 + (grid.ny - 1) * grid.cell }
  // Assigned only after everything succeeded, so a bad file leaves the previous city usable.
  current = { city, grid, last: null, masks: masksOf(city, grid) }
  const reach = city.houses.map(h => dist(h.centre, city.centre)).sort((a, b) => a - b)
  const { shore: _, ...shape } = grid
  send({
    type: 'loaded', id, grid: shape,
    info: {
      name, buildings: city.houses.length, districts: city.districts.map(d => d.name), extent: city.extent,
      centre: city.centre, radius: reach[Math.floor(reach.length * 0.95)]! + 20, roadWidth: city.roadWidth,
      plots: city.houses.map(h => {
        const { ring, edges } = tidy(h.ring, h.edges), k = Math.max(0, doorEdge(ring, edges)), a = ring[k]!, b = ring[(k + 1) % ring.length]!
        return { ring: h.ring, centre: h.centre, door: lerp(a, b, 0.5), front: outward(a, b), district: h.district, role: h.role }
      }),
    },
  })
}

/** Colours for the scene, and the buffers to hand over. */
function ship(parts: MeshPart[]): Transferable[] {
  for (const p of parts) if (p.colours instanceof Uint8Array) p.colours = linear(p.colours)
  return parts.flatMap(p => [p.positions.buffer, p.normals.buffer, p.uvs.buffer, p.colours.buffer, p.indices.buffer])
}

async function build({ id, options, edits, paint, fresh, tiled }: Extract<Request, { type: 'build' }>): Promise<void> {
  if (!current) throw new Error('город ещё не загружен')
  const start = performance.now(), { city, grid, last, masks } = current
  const patch = last && !paint && !fresh ? patchCity(city, last, options, edits) : null
  if (patch) {
    current.last = patch.built
    const transfer = ship(patch.houses)
    send({ type: 'patched', id, cells: patch.cells, houses: patch.houses, facts: patch.facts, ms: performance.now() - start }, transfer)
    return
  }
  const { houses, parts, trees, facts, built } = buildCity(city, grid, options, edits), maps = paint ? paintMaps(city, grid, options) : null
  current.last = built
  // The ground stays here for later edits, so the scene gets a copy.
  const heights = built.ground.heights.slice(), transfer: Transferable[] = [heights.buffer, ...trees.map(t => t.data.buffer), ...ship(houses), ...ship(parts)]
  if (maps) transfer.push(maps.town, maps.all)
  const pair = fresh ? await masks : null
  const roads = pair && { tiles: tiled ? null : await tiles, town: pair[0], all: pair[1] }
  send({ type: 'built', id, meshes: { houses, parts, trees }, heights, maps, roads, facts, ms: performance.now() - start }, transfer)
}

type Ask = <T extends GroundResponse>(m: GroundRequest) => Promise<T>
/** A helper thread that answers one request after another. */
function helper(port: MessagePort): Ask {
  const waiting: { resolve: (r: never) => void; reject: (e: Error) => void }[] = []
  port.onmessage = (e: MessageEvent<GroundResponse>) => { const w = waiting.shift(); if ('error' in e.data) w?.reject(new Error(e.data.error)); else w?.resolve(e.data as never) }
  return m => {
    const answer = new Promise<never>((resolve, reject) => { waiting.push({ resolve, reject }) })
    // Whoever needs the answer handles the error; a city dropped meanwhile does not.
    answer.catch(() => {})
    port.postMessage(m)
    return answer
  }
}

function masksOf(city: City, { x0, y0, cell, nx, ny, town: [i0, j0, i1, j1] }: GroundGrid): Promise<[StreetMask, StreetMask]> {
  const { roads, buildings, circuits, walls, greens, squares } = city, source = { roads, buildings, circuits, walls, greens, squares }
  const both = Promise.all([
    first<StreetMask>({ type: 'mask', city: source, box: { x0: x0 + i0 * cell, y0: y0 + j0 * cell, w: (i1 - i0) * cell, h: (j1 - j0) * cell }, most: TOWN_MASK }),
    second<StreetMask>({ type: 'mask', city: source, box: { x0, y0, w: (nx - 1) * cell, h: (ny - 1) * cell }, most: WHOLE_MASK }),
  ])
  both.catch(() => {})
  return both
}

function paintMaps(city: City, grid: GroundGrid, options: StyleOptions): GroundMaps {
  // Boxes follow the grid, so the maps meet exactly at cell borders.
  const { x0, y0, cell, nx, ny, town: [i0, j0, i1, j1] } = grid
  const paint = (a: number, b: number, c: number, d: number, size: number): ImageBitmap => {
    const w = (c - a) * cell, h = (d - b) * cell, k = size / Math.max(w, h)
    const canvas = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)), ctx = canvas.getContext('2d', { alpha: false })!
    ctx.setTransform(k, 0, 0, -k, -(x0 + a * cell) * k, (y0 + d * cell) * k)
    paintGround(ctx, city, options, 1 / k)
    return canvas.transferToImageBitmap()
  }
  return { town: paint(i0, j0, i1, j1, TOWN_MAP), all: paint(0, 0, nx - 1, ny - 1, WHOLE_MAP) }
}
