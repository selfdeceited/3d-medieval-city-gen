import * as THREE from 'three'
import { BED_LEVEL, WATER_LEVEL } from '../core/ground.ts'
import type { Shape } from './scene.ts'
import { surface } from './textures.ts'

const BASE = BED_LEVEL - 9
let grain: ReturnType<typeof surface> | null = null

/** The world is a slab: painted surface, cut sides showing soil, and a water sheet. */
export function terrainMeshes({ x0, y0, cell, nx, ny, town }: Shape, heights: Float32Array, maps: { town: THREE.Texture; all: THREE.Texture }, water: string): THREE.Mesh[] {
  grain ??= surface('soil')
  const normals = surfaceNormals(heights, nx, ny, cell)
  const patch = (map: THREE.Texture, i0: number, j0: number, i1: number, j1: number, hole?: Shape['town']): THREE.Mesh => {
    const w = i1 - i0 + 1, h = j1 - j0 + 1
    const positions = new Float32Array(w * h * 3), normal = new Float32Array(w * h * 3), uvs = new Float32Array(w * h * 2), indices: number[] = []
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
      const s = (j + j0) * nx + i + i0
      positions.set([x0 + (i + i0) * cell, y0 + (j + j0) * cell, heights[s]!], k * 3)
      normal.set(normals.subarray(s * 3, s * 3 + 3), k * 3)
      uvs[k * 2] = i / (w - 1); uvs[k * 2 + 1] = 1 - j / (h - 1)
    }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      if (hole && i >= hole[0] && i < hole[2] && j >= hole[1] && j < hole[3]) continue
      const a = j * w + i
      // Same a-d diagonal as Ground.height.
      indices.push(a, a + 1, a + w + 1, a, a + w + 1, a + w)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1))
    const bump = grain!.normalMap.clone()
    bump.repeat.set(((w - 1) * cell) / 9, ((h - 1) * cell) / 9)
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, normalMap: bump, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1 }))
    mesh.receiveShadow = true
    return mesh
  }
  const land = [patch(maps.town, ...town)]
  if (town[0] > 0 || town[1] > 0 || town[2] < nx - 1 || town[3] < ny - 1) land.push(patch(maps.all, 0, 0, nx - 1, ny - 1, town))

  const edge: [number, number, number][] = []
  const push = (i: number, j: number) => edge.push([x0 + i * cell, y0 + j * cell, heights[j * nx + i]!])
  for (let i = 0; i < nx; i++) push(i, 0)
  for (let j = 1; j < ny; j++) push(nx - 1, j)
  for (let i = nx - 2; i >= 0; i--) push(i, ny - 1)
  for (let j = ny - 2; j >= 0; j--) push(0, j)
  const side = strip(edge.map(p => [...p, BASE]))
  const soil = new THREE.Mesh(side, new THREE.MeshStandardMaterial({ color: '#7a6248', roughness: 1, map: grain.map }))
  const wet = strip(edge.map(([x, y, z]) => [x, y, WATER_LEVEL, Math.min(z, WATER_LEVEL)]))
  const waterMaterial = () => new THREE.MeshStandardMaterial({ color: water, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.86 })
  const front = new THREE.Mesh(wet, waterMaterial())
  const w = (nx - 1) * cell, h = (ny - 1) * cell
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), waterMaterial())
  sheet.position.set(x0 + w / 2, y0 + h / 2, WATER_LEVEL)
  sheet.receiveShadow = true
  return [...land, soil, front, sheet]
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
