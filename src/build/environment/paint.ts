import type { City } from '../../core/city.ts'
import { bounds, centroid, dist, dot, lineDistance, sub, unit, type Pt, type Ring } from '../../core/geom.ts'
import { mix, rgb, shade, type Rgb } from '../../core/mesh.ts'
import type { StyleOptions } from '../../core/options.ts'
import { hash, noise2, Rng } from '../../core/random.ts'
import { obstaclesOf } from './obstacles.ts'
import { yardsOf } from './yards.ts'

type Ctx = OffscreenCanvasRenderingContext2D
const css = (c: Rgb, a = 1) => (a === 1 ? `rgb(${c.join(',')})` : `rgba(${c.join(',')},${a})`)

/**
 * Paints the ground seen from above. Called twice: a sharp map of the town and a coarse one of `city.extent`.
 * The canvas crops, so always paint the whole extent; skip details finer than a pixel.
 * The context is already scaled and flipped: draw in map metres with y pointing north.
 */
export function paintGround(ctx: OffscreenCanvasRenderingContext2D, city: City, options: StyleOptions, metresPerPixel: number): void {
  const e = options.environment, grass = rgb(e.grassColour), road = rgb(e.roadColour), px = metresPerPixel
  const earth = mix(road, [122, 96, 66], 0.34), lush = mix(grass, [74, 122, 56], 0.4), dark = mix(shade(earth, 0.4), [34, 30, 34], 0.4)
  const { minX, minY, maxX, maxY } = city.extent, seen = onCanvas(ctx), buildings = city.buildings.filter(seen)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.fillStyle = css(grass)
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY)
  meadows(ctx, city, grass, options.seed)
  fields(ctx, city, options, grass, px, seen)

  // Trodden earth: the town inside the walls, and a worn halo around every house.
  const walls = city.walls.map(w => w.ring)
  trace(ctx, walls)
  soften(ctx, earth, [[26, 0.22], [16, 0.35]])
  ctx.fillStyle = css(earth)
  ctx.fill()
  trace(ctx, buildings)
  soften(ctx, earth, [[24, 0.16], [17, 0.26], [11, 0.42], [6, 0.6]])

  greens(ctx, city, lush, earth, road)
  roads(ctx, city, earth, road, px)
  squares(ctx, city, road, px)
  shores(ctx, city, options, grass, road)

  ctx.lineCap = 'butt'
  for (const c of city.circuits) {
    trace(ctx, c.spans, false)
    soften(ctx, dark, [[c.width * 1.15, 0.1], [c.width * 0.9, 0.14], [c.width * 0.65, 0.2]])
  }
  ctx.lineCap = 'round'
  trace(ctx, buildings)
  soften(ctx, dark, px < 1 ? [[4.6, 0.09], [3, 0.12], [1.6, 0.17]] : [[4, 0.18]])
  ctx.fillStyle = css(dark, 0.6)
  ctx.fill()
  grain(ctx, city, px)
}

/** The sharp map shows a part of the world only, so outlines far outside it are skipped. */
function onCanvas(ctx: Ctx): (r: Ring) => boolean {
  if (!ctx.canvas || !ctx.getTransform) return () => true
  const { a, d, e, f } = ctx.getTransform(), { width, height } = ctx.canvas, pad = 30
  const x0 = -e / a - pad, x1 = (width - e) / a + pad, y0 = (height - f) / d - pad, y1 = -f / d + pad
  return r => { const b = bounds([r]); return b.maxX > x0 && b.minX < x1 && b.maxY > y0 && b.minY < y1 }
}

/** Repeats the current path in ever narrower translucent strokes: a cheap blur. */
function soften(ctx: Ctx, c: Rgb, layers: readonly (readonly [width: number, alpha: number])[]): void {
  for (const [w, a] of layers) { ctx.lineWidth = w; ctx.strokeStyle = css(c, a); ctx.stroke() }
}

function trace(ctx: Ctx, lines: readonly (readonly Pt[])[], close = true): void {
  ctx.beginPath()
  for (const l of lines) {
    l.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])))
    if (close) ctx.closePath()
  }
}

function dots(ctx: Ctx, spots: readonly { at: Pt; radius: number }[], grow: number): void {
  ctx.beginPath()
  for (const { at: [x, y], radius } of spots) { ctx.moveTo(x + radius * grow, y); ctx.arc(x, y, radius * grow, 0, Math.PI * 2) }
}

/** Small image drawn over a box with smoothing. Missing in Node, where only the structure is tested. */
function picture(w: number, h: number, colour: (x: number, y: number) => readonly [Rgb, number]): OffscreenCanvas | null {
  if (typeof OffscreenCanvas === 'undefined') return null
  const canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) {
    const [c, a] = colour(x, y)
    image.data[k] = c[0]; image.data[k + 1] = c[1]; image.data[k + 2] = c[2]; image.data[k + 3] = a * 255
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

/** Both maps of one build use the same tones, so the last picture is kept. */
let lastMeadow: { city: City; key: string; image: OffscreenCanvas | null } | null = null

function meadows(ctx: Ctx, city: City, grass: Rgb, seed: number): void {
  const { minX, minY, maxX, maxY } = city.extent, w = maxX - minX, h = maxY - minY, cell = Math.max(5, Math.max(w, h) / 360)
  const cool = mix(shade(grass, 0.84), [70, 112, 62], 0.3), warm = mix(shade(grass, 1.12), [206, 200, 118], 0.28)
  const key = `${seed},${grass.join()}`
  if (lastMeadow?.city !== city || lastMeadow.key !== key) lastMeadow = { city, key, image: picture(Math.ceil(w / cell), Math.ceil(h / cell), (x, y) => {
    const v = noise2((x * cell) / 230, (y * cell) / 230, seed + 21) * 0.62 + noise2((x * cell) / 55, (y * cell) / 55, seed + 22) * 0.38 - 0.5
    return v > 0 ? [warm, Math.min(0.7, v * 1.8)] : [cool, Math.min(0.7, -v * 1.8)]
  }) }
  const { image } = lastMeadow
  if (!image) return
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, minX, minY, w, h)
}

function grain(ctx: Ctx, city: City, px: number): void {
  if (px > 1) return
  const tile = picture(256, 256, (x, y) => { const v = (hash(x, y, 5) & 255) / 255 * 0.55 + (hash(x >> 2, y >> 2, 6) & 255) / 255 * 0.45 - 0.5; return [v > 0 ? [255, 246, 222] : [40, 34, 24], Math.abs(v) * 0.2] })
  const pattern = tile && ctx.createPattern(tile, 'repeat')
  if (!pattern) return
  pattern.setTransform({ a: 0.55, b: 0, c: 0, d: 0.55, e: 0, f: 0 })
  ctx.fillStyle = pattern
  ctx.fillRect(city.extent.minX, city.extent.minY, city.extent.maxX - city.extent.minX, city.extent.maxY - city.extent.minY)
}

function fields(ctx: Ctx, city: City, o: StyleOptions, grass: Rgb, px: number, seen: (r: Ring) => boolean): void {
  if (!city.fields.length || !o.environment.fieldColours.length) return
  const margin = mix(shade(grass, 0.72), [86, 82, 48], 0.3)
  trace(ctx, city.fields.filter(seen))
  soften(ctx, margin, [[5, 0.25], [2.6, 0.45]])
  // One path per tone keeps thousands of furrows down to a few strokes.
  const groups = new Map<string, { colour: Rgb; rings: Ring[] }>()
  city.fields.forEach((ring, i) => {
    if (!seen(ring)) return
    const r = new Rng(o.seed, 41, i), c = r.int(0, o.environment.fieldColours.length - 1), tone = r.int(0, 2), key = `${c},${tone}`, g = groups.get(key)
    if (g) g.rings.push(ring)
    else groups.set(key, { colour: mix(shade(rgb(o.environment.fieldColours[c]!), 0.93 + tone * 0.07), grass, 0.12), rings: [ring] })
  })
  const gap = Math.max(2.8, px * 3.4)
  ctx.lineCap = 'butt'
  for (const { colour, rings } of groups.values()) {
    trace(ctx, rings)
    ctx.fillStyle = css(colour)
    ctx.fill()
    ctx.beginPath()
    for (const r of rings) furrows(ctx, r, gap)
    ctx.lineWidth = gap * 0.42
    ctx.strokeStyle = css(mix(shade(colour, 0.7), [96, 78, 48], 0.25), px < 1 ? 0.55 : 0.42)
    ctx.stroke()
  }
  ctx.lineCap = 'round'
}

/** Lines parallel to the longest side, clipped to the outline. */
function furrows(ctx: Ctx, ring: Ring, gap: number): void {
  let d: Pt = [1, 0], best = 0
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, l = dist(a, b); if (l > best) { best = l; d = unit(sub(b, a)) } })
  const n: Pt = [-d[1], d[0]], q = ring.map((p): Pt => [dot(p, d), dot(p, n)]), hi = Math.max(...q.map(p => p[1]))
  for (let t = Math.min(...q.map(p => p[1])) + gap * 0.6; t < hi - gap * 0.3; t += gap) {
    const hits: number[] = []
    q.forEach((a, i) => { const b = q[(i + 1) % q.length]!; if (a[1] > t !== b[1] > t) hits.push(a[0] + ((b[0] - a[0]) * (t - a[1])) / (b[1] - a[1])) })
    hits.sort((a, b) => a - b)
    for (let i = 0; i + 1 < hits.length; i += 2) {
      const a = hits[i]! + 1, b = hits[i + 1]! - 1
      if (b - a < 2) continue
      ctx.moveTo(d[0] * a + n[0] * t, d[1] * a + n[1] * t)
      ctx.lineTo(d[0] * b + n[0] * t, d[1] * b + n[1] * t)
    }
  }
}

function greens(ctx: Ctx, city: City, lush: Rgb, earth: Rgb, road: Rgb): void {
  const yards = yardsOf(city, obstaclesOf(city))
  for (const [k, a] of [[1, 0.2], [0.82, 0.28], [0.6, 0.35]] as const) { dots(ctx, yards, k); ctx.fillStyle = css(mix(lush, earth, 0.15), a); ctx.fill() }
  if (!city.greens.length) return
  trace(ctx, city.greens)
  ctx.fillStyle = css(lush)
  ctx.fill()
  soften(ctx, mix(lush, earth, 0.5), [[5, 0.35], [2.4, 0.5]])
  for (const g of city.greens) {
    const c = centroid(g), r = new Rng(43, c[0], c[1]), radius = Math.min(14, lineDistance(c, g, true) * 0.45)
    ctx.beginPath()
    // Winding footpaths meet at a small round place.
    for (let i = 0, k = r.int(0, g.length - 1); i < 4; i++) {
      const p = g[(k + Math.round((i * g.length) / 4)) % g.length]!, bend: Pt = [(p[0] + c[0]) / 2 + (p[1] - c[1]) * 0.16, (p[1] + c[1]) / 2 - (p[0] - c[0]) * 0.16]
      ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(bend[0], bend[1], c[0], c[1])
    }
    soften(ctx, mix(road, earth, 0.3), [[4.4, 0.35], [2.8, 0.85]])
    dots(ctx, [{ at: c, radius }], 1)
    ctx.fillStyle = css(mix(lush, [196, 206, 120], 0.22)); ctx.fill()
    soften(ctx, mix(road, earth, 0.3), [[4, 0.35], [2.4, 0.85]])
  }
}

function roads(ctx: Ctx, city: City, earth: Rgb, road: Rgb, px: number): void {
  if (!city.roads.length) return
  trace(ctx, city.roads.map(r => r.pts), false)
  const w = city.roadWidth
  soften(ctx, earth, [[w + 7, 0.2], [w + 4, 0.35], [w + 1.6, 0.6]])
  soften(ctx, road, [[w - 0.6, 0.75], [w - 2.6, 0.7]])
  if (px > 1) return
  // Two wheel ruts.
  ctx.beginPath()
  for (const { pts } of city.roads) for (const side of [-1, 1]) pts.forEach((p, i) => {
    const d = unit(sub(pts[Math.min(i + 1, pts.length - 1)]!, pts[Math.max(i - 1, 0)]!)), q: Pt = [p[0] - d[1] * side * 1.15, p[1] + d[0] * side * 1.15]
    if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1])
  })
  soften(ctx, shade(earth, 0.8), [[1.1, 0.22], [0.6, 0.25]])
}

function squares(ctx: Ctx, city: City, road: Rgb, px: number): void {
  const paved = mix(road, [172, 170, 164], 0.75)
  for (const ring of city.squares) {
    trace(ctx, [ring])
    soften(ctx, paved, [[7, 0.25], [4, 0.35]])
    ctx.fillStyle = css(paved)
    ctx.fill()
    if (px > 1) continue
    ctx.save()
    ctx.clip()
    const b = bounds([ring]), c = centroid(ring), reach = Math.hypot(b.maxX - b.minX, b.maxY - b.minY)
    ctx.beginPath()
    for (let r = 5; r < reach; r += 5) { ctx.moveTo(c[0] + r, c[1]); ctx.arc(c[0], c[1], r, 0, Math.PI * 2) }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ctx.moveTo(c[0] + Math.cos(a) * 10, c[1] + Math.sin(a) * 10); ctx.lineTo(c[0] + Math.cos(a) * reach, c[1] + Math.sin(a) * reach) }
    soften(ctx, shade(paved, 0.72), [[0.5, 0.4]])
    ctx.restore()
  }
}

function shores(ctx: Ctx, city: City, o: StyleOptions, grass: Rgb, road: Rgb): void {
  const sand = mix(road, [226, 208, 164], 0.55), mud = mix(shade(road, 0.86), grass, 0.22), bed = mix(shade(rgb(o.environment.waterColour), 0.8), [120, 110, 80], 0.3)
  const seas = () => trace(ctx, city.water), river = (add: number, c: Rgb, a: number) => {
    for (const r of city.rivers) { trace(ctx, [r.pts], false); ctx.lineWidth = Math.max(1, r.width + add); ctx.strokeStyle = css(c, a); ctx.stroke() }
  }
  if (city.rivers.length) { river(9, mud, 0.3); river(6, mud, 0.45) }
  if (city.water.length) { seas(); soften(ctx, sand, [[20, 0.25], [14, 0.4], [9, 0.7]]) }
  if (city.rivers.length) { river(3, mud, 0.9); river(-6, bed, 0.35); river(-12, bed, 0.5); river(-18, bed, 0.7) }
  if (!city.water.length) return
  // The bed darkens away from the shore: fill it, then lay lighter shallows along the edge.
  ctx.save()
  seas()
  ctx.clip()
  ctx.fillStyle = css(bed)
  ctx.fill()
  soften(ctx, sand, [[34, 0.25], [24, 0.35], [13, 0.8]])
  ctx.restore()
  if (city.rivers.length) river(-14, bed, 0.6)
}
