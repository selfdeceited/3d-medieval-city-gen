import * as THREE from 'three'
import { ACROSS, CELLS, ROWS, type Cell } from '../build/environment/leafyGeometry.ts'
import { Rng } from '../core/random.ts'

/** Pixels of one picture. */
const SIDE = 256
type Ctx = CanvasRenderingContext2D
type Paint = (c: Ctx, r: Rng) => void

/** Nearly white, so that the plant gives the colour; `warm` leans to yellow. */
const pale = (l: number, warm = 0) => `rgb(${Math.round(Math.min(1, l * (1 + warm * 0.1)) * 255)},${Math.round(Math.min(1, l) * 255)},${Math.round(Math.min(1, l * (0.94 - warm * 0.2)) * 255)})`

/** One leaf from its stalk, `wide` for its length of 1. */
function leaf(c: Ctx, x: number, y: number, turn: number, l: number, wide: number, tone: string, vein: string, shape: 'plain' | 'heart' | 'lobed' | 'hand' = 'plain'): void {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(l, l)
  c.beginPath()
  if (shape === 'lobed') { c.moveTo(0, 0); for (const s of [1, -1]) { const p = s > 0 ? [0.16, 0.3, 0.44, 0.58, 0.72, 0.86] : [0.86, 0.72, 0.58, 0.44, 0.3, 0.16]; if (s < 0) c.quadraticCurveTo(0.02, -1.06, -wide * 0.3, -0.94); for (const t of p) { const w = wide * Math.sin(Math.PI * (0.16 + t * 0.7)) * (Math.round(t * 50 - 8) % 14 === 0 ? 1 : 0.62); c.quadraticCurveTo(s * w * 1.25, -t - 0.02, s * w * 0.8, -t - s * 0.05) } } }
  else if (shape === 'hand') { c.moveTo(0, 0); for (const [a, k] of [[-2.2, 0.5], [-1.65, 0.34], [-1.1, 0.78], [-0.62, 0.42], [0, 1], [0.62, 0.42], [1.1, 0.78], [1.65, 0.34], [2.2, 0.5]] as const) c.lineTo(Math.sin(a) * k * 0.62, -0.36 - Math.cos(a) * k * 0.62) }
  else if (shape === 'heart') { c.moveTo(0, -0.06); c.bezierCurveTo(wide * 1.3, 0.12, wide * 1.35, -0.66, 0, -1); c.bezierCurveTo(-wide * 1.35, -0.66, -wide * 1.3, 0.12, 0, -0.06) }
  else { c.moveTo(0, 0); c.bezierCurveTo(wide * 1.3, -0.22, wide * 1.05, -0.74, 0, -1); c.bezierCurveTo(-wide * 1.05, -0.74, -wide * 1.3, -0.22, 0, 0) }
  c.closePath(); c.fillStyle = tone; c.fill()
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.9); c.lineWidth = 0.045; c.strokeStyle = vein; c.stroke()
  c.restore()
}

/** A twig with leaves on both sides. The older ones below are darker. */
const twig = (n: number, l: readonly [number, number], wide: number, shape: Parameters<typeof leaf>[8], spread: number, sides = 3): Paint => (c, r) => {
  const S = SIDE, ways = Array.from({ length: sides }, (_, i) => (sides === 1 ? 0 : (i / (sides - 1) - 0.5) * 1.25)), spots: [x: number, y: number, a: number, t: number][] = []
  c.lineCap = 'round'
  for (const w of ways) {
    const far = (0.8 - Math.abs(w) * 0.22) * S, at = (t: number): readonly [number, number] => [S / 2 + Math.sin(w * (0.5 + 0.5 * t)) * far * t, S - 4 - Math.cos(w * (0.5 + 0.5 * t)) * far * t]
    c.beginPath(); c.moveTo(...at(0)); for (let t = 0.1; t < 1; t += 0.1) c.lineTo(...at(t)); c.lineWidth = 3.4; c.strokeStyle = 'rgb(150,126,98)'; c.stroke()
    for (let i = 0; i < n; i++) { const t = 0.22 + (0.78 * (i + 1)) / n, [x, y] = at(t); spots.push([x, y, w + (i === n - 1 ? 0 : (i % 2 ? 1 : -1) * spread * r.range(0.7, 1.2)), t]) }
  }
  spots.sort((a, b) => a[3] - b[3])
  for (const [x, y, a, t] of spots) { const k = 0.68 + 0.27 * t + r.range(-0.08, 0.08); leaf(c, x, y, a, r.range(...l) * S, wide, pale(k, r.range(-0.4, 1)), pale(k * 0.8, 0.6), shape) }
}

const needle = (c: Ctx, x: number, y: number, a: number, l: number, w: number, tone: string) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); c.lineWidth = w; c.strokeStyle = tone; c.stroke() }

const PAINTS: Record<Cell, Paint> = {
  round: twig(6, [0.2, 0.26], 0.44, 'heart', 1.05), oak: twig(5, [0.27, 0.35], 0.36, 'lobed', 1), small: twig(8, [0.13, 0.175], 0.4, 'plain', 1.1), oval: twig(6, [0.22, 0.28], 0.3, 'plain', 0.95), narrow: twig(8, [0.2, 0.26], 0.15, 'plain', 0.8), vine: twig(3, [0.36, 0.44], 0.5, 'hand', 1.1),
  long: twig(13, [0.2, 0.27], 0.12, 'plain', 0.55, 1),
  spruce: (c, r) => {
    const S = SIDE
    c.lineCap = 'round'
    const spray = (x: number, y: number, a: number, l: number, w: number) => {
      const ex = x + Math.sin(a) * l, ey = y - Math.cos(a) * l
      c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.lineWidth = w; c.strokeStyle = 'rgb(128,110,84)'; c.stroke()
      for (let t = 0; t <= 1; t += 5.2 / l) for (const s of [-1, 1]) needle(c, x + (ex - x) * t, y + (ey - y) * t, a + s * (0.85 - t * 0.35) + r.range(-0.12, 0.12), S * r.range(0.052, 0.07), 3.2, pale(0.66 + 0.24 * t + r.range(-0.08, 0.1), r.range(0, 0.7)))
    }
    for (let t = 0.1; t < 0.95; t += 0.082) for (const s of [-1, 1]) spray(S / 2, S - 6 - t * S * 0.9, s * (0.98 - t * 0.2), S * (0.42 * Math.sin(Math.PI * (0.3 + 0.62 * t)) + 0.03), 3)
    spray(S / 2, S - 4, 0, S * 0.92, 5)
  },
  needles: (c, r) => {
    const S = SIDE
    c.lineCap = 'round'
    for (const [x, y, k] of [[0.5, 0.52, 1], [0.3, 0.66, 0.74], [0.7, 0.64, 0.74], [0.5, 0.3, 0.7]] as const) {
      c.beginPath(); c.moveTo(S / 2, S - 4); c.quadraticCurveTo(S / 2, S * 0.75, x * S, y * S); c.lineWidth = 4; c.strokeStyle = 'rgb(140,108,80)'; c.stroke()
      for (let i = 0; i < 64; i++) { const a = r.range(-2.1, 2.1), l = S * 0.27 * k * r.range(0.7, 1); needle(c, x * S, y * S, a, l, 3, pale(0.64 + 0.3 * (1 - Math.abs(a) / 2.6) + r.range(-0.08, 0.08), r.range(0, 0.6))) }
    }
  },
  blossom: (c, r) => {
    const S = SIDE, spots = Array.from({ length: 19 }, (_, i) => { const a = i * 2.4 + r.range(-0.3, 0.3), d = 0.41 * Math.sqrt((i + 0.3) / 19); return [S * (0.5 + Math.cos(a) * d), S * (0.5 + Math.sin(a) * d)] as const })
    for (let i = 18; i >= 0; i--) {
      const [x, y] = spots[i]!, l = S * r.range(0.062, 0.09), turn = r.range(0, 6.28), k = r.range(0.86, 1)
      for (let p = 0; p < 5; p++) leaf(c, x, y, turn + (p * Math.PI * 2) / 5, l, 0.52, `rgb(${255 * k},${248 * k},${250 * k})`, `rgb(${246 * k},${214 * k},${226 * k})`, 'heart')
      c.beginPath(); c.arc(x, y, l * 0.2, 0, 7); c.fillStyle = 'rgb(226,176,120)'; c.fill()
    }
  },
  palm: (c, r) => {
    const S = SIDE
    c.lineCap = 'round'
    for (let t = 0.02; t < 0.99; t += 0.026) for (const s of [-1, 1]) { const y = S - 3 - t * S * 0.97, l = S * 0.5 * Math.min(1, 1.12 - t * 0.45), k = 0.7 + r.range(-0.1, 0.24); c.beginPath(); c.moveTo(S / 2, y); c.quadraticCurveTo(S / 2 + s * l * 0.5, y - l * 0.24, S / 2 + s * l * 0.98, y - l * 0.26 + r.range(0, 9)); c.lineWidth = 5; c.strokeStyle = pale(k, r.range(0, 1)); c.stroke() }
    c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, 6); c.lineWidth = 6; c.strokeStyle = pale(0.86, 1); c.stroke()
  },
  grass: (c, r) => {
    const S = SIDE
    for (let i = 0; i < 26; i++) { const x = S * r.range(0.24, 0.76), lean = (x / S - 0.5) * r.range(0.5, 1.3) + r.range(-0.12, 0.12), h = S * r.range(0.45, 0.97), w = r.range(3.4, 6), k = r.range(0.7, 1), top = Math.max(4, Math.min(S - 4, x + lean * S * 0.6)); c.beginPath(); c.moveTo(x - w, S); c.quadraticCurveTo(x - w * 0.6 + lean * S * 0.12, S - h * 0.6, top, S - h); c.quadraticCurveTo(x + w * 0.9 + lean * S * 0.12, S - h * 0.55, x + w, S); c.closePath(); c.fillStyle = pale(k, r.range(-0.3, 1)); c.fill() }
  },
  // Four kinds side by side: ox-eye daisy, poppy, cornflower, buttercup.
  flowers: (c, r) => {
    const S = SIDE, w = S / 4
    for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) {
      const x0 = w * (k + 0.5), x = w * (k + [0.5, 0.28, 0.73][i]!), y = S * [0.12, 0.3, 0.42][i]!
      c.beginPath(); c.moveTo(x0, S); c.quadraticCurveTo(x0, y + S * 0.3, x, y); c.lineWidth = 3.6; c.lineCap = 'round'; c.strokeStyle = 'rgb(112,142,66)'; c.stroke()
      if (!i) for (const s of [-1, 1]) leaf(c, x0, S * 0.94, s * r.range(0.3, 0.55), S * r.range(0.22, 0.34), 0.13, 'rgb(118,150,70)', 'rgb(96,124,58)')
      if (k === 0) { for (let p = 0; p < 12; p++) leaf(c, x, y, (p / 12) * 6.283, w * 0.23, 0.2, 'rgb(250,248,240)', 'rgb(226,224,214)'); c.beginPath(); c.arc(x, y, w * 0.085, 0, 7); c.fillStyle = 'rgb(240,190,40)'; c.fill() }
      if (k === 1) { for (let p = 0; p < 4; p++) leaf(c, x, y + 2, p * 1.571 + 0.4, w * 0.23, 0.72, p % 2 ? 'rgb(222,52,36)' : 'rgb(198,38,30)', 'rgb(176,30,26)', 'heart'); c.beginPath(); c.arc(x, y + 2, w * 0.06, 0, 7); c.fillStyle = 'rgb(44,30,34)'; c.fill() }
      if (k === 2) { for (let p = 0; p < 9; p++) leaf(c, x, y, (p / 9) * 6.283, w * r.range(0.18, 0.23), 0.3, p % 2 ? 'rgb(84,104,214)' : 'rgb(104,126,232)', 'rgb(70,84,190)'); c.beginPath(); c.arc(x, y, w * 0.06, 0, 7); c.fillStyle = 'rgb(92,58,150)'; c.fill() }
      if (k === 3) { for (let p = 0; p < 5; p++) leaf(c, x, y, (p / 5) * 6.283, w * 0.18, 0.6, 'rgb(250,206,44)', 'rgb(228,176,30)', 'heart'); c.beginPath(); c.arc(x, y, w * 0.05, 0, 7); c.fillStyle = 'rgb(206,150,30)'; c.fill() }
    }
  },
  bark: (c, r) => {
    const S = SIDE
    c.fillStyle = pale(0.8); c.fillRect(0, 0, S, S)
    for (let i = 0; i < 230; i++) { const x = r.range(0, S), y = r.range(-40, S), l = r.range(24, 90), d = r.chance(0.6); c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + r.range(-7, 7), y + l * 0.3, x + r.range(-7, 7), y + l * 0.7, x + r.range(-4, 4), y + l); c.lineWidth = r.range(1.4, 5); c.strokeStyle = d ? `rgba(52,40,30,${r.range(0.2, 0.55)})` : `rgba(255,250,238,${r.range(0.15, 0.5)})`; c.stroke() }
  },
  birch: (c, r) => {
    const S = SIDE
    c.fillStyle = pale(0.97); c.fillRect(0, 0, S, S)
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(150,140,130,${r.range(0.08, 0.24)})`; c.fillRect(r.range(0, S), r.range(0, S), r.range(20, 90), r.range(1, 3)) }
    for (let i = 0; i < 34; i++) { const x = r.range(-10, S), y = S * r.next() ** 0.75, w = r.range(12, 60); c.beginPath(); c.ellipse(x, y, w / 2, r.range(1.6, 5), r.range(-0.08, 0.08), 0, 7); c.fillStyle = `rgba(40,34,32,${r.range(0.55, 0.95)})`; c.fill() }
    const g = c.createLinearGradient(0, S * 0.86, 0, S); g.addColorStop(0, 'rgba(50,42,38,0)'); g.addColorStop(1, 'rgba(50,42,38,0.85)'); c.fillStyle = g; c.fillRect(0, S * 0.86, S, S * 0.14)
  },
  plain: (c, r) => { const S = SIDE; c.fillStyle = pale(0.94); c.fillRect(0, 0, S, S); for (let i = 0; i < 260; i++) { c.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)'; c.beginPath(); c.arc(r.range(0, S), r.range(0, S), r.range(4, 14), 0, 7); c.fill() } },
  // Seeding stalks of a meadow.
  tall: (c, r) => {
    const S = SIDE
    c.lineCap = 'round'
    for (let i = 0; i < 11; i++) {
      const x = S * (0.3 + 0.4 * ((i * 0.618) % 1)), lean = (x / S - 0.5) * 1.5 + r.range(-0.1, 0.1), h = S * r.range(0.58, 0.95), k = r.range(0.72, 0.98), ex = x + lean * S * 0.5, ey = S - h
      c.beginPath(); c.moveTo(x, S); c.quadraticCurveTo(x + lean * S * 0.12, S - h * 0.6, ex, ey); c.lineWidth = 2.2; c.strokeStyle = pale(k * 0.86, 0.6); c.stroke()
      // A loose ear: narrow at its tip, a little wider in its middle.
      if (i % 4) for (let t = 0; t < 12; t++) for (const s of [-1, 1]) leaf(c, ex - lean * t * 4 + s * S * 0.012 * Math.sin(Math.PI * (t + 1) / 14), ey + t * 5, lean * 0.6 + s * 0.3, S * 0.026, 0.36, pale(k, 1), pale(k * 0.8, 1))
    }
    for (let i = 0; i < 12; i++) { const x = S * r.range(0.28, 0.72); needle(c, x, S, (x / S - 0.5) * 1.6 + r.range(-0.2, 0.2), S * r.range(0.3, 0.6), 4.4, pale(r.range(0.6, 0.85))) }
  },
  fern: (c, r) => {
    const S = SIDE
    c.lineCap = 'round'
    for (const [a, l] of [[-1.15, 0.6], [1.12, 0.62], [-0.72, 0.78], [0.7, 0.76], [-0.3, 0.92], [0.28, 0.9]] as const) {
      const at = (t: number): readonly [number, number] => [S / 2 + Math.sin(a * (0.55 + 0.6 * t)) * S * l * 0.62 * t, S - 3 - Math.cos(a * (0.4 + 0.75 * t)) * S * l * t], k = 0.74 + 0.22 * (1 - Math.abs(a))
      for (let t = 0.14; t < 1; t += 0.052) { const [x, y] = at(t), [u, v] = at(t + 0.02), way = Math.atan2(u - x, y - v); for (const s of [-1, 1]) leaf(c, x, y, way + s * 1.2, S * 0.17 * l * Math.sin(Math.PI * (0.18 + 0.8 * t)), 0.17, pale(k + r.range(-0.06, 0.06), 0.4), pale(k * 0.8)) }
      c.beginPath(); c.moveTo(...at(0)); for (let t = 0.1; t < 1; t += 0.1) c.lineTo(...at(t)); c.lineWidth = 2.6; c.strokeStyle = pale(k * 0.78, 1); c.stroke()
    }
  },
  // Broad leaves close to the ground with two spikes of seeds: dock and plantain.
  herb: (c, r) => {
    const S = SIDE
    for (const x of [0.42, 0.6]) { const y = S * r.range(0.12, 0.26); c.beginPath(); c.moveTo(S * 0.5, S); c.quadraticCurveTo(S * (0.5 + (x - 0.5) * 0.4), S * 0.6, S * x, y); c.lineWidth = 3.4; c.strokeStyle = pale(0.72, 1); c.stroke(); c.beginPath(); c.ellipse(S * x, y + S * 0.07, S * 0.022, S * 0.085, (x - 0.5) * 0.8, 0, 7); c.fillStyle = 'rgb(204,156,112)'; c.fill() }
    for (let i = 0; i < 11; i++) { const a = ((i / 10 - 0.5) * 2.5) * (i % 2 ? 1 : 0.8), k = r.range(0.68, 0.94); leaf(c, S * 0.5 + a * 9, S - 2, a, S * r.range(0.4, 0.62) * (1 - Math.abs(a) * 0.12), r.range(0.24, 0.34), pale(k, 0.2), pale(k * 0.82, 0.6)) }
  },
  // Clover, yarrow, hawkbit and bellflowers in the colours they have.
  wild: (c, r) => {
    const S = SIDE
    c.lineCap = 'round'
    for (let i = 0; i < 12; i++) { const x = S * r.range(0.22, 0.78); needle(c, x, S, (x / S - 0.5) * 1.3, S * r.range(0.25, 0.5), 4, `rgb(${r.int(92, 122)},${r.int(128, 156)},62)`) }
    for (let i = 0; i < 13; i++) {
      const x = S * (0.1 + 0.8 * ((i * 0.618) % 1)), y = S * r.range(0.08, 0.5), kind = i % 4
      c.beginPath(); c.moveTo(S * 0.5 + (x - S * 0.5) * 0.45, S); c.quadraticCurveTo(x, S * 0.7, x, y); c.lineWidth = 2.8; c.strokeStyle = 'rgb(110,140,66)'; c.stroke()
      if (kind === 0) for (let p = 0; p < 16; p++) leaf(c, x, y + 6, r.range(-1.9, 1.9), S * 0.05, 0.3, p % 2 ? 'rgb(214,120,186)' : 'rgb(188,92,166)', 'rgb(170,80,150)')
      if (kind === 1) for (let p = 0; p < 15; p++) { c.beginPath(); c.arc(x + r.range(-0.055, 0.055) * S, y + r.range(-0.014, 0.018) * S, 4.6, 0, 7); c.fillStyle = p % 3 ? 'rgb(248,246,236)' : 'rgb(230,224,204)'; c.fill() }
      if (kind === 2) for (let p = 0; p < 14; p++) leaf(c, x, y, (p / 14) * 6.283, S * 0.045, 0.3, p % 2 ? 'rgb(252,206,38)' : 'rgb(240,184,24)', 'rgb(220,160,20)')
      if (kind === 3) for (const s of [-1, 1, -1]) leaf(c, x, y + (s + 1) * 8, Math.PI + s * 0.7, S * 0.07, 0.42, 'rgb(142,124,226)', 'rgb(112,94,200)')
    }
  },
}

/** Leaves, needles, petals and bark of all plants on one sheet. */
export function leafSheet(): THREE.DataTexture {
  const w = SIDE * ACROSS, h = SIDE * ROWS, out = new Uint8Array(w * h * 4), canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  CELLS.forEach((cell, n) => {
    c.clearRect(0, 0, SIDE, SIDE)
    c.save(); PAINTS[cell](c, new Rng(401, n)); c.restore()
    const { data } = c.getImageData(0, 0, SIDE, SIDE), sum = [0, 0, 0, 0]
    for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]!; sum[3]! += a; for (let k = 0; k < 3; k++) sum[k]! += data[i + k]! * a }
    // Empty places take the mean colour, or smaller copies would get dark rims.
    const mean = sum.slice(0, 3).map(v => v / Math.max(1, sum[3]!)), x0 = (n % ACROSS) * SIDE, y0 = Math.floor(n / ACROSS) * SIDE
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const i = (y * SIDE + x) * 4, o = ((y0 + y) * w + x0 + x) * 4, a = data[i + 3]!, own = a > 40; for (let k = 0; k < 3; k++) out[o + k] = own ? data[i + k]! : mean[k]!; out[o + 3] = a }
  })
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
