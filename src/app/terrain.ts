import * as THREE from 'three'
import { BED_LEVEL } from '../core/ground.ts'
import { pointInRing } from '../core/geom.ts'
import { Cuts, type Reach } from '../core/cuts.ts'
import type { Quarry } from '../core/quarry.ts'
import type { Pool } from '../core/land.ts'
import type { Pavement } from './pavement.ts'
import type { Shape } from './scene.ts'
import { surface } from './textures.ts'

const BASE = BED_LEVEL - 9
let grain: ReturnType<typeof surface> | null = null

/** The world is a slab: painted surface, cut sides showing soil, and a water sheet. */
export class Terrain {
  readonly group = new THREE.Group()
  private readonly shape: Shape
  private readonly heights: Float32Array
  private readonly town: THREE.MeshStandardMaterial
  private readonly around: THREE.MeshStandardMaterial
  private readonly water: THREE.Mesh[]
  private readonly edge: [number, number, number][] = []
  private readonly pools: readonly Pool[]
  /** Ditches, finer than the grid of the ground. */
  readonly cuts: Cuts | null
  private level = NaN

  constructor(shape: Shape, heights: Float32Array, pavement: Pavement, water: THREE.Material, pools: readonly Pool[], reaches: readonly Reach[] = [], quarries: readonly Quarry[] = []) {
    this.shape = shape
    this.pools = pools
    this.heights = heights
    this.cuts = reaches.length || quarries.length ? new Cuts(shape, reaches, quarries, (x, y) => this.bare(x, y)) : null
    grain ??= surface('soil')
    const { x0, y0, cell, nx, ny, town: t } = shape, normals = surfaceNormals(heights, nx, ny, cell)
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.receiveShadow = true
      mesh.castShadow = m !== water
      this.group.add(mesh)
      return mesh
    }
    this.town = pavement.material('town')
    this.around = pavement.material('all')
    const { cuts } = this, height = (x: number, y: number) => this.height(x, y)
    add(patch(shape, heights, normals, t, undefined, cuts?.marks), this.town)
    if (t[0] > 0 || t[1] > 0 || t[2] < nx - 1 || t[3] < ny - 1) add(patch(shape, heights, normals, [0, 0, nx - 1, ny - 1], t, cuts?.marks), this.around)
    if (cuts) for (const inner of [true, false]) { const g = dug(shape, cuts, height, k => { const i = k % nx, j = Math.floor(k / nx); return (i >= t[0] && i < t[2] && j >= t[1] && j < t[3]) === inner }, inner ? t : [0, 0, nx - 1, ny - 1]); if (g) add(g, inner ? this.town : this.around) }

    const { edge } = this, push = (i: number, j: number) => edge.push([x0 + i * cell, y0 + j * cell, heights[j * nx + i]!])
    for (let i = 0; i < nx; i++) push(i, 0)
    for (let j = 1; j < ny; j++) push(nx - 1, j)
    for (let i = nx - 2; i >= 0; i--) push(i, ny - 1)
    for (let j = ny - 2; j >= 0; j--) push(0, j)
    add(strip(edge.map(p => [...p, BASE])), new THREE.MeshStandardMaterial({ color: '#7a6248', roughness: 1, map: grain.map }))
    const w = (nx - 1) * cell, h = (ny - 1) * cell
    const sheet = add(new THREE.PlaneGeometry(w, h), water)
    sheet.position.set(x0 + w / 2, y0 + h / 2, 0)
    this.water = [sheet, add(new THREE.BufferGeometry(), water), ...(pools.length ? [add(ponds(shape, pools), water)] : []), ...(reaches.some(r => r.water !== null) ? [add(moats(reaches), water)] : [])]
  }

  /** The whole slab on the map: its corner and its size. */
  get box(): readonly [number, number, number, number] { const { x0, y0, cell, nx, ny } = this.shape; return [x0, y0, (nx - 1) * cell, (ny - 1) * cell] }

  /** Raises or lowers the water. */
  flood(level: number): void {
    if (Math.abs(level - this.level) < 0.004) return
    this.level = level
    const [sheet, side] = this.water as [THREE.Mesh, THREE.Mesh]
    sheet.position.z = level
    side.geometry.dispose()
    side.geometry = strip(this.edge.map(([x, y, z]) => [x, y, level, Math.min(z, level)]))
  }

  /** Everything but the ground itself is left out of reflections. */
  set mirrored(on: boolean) { for (const m of this.water) m.visible = !on }

  /** True when a restyle left the land as it was, so only the paint changes. */
  matches(shape: Shape, heights: Float32Array): boolean {
    return shape === this.shape && heights.length === this.heights.length && heights.every((h, i) => h === this.heights[i])
  }

  /** True in the water of a pond. */
  pond(x: number, y: number): boolean { return this.pools.some(o => this.height(x, y) < o.z - 0.25 && pointInRing([x, y], o.ring)) }

  /** Height of the water in a ditch; -Infinity where there is none. */
  still(x: number, y: number): number { const { cuts } = this, k = cuts ? this.cell(x, y) : 0; return cuts?.marks[k] ? cuts.water(k, x, y) ?? -Infinity : -Infinity }
  private cell(x: number, y: number): number { const { x0, y0, cell, nx, ny } = this.shape; return Math.floor(Math.max(0, Math.min(ny - 1.001, (y - y0) / cell))) * nx + Math.floor(Math.max(0, Math.min(nx - 1.001, (x - x0) / cell))) }

  /** Surface height at a map point. */
  height(x: number, y: number): number {
    const z = this.bare(x, y), k = this.cuts ? this.cell(x, y) : 0
    return this.cuts?.marks[k] ? this.cuts.floor(k, x, y, z) : z
  }
  /** The land before anybody dug in it. */
  private bare(x: number, y: number): number {
    const { x0, y0, cell, nx, ny } = this.shape, u = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)), v = Math.max(0, Math.min(ny - 1.001, (y - y0) / cell))
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * nx + i, h = this.heights
    const a = h[k]!, b = h[k + 1]!, c = h[k + nx]!, d = h[k + nx + 1]!
    // The same diagonal split as in the mesh and in core/ground.ts.
    return s >= t ? a + (b - a) * s + (d - b) * t : a + (d - c) * s + (c - a) * t
  }

  /** Where the land rises as seen from a point: direction on the map, how far its highest part is above that point, and the greatest difference in height. */
  rise(x: number, y: number): { dir: readonly [number, number]; above: number; height: number } {
    const { x0, y0, cell, nx, ny } = this.shape, h = this.heights, base = this.height(x, y)
    let u = 0, v = 0, top = base, low = base
    for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) {
      const z = h[j * nx + i]!, a = x0 + i * cell - x, b = y0 + j * cell - y, l = Math.hypot(a, b) + 1
      if (z > base) { u += ((z - base) ** 2 * a) / l; v += ((z - base) ** 2 * b) / l }
      top = Math.max(top, z)
      low = Math.min(low, Math.max(0, z))
    }
    const l = Math.hypot(u, v) || 1
    return { dir: [u / l, v / l], above: top - base, height: Math.max(top - base, base - low) }
  }

  contains(x: number, y: number, margin: number): boolean {
    const { x0, y0, cell, nx, ny } = this.shape
    return x > x0 + margin && y > y0 + margin && x < x0 + (nx - 1) * cell - margin && y < y0 + (ny - 1) * cell - margin
  }

  paint(maps: { town: THREE.Texture; all: THREE.Texture }): void {
    this.town.map = maps.town
    this.around.map = maps.all
  }

  /** Its meshes by what they are, for a file; `side` is the cut edge of the slab. */
  get parts(): { mesh: THREE.Mesh; part: 'town' | 'all' | 'side' | 'water' }[] { return (this.group.children as THREE.Mesh[]).map(mesh => ({ mesh, part: this.water.includes(mesh) ? 'water' : mesh.material === this.town ? 'town' : mesh.material === this.around ? 'all' : 'side' })) }

  get materials(): THREE.Material[] { return [this.town, this.around] }

  dispose(): void {
    this.group.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (!this.water.includes(o)) (o.material as THREE.Material).dispose() } })
  }
}

function patch({ x0, y0, cell, nx }: Shape, heights: Float32Array, normals: Float32Array, [i0, j0, i1, j1]: Shape['town'], hole?: Shape['town'], marks?: Uint8Array): THREE.BufferGeometry {
  const w = i1 - i0 + 1, h = j1 - j0 + 1
  const positions = new Float32Array(w * h * 3), normal = new Float32Array(w * h * 3), uvs = new Float32Array(w * h * 2), indices = new Uint32Array((w - 1) * (h - 1) * 6)
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const s = (j + j0) * nx + i + i0
    positions[k * 3] = x0 + (i + i0) * cell; positions[k * 3 + 1] = y0 + (j + j0) * cell; positions[k * 3 + 2] = heights[s]!
    for (let c = 0; c < 3; c++) normal[k * 3 + c] = normals[s * 3 + c]!
    uvs[k * 2] = i / (w - 1); uvs[k * 2 + 1] = 1 - j / (h - 1)
  }
  let n = 0
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    if (hole && i >= hole[0] && i < hole[2] && j >= hole[1] && j < hole[3]) continue
    if (marks?.[(j + j0) * nx + i + i0]) continue
    const a = j * w + i
    // Same a-d diagonal as Ground.height.
    indices[n++] = a; indices[n++] = a + 1; indices[n++] = a + w + 1
    indices[n++] = a; indices[n++] = a + w + 1; indices[n++] = a + w
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  g.setIndex(new THREE.BufferAttribute(indices.slice(0, n), 1))
  return g
}

/** The cells with ditches, cut into squares of about a metre. Their edges lie on those of the grid, so nothing gapes. */
function dug({ x0, y0, cell, nx }: Shape, { marks }: Cuts, height: (x: number, y: number) => number, own: (k: number) => boolean, [i0, j0, i1, j1]: Shape['town']): THREE.BufferGeometry | null {
  const n = Math.max(2, Math.ceil(cell / 0.95)), w = n + 1, at: number[] = [], normals: number[] = [], uvs: number[] = [], index: number[] = [], e = cell / n
  marks.forEach((on, k) => {
    if (!on || !own(k)) return
    const x1 = x0 + (k % nx) * cell, y1 = y0 + Math.floor(k / nx) * cell, first = at.length / 3
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      // Just inside the cell, so that the point is counted to it.
      const x = x1 + i * e, y = y1 + j * e, u = Math.min(x, x1 + cell - 1e-4), v = Math.min(y, y1 + cell - 1e-4), a = height(x - 0.5, y) - height(x + 0.5, y), b = height(x, y - 0.5) - height(x, y + 0.5), l = Math.hypot(a, b, 1)
      at.push(x, y, height(u, v)); normals.push(a / l, b / l, 1 / l); uvs.push((x - x0 - i0 * cell) / ((i1 - i0) * cell), 1 - (y - y0 - j0 * cell) / ((j1 - j0) * cell))
      if (i < n && j < n) { const q = first + j * w + i; index.push(q, q + 1, q + w + 1, q, q + w + 1, q + w) }
    }
  })
  if (!index.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  return g
}

/** Water along the ditches, a level strip for each piece; the banks hide its edges. */
function moats(reaches: readonly Reach[]): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = []
  for (const { pts, half, water, dams } of reaches) {
    if (water === null) continue
    const first = at.length / 3, last = pts.length - 1
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(last, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, on = i === 0 && !dams[0] ? -half : i === last && !dams[1] ? half : 0
      for (const s of [1, -1]) at.push(p[0] + x * on - y * half * s, p[1] + y * on + x * half * s, water)
      if (i) { const k = first + i * 2; index.push(k - 1, k + 1, k, k - 1, k, k - 2) }
    })
  }
  const g = new THREE.BufferGeometry(), n = at.length / 3
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
  g.setAttribute('still', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1))
  g.setIndex(index)
  return g
}

/** Level sheets over the cells of the ponds; the banks hide what lies beyond the shore. */
function ponds({ x0, y0, cell, nx }: Shape, pools: readonly Pool[]): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = []
  for (const { z, cells } of pools) for (const k of cells) {
    const x = x0 + (k % nx) * cell, y = y0 + Math.floor(k / nx) * cell, n = at.length / 3
    at.push(x, y, z, x + cell, y, z, x + cell, y + cell, z, x, y + cell, z)
    index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const g = new THREE.BufferGeometry(), n = at.length / 3
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
  g.setAttribute('still', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1))
  g.setIndex(index)
  return g
}

function surfaceNormals(h: Float32Array, nx: number, ny: number, cell: number): Float32Array {
  const out = new Float32Array(h.length * 3)
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
    const l = i ? k - 1 : k, r = i < nx - 1 ? k + 1 : k, d = j ? k - nx : k, u = j < ny - 1 ? k + nx : k
    const x = (h[l]! - h[r]!) / ((r - l) * cell), y = (h[d]! - h[u]!) / (((u - d) / nx) * cell), n = Math.hypot(x, y, 1)
    out[k * 3] = x / n; out[k * 3 + 1] = y / n; out[k * 3 + 2] = 1 / n
  }
  return out
}

/** Vertical band along a counter-clockwise outline; each point is [x, y, top, bottom]. */
function strip(points: number[][]): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = []
  let run = 0
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay, at, ab] = points[i] as [number, number, number, number], [bx, by, bt, bb] = points[i + 1] as [number, number, number, number]
    if (at - ab < 1e-3 && bt - bb < 1e-3) continue
    const l = Math.hypot(bx - ax, by - ay), n = [(by - ay) / l, (ax - bx) / l, 0], k = positions.length / 3
    positions.push(ax, ay, ab, bx, by, bb, bx, by, bt, ax, ay, at)
    for (let s = 0; s < 4; s++) normals.push(...n)
    uvs.push(run, ab, run + l, bb, run + l, bt, run, at)
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
    run += l
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  return g
}
