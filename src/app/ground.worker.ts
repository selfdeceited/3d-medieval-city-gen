import { paintGround } from '../build/environment/paint.ts'
import { pavementTiles } from '../build/environment/pavement.ts'
import type { City } from '../core/city.ts'
import type { GroundGrid } from '../core/ground.ts'
import type { StyleOptions } from '../core/options.ts'
import { streetMask, type MaskBox, type StreetMask, type StreetSource } from '../core/streets.ts'
import type { GroundMaps } from './protocol.ts'

const TOWN_MAP = 4096
const WHOLE_MAP = 2048
/** What the painter needs of the grid. */
export type Frame = Pick<GroundGrid, 'x0' | 'y0' | 'cell' | 'nx' | 'ny' | 'town'>
/** Slow ground work that can run beside the building of houses. Answers come in the order of the requests. */
export type GroundRequest = { type: 'tiles' } | { type: 'mask'; city: StreetSource; box: MaskBox; most: number } | { type: 'paint'; city: City; grid: Frame; options: StyleOptions }
export type GroundResponse = Uint8Array | GroundMaps | StreetMask | { error: string }

/** The first message brings the port to the build worker; all work comes through it. */
self.onmessage = (first: MessageEvent<MessagePort>) => {
  const port = first.data
  const reply = (r: GroundResponse, transfer: Transferable[] = []) => port.postMessage(r, transfer)
  port.onmessage = (e: MessageEvent<GroundRequest>) => {
    const m = e.data
    try {
      if (m.type === 'tiles') { const t = pavementTiles(); reply(t, [t.buffer]) }
      else if (m.type === 'paint') { const maps = paintMaps(m.city, m.grid, m.options); reply(maps, [maps.town, maps.all]) }
      else { const s = streetMask(m.city, m.box, m.most); reply(s, [s.zones.buffer, s.around.buffer, ...(s.grounds ? [s.grounds.buffer] : []), ...(s.owners ? [s.owners.ids.buffer] : [])]) }
    } catch (error) { reply({ error: (error as Error).message }) }
  }
}

function paintMaps(city: City, grid: Frame, options: StyleOptions): GroundMaps {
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
