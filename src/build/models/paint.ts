import type { Stuff } from './draw.ts'
import { PLAIN } from '../things/kit.ts'
import type { MeshArrays, V3 } from '../../core/mesh.ts'

/** A small painter of models. It needs neither a browser nor a graphics card, so the server and the pages use the same one. */
export interface View { x: number; y: number; w: number; h: number; /** Degrees: side of the eye from the front, and its height. */ from: number; up: number }

/** Lines of bricks, boards and tiles, so that the size of things can be judged: length and height of a piece, metres. */
const COURSES: Partial<Record<Stuff, readonly [number, number]>> = { masonry: [0.7, 0.35], brick: [0.26, 0.09], planks: [0, 0.22], logs: [0, 0.28], tile: [0.24, 0.32], slate: [0.24, 0.3], shingle: [0.18, 0.28], thatch: [0, 0.5] }
const SUN: V3 = [0.55, 0.42, 0.72]

/** Loose triangles: places, colours, normals and texture coordinates of their corners, and what each is made of. */
export interface Soup { pos: number[]; col: number[]; nor: number[]; uv: number[]; stuff: (Stuff | 'person')[]; low: V3; top: V3 }
export function soupOf(meshes: readonly { stuff: Stuff; arrays: MeshArrays }[]): Soup {
  const s: Omit<Soup, 'low' | 'top'> = { pos: [], col: [], nor: [], uv: [], stuff: [] }, low = [Infinity, Infinity, 0], top = [-Infinity, -Infinity, 0]
  for (const { stuff, arrays: a } of meshes) for (let i = 0; i < a.indices.length; i += 3) {
    s.stuff.push(stuff)
    for (let k = 0; k < 3; k++) { const v = a.indices[i + k]!; for (let j = 0; j < 3; j++) { const p = a.positions[v * 3 + j]!; s.pos.push(p); s.col.push(a.colours[v * 3 + j]!); s.nor.push(a.normals[v * 3 + j]! / 127); if (p < low[j]!) low[j] = p; if (p > top[j]!) top[j] = p } s.uv.push(a.uvs[v * 2]!, a.uvs[v * 2 + 1]!) }
  }
  return { ...s, low: low as unknown as V3, top: top as unknown as V3 }
}

/** Paints onto a field of `width` dots. Without `ground` only the thing itself is painted, and what comes back tells for each dot of the view: 0 nothing, 1 its shadow, 2 the thing. */
export function paint(rgb: Float32Array, width: number, s: Soup, v: View, ground = true): Uint8Array {
  const a = (v.from * Math.PI) / 180, e = (v.up * Math.PI) / 180, to: V3 = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)], right: V3 = [-Math.sin(a), Math.cos(a), 0], up: V3 = [-Math.cos(a) * Math.sin(e), -Math.sin(a) * Math.sin(e), Math.cos(e)]
  const on = (p: V3): V3 => [p[0] * right[0] + p[1] * right[1], p[0] * up[0] + p[1] * up[1] + p[2] * up[2], p[0] * to[0] + p[1] * to[1] + p[2] * to[2]]
  const corners = [s.low[0], s.top[0]].flatMap(x => [s.low[1], s.top[1]].flatMap(y => [ground ? 0 : s.low[2], s.top[2]].map(z => on([x, y, z])))), x0 = Math.min(...corners.map(c => c[0])), x1 = Math.max(...corners.map(c => c[0])), y0 = Math.min(...corners.map(c => c[1])), y1 = Math.max(...corners.map(c => c[1]))
  const k = Math.min(v.w / (x1 - x0), v.h / (y1 - y0)) * 0.88, ox = v.x + v.w / 2 - ((x0 + x1) / 2) * k, oy = v.y + v.h / 2 + ((y0 + y1) / 2) * k, depth = new Float32Array(v.w * v.h).fill(-Infinity), shade = new Uint8Array(v.w * v.h)
  /** Fills a triangle given on the picture; `dot` gets the shares of its corners. */
  const fill = (p: readonly V3[], dot: (i: number, d: number, a: number, b: number, c: number) => void) => {
    const [A, B, C] = p as [V3, V3, V3], area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
    if (Math.abs(area) < 1e-6) return
    for (let y = Math.max(v.y, Math.floor(Math.min(A[1], B[1], C[1]))); y <= Math.min(v.y + v.h - 1, Math.max(A[1], B[1], C[1])); y++) for (let x = Math.max(v.x, Math.floor(Math.min(A[0], B[0], C[0]))); x <= Math.min(v.x + v.w - 1, Math.max(A[0], B[0], C[0])); x++) {
      const b = ((x + 0.5 - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y + 0.5 - A[1])) / area, c = ((B[0] - A[0]) * (y + 0.5 - A[1]) - (x + 0.5 - A[0]) * (B[1] - A[1])) / area, w = 1 - b - c
      if (w >= 0 && b >= 0 && c >= 0) dot((y - v.y) * v.w + x - v.x, A[2] * w + B[2] * b + C[2] * c, w, b, c)
    }
  }
  const flat = (q: V3): V3 => { const [x, y, z] = on(q); return [ox + x * k, oy - y * k, z] }, n = s.stuff.length, corner = (t: number, i: number): V3 => { const j = (t * 3 + i) * 3; return [s.pos[j]!, s.pos[j + 1]!, s.pos[j + 2]!] }
  // Shadows lie on the ground only.
  for (let t = 0; t < n; t++) fill([0, 1, 2].map(i => { const [x, y, z] = corner(t, i); return flat([x - (SUN[0] / SUN[2]) * Math.max(0, z), y - (SUN[1] / SUN[2]) * Math.max(0, z), 0]) }), i => { shade[i] = 1 })
  // The ground is a chequer of metres.
  if (ground) for (let y = 0; y < v.h; y++) for (let x = 0; x < v.w; x++) {
    const sx = (x + v.x + 0.5 - ox) / k, sy = (oy - y - v.y - 0.5) / k, r = sy / Math.sin(e), gx = right[0] * sx - Math.cos(a) * r, gy = right[1] * sx - Math.sin(a) * r, i = y * v.w + x, big = s.top[2] > 14 ? 5 : 1
    const light = ((Math.floor(gx / big) + Math.floor(gy / big)) & 1 ? 214 : 224) * (shade[i] ? 0.72 : 1), at = ((y + v.y) * width + x + v.x) * 3
    rgb[at] = light; rgb[at + 1] = light * 0.985; rgb[at + 2] = light * 0.94
    depth[i] = gx * to[0] + gy * to[1] - 0.02
  }
  for (let t = 0; t < n; t++) {
    const N: V3 = [s.nor[t * 9]!, s.nor[t * 9 + 1]!, s.nor[t * 9 + 2]!], stuff = s.stuff[t]!, course = COURSES[stuff as Stuff]
    if (N[0] * to[0] + N[1] * to[1] + N[2] * to[2] < -0.35) continue
    fill([0, 1, 2].map(i => flat(corner(t, i))), (i, d, a0, b0, c0) => {
      if (d <= depth[i]!) return
      depth[i] = d
      shade[i] = 2
      const mix = (l: readonly number[], size: number, j: number) => l[t * 3 * size + j]! * a0 + l[(t * 3 + 1) * size + j]! * b0 + l[(t * 3 + 2) * size + j]! * c0
      const u = mix(s.uv, 2, 0), w = mix(s.uv, 2, 1), shines = stuff === 'glow' || (stuff === 'kit' && u < PLAIN * 1.75), sun = Math.max(0, mix(s.nor, 3, 0) * SUN[0] + mix(s.nor, 3, 1) * SUN[1] + mix(s.nor, 3, 2) * SUN[2])
      let light = shines ? 1.1 : 0.6 + 0.12 * mix(s.nor, 3, 2) + 0.46 * sun
      // Lines thinner than a dot would only make noise.
      if (course && course[1] * k > 5) { const [l, h] = course, line = w / h - Math.floor(w / h), row = Math.floor(w / h) & 1, end = l ? (u / l + row / 2) % 1 : 0.5; if (line * h * k < 1.6 || (l && Math.abs(end) * l * k < 1.4)) light *= 0.8 }
      const at = ((Math.floor(i / v.w) + v.y) * width + (i % v.w) + v.x) * 3
      for (let j = 0; j < 3; j++) rgb[at + j] = Math.min(255, mix(s.col, 3, j) * light)
    })
  }
  return shade
}
