import { inflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { clipped, distanceOf, fileName, foundryScene, guideOf, type Barriers, type TableScene } from '../../src/core/foundry.ts'
import type { Pt } from '../../src/core/geom.ts'
import { crc32, zip } from '../../src/core/zip.ts'

const HOUSE: Pt[] = [[-6, -3], [6, -3], [6, 3], [-6, 3]]
const none: Barriers = { solids: [], doors: [], gates: [], fences: [] }
const scene = (part: Partial<Barriers> = {}, more: Partial<TableScene> = {}) => foundryScene({
  name: 'Проба', board: { at: [0, 0], turn: 0, cell: 1.5, pixels: 60, cols: 20, rows: 10 }, units: 'ft', grid: true, picture: 'city3d/a.webp', thumb: 'city3d/a-small.webp', night: 0,
  barriers: { ...none, ...part }, doors: true, lamps: [], places: [], ...more,
})
const ends = (w: { c: number[] }) => [[w.c[0], w.c[1]], [w.c[2], w.c[3]]]

describe('a scene of Foundry', () => {
  it('has the size of the picture and its cells', () => {
    const s = scene()
    expect([s.width, s.height, s.padding]).toEqual([1200, 600, 0])
    expect(s.grid).toMatchObject({ type: 1, size: 60, distance: 5, units: 'ft' })
    expect(s.background).toEqual({ src: 'city3d/a.webp' })
    expect([distanceOf(1.5, 'ft'), distanceOf(3, 'ft'), distanceOf(1.5, 'm'), distanceOf(10, 'ft')]).toEqual([5, 10, 1.5, 33.33])
  })
  it('puts walls where the picture has the house, in whole pixels', () => {
    // 40 pixels a metre; the middle of the board is at 600, 300 and north is up.
    const s = scene({ solids: [HOUSE] })
    expect(s.walls.map(w => w.c)).toEqual([[360, 420, 840, 420], [840, 420, 840, 180], [840, 180, 360, 180], [360, 180, 360, 420]])
    expect(s.walls.every(w => w.move === 20 && w.sight === 10 && w.door === 0)).toBe(true)
    const turned = scene({ solids: [HOUSE] }, { board: { at: [2, 1], turn: 90, cell: 1.5, pixels: 60, cols: 20, rows: 20 } })
    expect(turned.walls.flatMap(w => w.c).every(Number.isInteger)).toBe(true)
    // A quarter turn: east of the map is down on the picture, or up; the long wall now stands upright.
    expect(turned.walls[0]!.c[0]).toBe(turned.walls[0]!.c[2])
    expect(Math.abs(turned.walls[0]!.c[1] - turned.walls[0]!.c[3])).toBe(480)
  })
  it('cuts a door into the wall that faces the street', () => {
    const door = { at: [2, -3] as Pt, out: [0, -1] as Pt, width: 1 }, s = scene({ solids: [HOUSE], doors: [door] }), doors = s.walls.filter(w => w.door)
    expect(doors.map(w => [w.c, w.ds])).toEqual([[[660, 420, 700, 420], 0]])
    // The outline is still whole: every end meets another one.
    const all = s.walls.flatMap(ends).map(String)
    expect(all.every(e => all.filter(o => o === e).length === 2)).toBe(true)
    expect(scene({ solids: [HOUSE], doors: [door] }, { doors: false }).walls).toHaveLength(4)
  })
  it('leaves out doors inside a row of houses, doubles and those of walls that look elsewhere', () => {
    const at = (p: Pt, out: Pt) => ({ at: p, out, width: 1 })
    expect(scene({ solids: [HOUSE], doors: [at([0, 0], [0, -1]), at([2, -3], [0, 1])] }).walls.some(w => w.door)).toBe(false)
    expect(scene({ solids: [HOUSE], doors: [at([2, -3], [0, -1]), at([2.4, -3], [0, -1]), at([-3, -3], [0, -1])] }).walls.filter(w => w.door)).toHaveLength(2)
  })
  it('keeps a door at a corner inside its wall', () => {
    const [d] = scene({ solids: [HOUSE], doors: [{ at: [5.9, -3], out: [0, -1], width: 1 }] }).walls.filter(w => w.door)
    expect(d!.c).toEqual([800, 420, 840, 420])
  })
  it('opens the gates and lets people look over fences', () => {
    const s = scene({ gates: [[[0, -2], [0, 2]]], fences: [[[-5, 4], [0, 4], [5, 4]]] }), [a, b, gate] = s.walls
    expect([a!, b!].every(w => w.move === 20 && w.sight === 0 && w.light === 0)).toBe(true)
    expect(gate).toMatchObject({ door: 1, ds: 1, sight: 20, c: [600, 380, 600, 220] })
  })
  it('drops what lies outside and cuts what crosses the edge', () => {
    expect(clipped([-10, 5], [10, 5], 100, 50)).toEqual([[0, 5], [10, 5]])
    expect(clipped([-10, -5], [-1, 60], 100, 50)).toBeNull()
    expect(scene({ solids: [HOUSE.map(([x, y]): Pt => [x + 60, y])] }).walls).toEqual([])
    const s = scene({ solids: [HOUSE.map(([x, y]): Pt => [x + 14, y])] })
    expect(s.walls.flatMap(w => w.c).every((v, i) => v >= 0 && v <= (i % 2 ? 600 : 1200))).toBe(true)
    expect(s.walls).toHaveLength(3)
  })
  it('lights lamps in the dark only and marks places', () => {
    const s = scene({}, { night: 1, lamps: [{ x: 1, y: 1, power: 1 }, { x: 99, y: 0, power: 1 }], places: [{ at: [0, 0], title: 'Таверна', icon: 'tankard' }, { at: [0, 80], title: 'Далеко', icon: 'house' }] })
    expect(s.lights).toHaveLength(1)
    expect(s.lights[0]).toMatchObject({ x: 640, y: 260, config: { dim: 30, bright: 12, darkness: { min: 0.35 } } })
    expect(s.environment).toMatchObject({ darknessLevel: 0.85 })
    expect(s.notes).toEqual([expect.objectContaining({ text: 'Таверна', x: 600, y: 300, texture: { src: 'icons/svg/tankard.svg' } })])
  })
  it('gives every part an id that Foundry takes', () => {
    const s = scene({ solids: [HOUSE] }), ids = s.walls.map(w => w._id)
    expect(ids.every(i => /^[a-zA-Z0-9]{16}$/.test(i)) && new Set(ids).size === ids.length).toBe(true)
  })
  it('names files so that any server finds them', () => {
    expect([fileName('Речной брод'), fileName('Dol Amroth!'), fileName('東京')]).toEqual(['rechnoy-brod', 'dol-amroth', 'city'])
    expect(guideOf('city3d', 'a.json')).toContain('a.json')
  })
})

describe('an archive', () => {
  it('gives back what went in', async () => {
    const files = [{ name: 'папка/текст.txt', data: new TextEncoder().encode('стена '.repeat(400)) }, { name: 'a.bin', data: Uint8Array.from({ length: 300 }, (_, i) => (i * 7919) % 251) }]
    const b = new Uint8Array(await (await zip(files)).arrayBuffer()), v = new DataView(b.buffer), end = b.length - 22, out: [string, Uint8Array][] = []
    expect(v.getUint32(end, true)).toBe(0x06054b50)
    for (let i = 0, at = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
      const long = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true), size = v.getUint32(at + 20, true), start = from + 30 + v.getUint16(from + 26, true), body = b.slice(start, start + size)
      const data = v.getUint16(at + 10, true) ? new Uint8Array(inflateRawSync(body)) : body
      expect(v.getUint32(at + 16, true)).toBe(crc32(data))
      out.push([new TextDecoder().decode(b.slice(at + 46, at + 46 + long)), data])
      at += 46 + long
    }
    expect(out).toEqual(files.map(f => [f.name, f.data]))
    expect(b.length).toBeLessThan(1000)
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
})
