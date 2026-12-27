import type { Fit } from './sources.ts'

export interface Shot { type: string; data: Buffer; size: [number, number] }
const r = (v: number) => String(Math.round(v * 100) / 100)
const href = (s: Shot) => `data:${s.type};base64,${s.data.toString('base64')}`
const label = (x: number, y: number, size: number, t: string, anchor = 'start') => `<text x="${r(x)}" y="${r(y)}" font-size="${r(size)}" text-anchor="${anchor}" font-family="sans-serif" fill="#c00018" stroke="#fff" stroke-width="${r(size / 5)}" paint-order="stroke">${t}</text>`

/** A picture that is not on the map yet, with a ruler in percent of its width and height. `part` is [left, top, size] in percent. */
export function ruled(s: Shot, part?: readonly [number, number, number]): string {
  const [w, h] = s.size, [x0, y0, k] = part ?? [0, 0, 100], box = [(x0 * w) / 100, (y0 * h) / 100, (k * w) / 100, (k * h) / 100] as const, thin = Math.max(box[2], box[3]) / 900, size = thin * 15, step = k > 60 ? 10 : k > 25 ? 5 : 2, lines: string[] = []
  for (let p = 0; p <= 100; p += step) lines.push(`<path d="M${r((p * w) / 100)} 0V${h}M0 ${r((p * h) / 100)}H${w}"/>`)
  const text = Array.from({ length: Math.floor(100 / step) + 1 }, (_, i) => i * step).flatMap(p => [p >= x0 && p < x0 + k ? label((p * w) / 100 + thin * 2, box[1] + size, size, `${p}`) : '', p > y0 && p < y0 + k ? label(box[0] + thin * 2, (p * h) / 100 - thin * 2, size, `${p}`) : ''])
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(r).join(' ')}"><image href="${href(s)}" width="${w}" height="${h}"/><g stroke="#c00018" stroke-opacity=".45" stroke-width="${r(thin)}">${lines.join('')}</g>${text.join('')}</svg>`
}
/** The picture turned and scaled so that metres of the map fit it, north up. */
const laid = (s: Shot, { middle: [x, y], across, north }: Fit): string => { const tall = (across * s.size[1]) / s.size[0]; return `<image href="${href(s)}" x="${r(-x * across)}" y="${r(-y * tall)}" width="${r(across)}" height="${r(tall)}" transform="rotate(${r(-north)})" preserveAspectRatio="none"/>` }
/** Half of a square around the middle of the map that holds the picture. */
export function reach(s: Shot, { middle: [x, y], across, north }: Fit): number {
  const tall = (across * s.size[1]) / s.size[0], a = (north * Math.PI) / 180
  return Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([u, v]) => { const p = (u! - x) * across, q = (v! - y) * tall; return [Math.abs(p * Math.cos(a) + q * Math.sin(a)), Math.abs(q * Math.cos(a) - p * Math.sin(a))] }))
}
const frame = (half: number, inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(-half)} ${r(-half)} ${r(2 * half)} ${r(2 * half)}"><rect x="${r(-half)}" y="${r(-half)}" width="${r(2 * half)}" height="${r(2 * half)}" fill="#e8e6e0"/>${inside}</svg>`
/** A picture that lies on the map, with a grid in metres. */
export function gridded(s: Shot, fit: Fit, half = reach(s, fit)): string {
  const step = [10, 25, 50, 100, 200, 250, 500, 1000, 2000].find(v => half / v <= 6) ?? 5000, size = half / 34, out: string[] = []
  for (let v = -Math.floor(half / step) * step; v <= half; v += step) out.push(`<path d="M${v} ${r(-half)}V${r(half)}M${r(-half)} ${-v}H${r(half)}" stroke="#c00018" stroke-opacity="${v ? 0.45 : 1}" stroke-width="${r(half / 500)}"/>`, label(v + size / 4, -half + size, size, `${v}`), label(-half + size / 4, -v - size / 4, size, `${v}`))
  return frame(half, laid(s, fit) + out.join(''))
}
/** The same square three times: the source, the plan over it, the plan. */
export function compared(s: Shot, fit: Fit, plan: string): [string, string, string] {
  const half = -Number(/viewBox="(\S+)/.exec(plan)![1]), body = plan.replace(/^<svg[^>]*>|<\/svg>$/g, '')
  return [frame(half, laid(s, fit)), frame(half, `${laid(s, fit)}<g opacity=".62">${body}</g>`), plan]
}
