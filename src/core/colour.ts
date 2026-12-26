/** sRGB byte to linear 16-bit: the scene's vertex colours are linear, and 8 bits would band in the dark tones. */
const LINEAR = Uint16Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 65535) })
export function linear(srgb: Uint8Array): Uint16Array {
  const out = new Uint16Array(srgb.length)
  for (let i = 0; i < srgb.length; i++) out[i] = LINEAR[srgb[i]!]!
  return out
}
