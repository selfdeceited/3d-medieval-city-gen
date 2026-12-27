import { deflateSync } from 'node:zlib'
import { drawModel, type Stuff } from '../build/models/draw.ts'
import { PLAIN } from '../build/things/kit.ts'
import type { V3 } from '../core/mesh.ts'
import type { Model } from '../core/models.ts'

/** A small painter of models: no browser and no open page are needed to see what was made. */
interface View { x: number; y: number; w: number; h: number; /** Degrees: side of the eye from the front, and its height. */ from: number; up: number }

/** Lines of bricks, boards and tiles, so that the size of things can be judged: length and height of a piece, metres. */
const COURSES: Partial<Record<Stuff, readonly [number, number]>> = { masonry: [0.7, 0.35], brick: [0.26, 0.09], planks: [0, 0.22], logs: [0, 0.28], tile: [0.24, 0.32], slate: [0.24, 0.3], shingle: [0.18, 0.28], thatch: [0, 0.5] }
const SUN: V3 = [0.55, 0.42, 0.72]

/** A person of 1.75 m for scale, as boxes from-to. */
const BODY: [V3, V3, V3][] = [[[-0.09, -0.2, 0], [0.09, -0.03, 0.85], [70, 60, 58]], [[-0.09, 0.03, 0], [0.09, 0.2, 0.85], [70, 60, 58]], [[-0.13, -0.24, 0.85], [0.13, 0.24, 1.46], [58, 84, 120]], [[-0.1, -0.1, 1.5], [0.1, 0.1, 1.75], [214, 170, 136]]]
interface Soup { pos: number[]; col: number[]; nor: number[]; uv: number[]; stuff: (Stuff | 'person')[] }
function soupOf(m: Model): Soup & { low: V3; top: V3 } {
  const s: Soup = { pos: [], col: [], nor: [], uv: [], stuff: [] }, low = [Infinity, Infinity, 0], top = [-Infinity, -Infinity, 0]
  for (const { stuff, arrays: a } of drawModel(m).meshes) for (let i = 0; i < a.indices.length; i += 3) {
    s.stuff.push(stuff)
    for (let k = 0; k < 3; k++) { const v = a.indices[i + k]!; for (let j = 0; j < 3; j++) { const p = a.positions[v * 3 + j]!; s.pos.push(p); s.col.push(a.colours[v * 3 + j]!); s.nor.push(a.normals[v * 3 + j]! / 127); if (p < low[j]!) low[j] = p; if (p > top[j]!) top[j] = p } s.uv.push(a.uvs[v * 2]!, a.uvs[v * 2 + 1]!) }
  }
  // The person stands beside the model.
  const x = 0, y = drawModel(m).half[1] + 0.7
  for (const [a, b, c] of BODY) for (const [axis, end] of [[0, 1], [0, 0], [1, 1], [1, 0], [2, 1]] as const) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, at = (p: number, q: number): number[] => { const o = [0, 0, 0]; o[axis] = end ? b[axis]! : a[axis]!; o[u] = p ? b[u]! : a[u]!; o[v] = q ? b[v]! : a[v]!; return [o[0]! + x, o[1]! + y, o[2]!] }, n = [0, 0, 0]
    n[axis] = end ? 1 : -1
    for (const t of [[at(0, 0), at(1, 0), at(1, 1)], [at(0, 0), at(1, 1), at(0, 1)]]) { s.stuff.push('person'); for (const p of t) { s.pos.push(...p); s.col.push(...c); s.nor.push(...n); s.uv.push(0, 0) } }
  }
  return { ...s, low: low as unknown as V3, top: [top[0]!, Math.max(top[1]!, y + 0.3), Math.max(1.8, top[2]!)] }
}

function paint(rgb: Float32Array, width: number, s: ReturnType<typeof soupOf>, v: View): void {
  const a = (v.from * Math.PI) / 180, e = (v.up * Math.PI) / 180, to: V3 = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)], right: V3 = [-Math.sin(a), Math.cos(a), 0], up: V3 = [-Math.cos(a) * Math.sin(e), -Math.sin(a) * Math.sin(e), Math.cos(e)]
  const on = (p: V3): V3 => [p[0] * right[0] + p[1] * right[1], p[0] * up[0] + p[1] * up[1] + p[2] * up[2], p[0] * to[0] + p[1] * to[1] + p[2] * to[2]]
  const corners = [s.low[0], s.top[0]].flatMap(x => [s.low[1], s.top[1]].flatMap(y => [0, s.top[2]].map(z => on([x, y, z])))), x0 = Math.min(...corners.map(c => c[0])), x1 = Math.max(...corners.map(c => c[0])), y0 = Math.min(...corners.map(c => c[1])), y1 = Math.max(...corners.map(c => c[1]))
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
  for (let y = 0; y < v.h; y++) for (let x = 0; x < v.w; x++) {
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
      const mix = (l: readonly number[], size: number, j: number) => l[t * 3 * size + j]! * a0 + l[(t * 3 + 1) * size + j]! * b0 + l[(t * 3 + 2) * size + j]! * c0
      const u = mix(s.uv, 2, 0), w = mix(s.uv, 2, 1), shines = stuff === 'glow' || (stuff === 'kit' && u < PLAIN * 1.75), sun = Math.max(0, mix(s.nor, 3, 0) * SUN[0] + mix(s.nor, 3, 1) * SUN[1] + mix(s.nor, 3, 2) * SUN[2])
      let light = shines ? 1.1 : 0.6 + 0.12 * mix(s.nor, 3, 2) + 0.46 * sun
      // Lines thinner than a dot would only make noise.
      if (course && course[1] * k > 5) { const [l, h] = course, line = w / h - Math.floor(w / h), row = Math.floor(w / h) & 1, end = l ? (u / l + row / 2) % 1 : 0.5; if (line * h * k < 1.6 || (l && Math.abs(end) * l * k < 1.4)) light *= 0.8 }
      const at = ((Math.floor(i / v.w) + v.y) * width + (i % v.w) + v.x) * 3
      for (let j = 0; j < 3; j++) rgb[at + j] = Math.min(255, mix(s.col, 3, j) * light)
    })
  }
}

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8)
  let c = 0xffffffff
  for (const b of body) c = TABLE[(c ^ b) & 255]! ^ (c >>> 8)
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4)
  return out
}
function png(rgb: Float32Array, w: number, h: number, by: number): Buffer {
  const W = w / by, H = h / by, raw = Buffer.alloc((W * 3 + 1) * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let j = 0; j < 3; j++) { let s = 0; for (let b = 0; b < by; b++) for (let a = 0; a < by; a++) s += rgb[((y * by + b) * w + x * by + a) * 3 + j]!; raw[y * (W * 3 + 1) + 1 + x * 3 + j] = Math.round(s / (by * by)) }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

/** Models in rows: each from its front corner, straight from the front and from behind. A PNG. */
export function portrait(models: readonly Model[]): Buffer {
  const by = 2, one = models.length === 1, side = (one ? 460 : 320) * by, small = (one ? 460 : 300) * by, w = side + small * 2, h = side * models.length, rgb = new Float32Array(w * h * 3)
  models.forEach((m, i) => { const s = soupOf(m), y = i * side; paint(rgb, w, s, { x: 0, y, w: side, h: side, from: 38, up: 24 }); paint(rgb, w, s, { x: side, y, w: small, h: side, from: 0.01, up: 8 }); paint(rgb, w, s, { x: side + small, y, w: small, h: side, from: 215, up: 32 }) })
  return png(rgb, w, h, by)
}
/** One small picture for a list. */
export function thumbnail(m: Model, size = 112): Buffer {
  const by = 2, w = size * by, rgb = new Float32Array(w * w * 3)
  paint(rgb, w, soupOf(m), { x: 0, y: 0, w, h: w, from: 38, up: 24 })
  return png(rgb, w, w, by)
}
