import * as THREE from 'three'
import { Rng } from '../core/random.ts'
import type { MaterialId } from '../core/mesh.ts'

/** Height field painted on a canvas: white = high. It becomes both the grain (albedo) and the normal map. */
interface Recipe { metres: number; strength: number; contrast: number; draw: (c: CanvasRenderingContext2D, s: number, r: Rng) => void }

const grey = (v: number) => { const g = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${g},${g},${g})` }

function speckle(c: CanvasRenderingContext2D, s: number, r: Rng, n: number, size: number, alpha: number): void {
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(${r.chance(0.5) ? '255,255,255' : '0,0,0'},${r.range(0, alpha)})`
    const x = r.range(0, s), y = r.range(0, s), q = r.range(size * 0.4, size)
    for (const dx of [0, -s]) for (const dy of [0, -s]) c.fillRect(x + dx, y + dy, q, q)
  }
}

/** Overlapping courses, as on tiled, slated and shingled roofs. */
function courses(rows: number, cols: number, round: boolean, jitter: number) {
  return (c: CanvasRenderingContext2D, s: number, r: Rng) => {
    const h = s / rows, w = s / cols
    for (let row = 0; row < rows; row++) for (let i = 0; i <= cols; i++) {
      const k = i % cols, seed = new Rng(row, k, 7), x = i * w - (row % 2 ? w / 2 : 0), y = row * h, tone = 0.72 + seed.range(-jitter, jitter)
      const g = c.createLinearGradient(0, y, 0, y + h)
      g.addColorStop(0, grey(tone - 0.28)); g.addColorStop(0.85, grey(tone + 0.12)); g.addColorStop(1, grey(0.15))
      c.fillStyle = g
      c.fillRect(x, y, w, h)
      if (round) {
        const e = c.createLinearGradient(x, 0, x + w, 0)
        e.addColorStop(0, 'rgba(0,0,0,0.6)'); e.addColorStop(0.5, 'rgba(255,255,255,0.22)'); e.addColorStop(1, 'rgba(0,0,0,0.6)')
        c.fillStyle = e; c.fillRect(x, y, w, h)
      } else { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, y, Math.max(1.5, w * 0.05), h) }
    }
    speckle(c, s, r, 900, 3, 0.12)
  }
}

const RECIPES: Record<MaterialId, Recipe> = {
  plaster: { metres: 4, strength: 0.5, contrast: 0.16, draw: (c, s, r) => { c.fillStyle = grey(0.6); c.fillRect(0, 0, s, s); speckle(c, s, r, 5000, 16, 0.08); speckle(c, s, r, 7000, 3, 0.14) } },
  masonry: {
    metres: 3.2, strength: 2.2, contrast: 0.42, draw: (c, s, r) => {
      c.fillStyle = grey(0.25); c.fillRect(0, 0, s, s)
      const rows = 10, h = s / rows
      for (let j = 0; j < rows; j++) {
        const n = r.int(5, 7), cuts = Array.from({ length: n }, (_, i) => (i + r.range(-0.18, 0.18)) / n), shift = r.next()
        for (let i = 0; i < n; i++) {
          const a = (cuts[i]! + shift) * s, b = ((i + 1 < n ? cuts[i + 1]! : cuts[0]! + 1) + shift) * s
          c.fillStyle = grey(0.7 + r.range(-0.17, 0.2))
          for (const d of [0, -s]) { c.beginPath(); c.roundRect(a + d + 2, j * h + 2, b - a - 4, h - 4, 5); c.fill() }
        }
      }
      speckle(c, s, r, 6000, 5, 0.12)
    },
  },
  planks: {
    metres: 2, strength: 1.6, contrast: 0.4, draw: (c, s, r) => {
      for (let i = 0; i < 10; i++) {
        const w = s / 10; c.fillStyle = grey(0.65 + r.range(-0.14, 0.14)); c.fillRect(i * w, 0, w, s)
        for (let k = 0; k < 26; k++) { c.fillStyle = `rgba(0,0,0,${r.range(0.02, 0.16)})`; c.fillRect(i * w + r.range(0, w), 0, r.range(0.6, 2), s) }
        c.fillStyle = grey(0.1); c.fillRect(i * w, 0, 3, s)
      }
    },
  },
  // Eight round logs, one above the other, with moss between them.
  logs: {
    metres: 2.4, strength: 3, contrast: 0.5, draw: (c, s, r) => {
      const n = 8, h = s / n
      for (let i = 0; i < n; i++) {
        const tone = 0.66 + r.range(-0.1, 0.1), g = c.createLinearGradient(0, i * h, 0, (i + 1) * h)
        for (const [t, v] of [[0, 0.06], [0.1, tone - 0.24], [0.42, tone + 0.18], [0.62, tone + 0.14], [0.9, tone - 0.26], [1, 0.05]] as const) g.addColorStop(t, grey(v))
        c.fillStyle = g; c.fillRect(0, i * h, s, h)
        for (let k = 0; k < 24; k++) { const y = i * h + r.range(0.12, 0.88) * h; c.fillStyle = `rgba(0,0,0,${r.range(0.03, 0.2)})`; c.fillRect(0, y, s, r.range(0.6, 2)) }
      }
      speckle(c, s, r, 1200, 4, 0.12)
    },
  },
  turf: {
    metres: 3, strength: 1.8, contrast: 0.6, draw: (c, s, r) => {
      c.fillStyle = grey(0.5); c.fillRect(0, 0, s, s); speckle(c, s, r, 900, 46, 0.12)
      for (let k = 0; k < 7000; k++) { const x = r.range(0, s), y = r.range(0, s), l = r.range(4, 14); c.strokeStyle = `rgba(${r.chance(0.5) ? '0,0,0' : '255,255,255'},${r.range(0.08, 0.34)})`; c.lineWidth = r.range(0.7, 2); for (const d of [0, s]) { c.beginPath(); c.moveTo(x, y - d); c.lineTo(x + r.range(-4, 4), y - d + l); c.stroke() } }
    },
  },
  timber: { metres: 1.5, strength: 1, contrast: 0.35, draw: (c, s, r) => { c.fillStyle = grey(0.6); c.fillRect(0, 0, s, s); for (let k = 0; k < 260; k++) { c.fillStyle = `rgba(${r.chance(0.6) ? '0,0,0' : '255,255,255'},${r.range(0.03, 0.18)})`; c.fillRect(0, r.range(0, s), s, r.range(1, 5)) } } },
  tile: { metres: 2.4, strength: 2.4, contrast: 0.5, draw: courses(8, 10, true, 0.14) },
  slate: { metres: 2.4, strength: 1.4, contrast: 0.42, draw: courses(10, 9, false, 0.16) },
  shingle: { metres: 2.4, strength: 1.8, contrast: 0.46, draw: courses(8, 14, false, 0.2) },
  thatch: {
    metres: 2.4, strength: 1.6, contrast: 0.45, draw: (c, s, r) => {
      c.fillStyle = grey(0.55); c.fillRect(0, 0, s, s)
      for (let k = 0; k < 5200; k++) { c.strokeStyle = `rgba(${r.chance(0.5) ? '0,0,0' : '255,255,255'},${r.range(0.05, 0.3)})`; c.lineWidth = r.range(0.6, 2); const x = r.range(0, s), y = r.range(-30, s); for (const d of [0, s]) { c.beginPath(); c.moveTo(x, y - d); c.lineTo(x + r.range(-4, 4), y - d + r.range(18, 60)); c.stroke() } }
      for (const y of [0, 0.5]) { const g = c.createLinearGradient(0, y * s, 0, (y + 0.5) * s); g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(0.15, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, y * s, s, s / 2) }
    },
  },
  glass: { metres: 1, strength: 0.4, contrast: 0.1, draw: (c, s) => { c.fillStyle = grey(0.6); c.fillRect(0, 0, s, s) } },
  metal: { metres: 1, strength: 0.4, contrast: 0.15, draw: (c, s, r) => { c.fillStyle = grey(0.6); c.fillRect(0, 0, s, s); speckle(c, s, r, 1500, 6, 0.12) } },
  paving: {
    metres: 3, strength: 1.8, contrast: 0.4, draw: (c, s, r) => {
      c.fillStyle = grey(0.28); c.fillRect(0, 0, s, s)
      const n = 11, w = s / n
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { c.fillStyle = grey(0.7 + r.range(-0.18, 0.16)); c.beginPath(); c.roundRect(i * w + r.range(1, 3), j * w + r.range(1, 3), w - r.range(3, 6), w - r.range(3, 6), 9); c.fill() }
      speckle(c, s, r, 3000, 4, 0.12)
    },
  },
  brick: {
    metres: 2, strength: 1.3, contrast: 0.42, draw: (c, s, r) => {
      c.fillStyle = grey(0.86); c.fillRect(0, 0, s, s)
      // Long and short bricks take turns in every course.
      const rows = 24, h = s / rows, w = s / 6
      for (let j = 0; j < rows; j++) for (let i = 0; i < 12; i++) {
        const long = i % 2 === 0, x = Math.floor(i / 2) * w + (long ? 0 : w * 0.66) + (j % 2 ? w * 0.33 : 0)
        c.fillStyle = grey(0.56 + r.range(-0.2, 0.16))
        for (const d of [0, -s]) c.fillRect(x + d + 1.5, j * h + 1.5, w * (long ? 0.66 : 0.34) - 3, h - 3)
      }
      speckle(c, s, r, 5000, 3, 0.12)
    },
  },
  glow: { metres: 1, strength: 0, contrast: 0, draw: (c, s) => { c.fillStyle = grey(0.6); c.fillRect(0, 0, s, s) } },
  soil: { metres: 9, strength: 1, contrast: 0.32, draw: (c, s, r) => { c.fillStyle = grey(0.55); c.fillRect(0, 0, s, s); speckle(c, s, r, 5000, 22, 0.09); speckle(c, s, r, 9000, 4, 0.16) } },
}

export interface Surface { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; repeat: number }

/** Draws a seamless grain texture with a matching normal map. UVs in metres are scaled by `repeat`. */
export function surface(id: MaterialId, size = 512): Surface {
  const { metres, strength, contrast, draw } = RECIPES[id]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  draw(ctx, size, new Rng(id.length, id.charCodeAt(0), id.charCodeAt(1)))
  const image = ctx.getImageData(0, 0, size, size), h = new Float32Array(size * size)
  let sum = 0
  for (let i = 0; i < h.length; i++) sum += h[i] = image.data[i * 4]! / 255
  const mean = sum / h.length
  const normal = document.createElement('canvas')
  normal.width = normal.height = size
  const nctx = normal.getContext('2d')!, out = nctx.createImageData(size, size)
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]!
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1)
    out.data[k] = (dx / l) * 127 + 128; out.data[k + 1] = (dy / l) * 127 + 128; out.data[k + 2] = (1 / l) * 127 + 128; out.data[k + 3] = 255
    // Keep the average near white, so the vertex colour stays the colour the user picked.
    const g = Math.max(0, Math.min(255, (1 + (h[y * size + x]! - mean) * contrast * 1.6) * 232))
    image.data[k] = image.data[k + 1] = image.data[k + 2] = g
  }
  ctx.putImageData(image, 0, 0); nctx.putImageData(out, 0, 0)
  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / metres, 1 / metres)
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { map: wrap(canvas, true), normalMap: wrap(normal, false), repeat: 1 / metres }
}
