import { drawModel } from '../models/draw.ts'
import { paint, soupOf } from '../models/paint.ts'
import type { MeshArrays } from '../../core/mesh.ts'
import { thing, type ThingKind, type UsualKind } from '../../core/things.ts'
import { Kit } from './kit.ts'
import { thingModel } from './models.ts'

/** The city hangs the boards of a signpost by itself, since each carries a name. */
function boards(): MeshArrays {
  const k = new Kit()
  k.box(-0.05, 0.05, -0.1, 1.15, 2.75, 3.15, [168, 124, 80], true)
  k.box(-0.05, 0.05, -1.05, 0.1, 2.2, 2.6, [150, 108, 68], true)
  return k.finish()
}

/** A picture of a thing for lists, drawn from the model that stands in the city: `size` squared dots, RGBA, clear around it. */
export function iconOf(kind: ThingKind, variant: number, size: number): Uint8ClampedArray<ArrayBuffer> {
  const by = 2, w = size * by, rgb = new Float32Array(w * w * 3), { model, water, variants = 1 } = thing(kind), out = new Uint8ClampedArray(size * size * 4)
  const soup = soupOf(model ? drawModel(model).meshes : [{ stuff: 'kit', arrays: thingModel(kind as UsualKind, variant % variants) }, ...(kind === 'signpost' ? [{ stuff: 'kit' as const, arrays: boards() }] : [])])
  if (!soup.stuff.length) return out
  const seen = paint(rgb, w, soup, { x: 0, y: 0, w, h: w, from: 38, up: 24 }, false)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, n = 0, dark = 0
    for (let j = 0; j < by; j++) for (let i = 0; i < by; i++) { const k = (y * by + j) * w + x * by + i, s = seen[k]; if (s === 2) { r += rgb[k * 3]!; g += rgb[k * 3 + 1]!; b += rgb[k * 3 + 2]!; n++ } else if (s === 1 && !water) dark++ }
    // The shadow is black with a quarter of the weight.
    const a = n + dark / 4, at = (y * size + x) * 4
    if (a) { out[at] = r / a; out[at + 1] = g / a; out[at + 2] = b / a; out[at + 3] = (a * 255) / (by * by) }
  }
  return out
}
