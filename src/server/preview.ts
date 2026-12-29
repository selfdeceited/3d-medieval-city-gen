import { deflateSync } from 'node:zlib'
import { drawModel } from '../build/models/draw.ts'
import { paint, soupOf, type Soup } from '../build/models/paint.ts'
import type { V3 } from '../core/mesh.ts'
import type { Model } from '../core/models.ts'

/** A person of 1.75 m for scale, as boxes from-to. */
const BODY: [V3, V3, V3][] = [[[-0.09, -0.2, 0], [0.09, -0.03, 0.85], [70, 60, 58]], [[-0.09, 0.03, 0], [0.09, 0.2, 0.85], [70, 60, 58]], [[-0.13, -0.24, 0.85], [0.13, 0.24, 1.46], [58, 84, 120]], [[-0.1, -0.1, 1.5], [0.1, 0.1, 1.75], [214, 170, 136]]]
/** The model with a person beside it, for scale. */
function withPerson(m: Model): Soup {
  const { meshes, half } = drawModel(m), s = soupOf(meshes), { low, top } = s
  // The person stands beside the model.
  const x = 0, y = half[1] + 0.7
  for (const [a, b, c] of BODY) for (const [axis, end] of [[0, 1], [0, 0], [1, 1], [1, 0], [2, 1]] as const) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, at = (p: number, q: number): number[] => { const o = [0, 0, 0]; o[axis] = end ? b[axis]! : a[axis]!; o[u] = p ? b[u]! : a[u]!; o[v] = q ? b[v]! : a[v]!; return [o[0]! + x, o[1]! + y, o[2]!] }, n = [0, 0, 0]
    n[axis] = end ? 1 : -1
    for (const t of [[at(0, 0), at(1, 0), at(1, 1)], [at(0, 0), at(1, 1), at(0, 1)]]) { s.stuff.push('person'); for (const p of t) { s.pos.push(...p); s.col.push(...c); s.nor.push(...n); s.uv.push(0, 0) } }
  }
  return { ...s, low, top: [top[0]!, Math.max(top[1]!, y + 0.3), Math.max(1.8, top[2]!)] }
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
  models.forEach((m, i) => { const s = withPerson(m), y = i * side; paint(rgb, w, s, { x: 0, y, w: side, h: side, from: 38, up: 24 }); paint(rgb, w, s, { x: side, y, w: small, h: side, from: 0.01, up: 8 }); paint(rgb, w, s, { x: side + small, y, w: small, h: side, from: 215, up: 32 }) })
  return png(rgb, w, h, by)
}
