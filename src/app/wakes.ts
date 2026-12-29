import * as THREE from 'three'
import type { Pt } from '../core/geom.ts'
import type { Pier } from '../core/mesh.ts'
import type { Air } from './air.ts'
import { after, before, hook } from './hook.ts'
import type { Sea } from './sea.ts'

/** The river before a pier, beside it and behind it, metres. */
const AHEAD = 1.8, ASIDE = 3.4, BEHIND = 15
/** Slower water parts without foam. */
const CALM = 0.3

const HEAD = /* glsl */ `
uniform float current;
varying vec4 vWake;
varying float vRush;
`
// vWake: metres down the stream from the tip of the pier, metres to its side, half of its width, its length.
const FOAM = /* glsl */ `
float down = vWake.x, side = abs(vWake.y), wide = vWake.z, past = down - vWake.w, rush = vRush * current;
float t0 = fract(airTime / 3.0), t1 = fract(airTime / 3.0 + 0.5), mixing = abs(t0 * 2.0 - 1.0);
vec2 here = vWake.xy + vec2(vWake.w * 7.3, wide * 31.0), go = vec2(rush * 2.4 * 3.0, 0.0);
float coarse = mix(texture2D(airNoise, (here - go * t0) / vec2(9.0, 4.0)).r, texture2D(airNoise, (here - go * t1) / vec2(9.0, 4.0) + 0.37).r, mixing);
float fine = mix(texture2D(airNoise, (here - go * t0) / vec2(3.1, 1.7) + 0.2).r, texture2D(airNoise, (here - go * t1) / vec2(3.1, 1.7) + 0.7).r, mixing);
// Water piles up at the tip and slides along both cheeks.
float cheek = wide * clamp((down + 0.5) / max(0.6, wide * 1.5), 0.0, 1.0), off = side - cheek;
float bow = smoothstep(1.4, 0.2, abs(off - 0.2)) * smoothstep(-1.7, -0.3, down) * smoothstep(vWake.w * 0.75 + 1.5, 0.0, down);
// Two lines run apart behind it, and between them the water boils for a while.
float arm = wide + 0.35 + max(0.0, down) * 0.13, reach = ${BEHIND.toFixed(1)} * clamp(0.35 + wide * 0.55, 0.0, 1.0);
float lines = smoothstep(0.55 + 0.045 * max(0.0, down), 0.0, abs(side - arm)) * smoothstep(0.0, 2.0, down) * smoothstep(reach + vWake.w, vWake.w * 0.5, down) * 0.95;
float boil = smoothstep(wide + 0.5 + max(0.0, past) * 0.07, wide * 0.3, side) * smoothstep(-0.6, 0.4, past) * smoothstep(reach * 0.72, 0.0, past) * 0.9;
float body = max(max(bow, lines), boil), torn = smoothstep(0.66 - 0.52 * body, 0.86 - 0.44 * body, coarse * 0.5 + fine * 0.5 + 0.04);
diffuseColor.a *= torn * min(1.0, body * 1.5) * smoothstep(${CALM.toFixed(2)}, 0.85, rush) * 0.9;
if (diffuseColor.a < 0.01) discard;
`

/** Foam where a river breaks on the piers of its bridges, on water gates and at mills. It lies on the water and is no part of the model. */
export class Wakes {
  private readonly material = new THREE.MeshStandardMaterial({ color: '#e9efef', roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  mesh: THREE.Mesh | null = null

  constructor(air: Air, sea: Sea) {
    air.touch(this.material, 'still', false)
    hook(this.material, 'wakes', s => {
      Object.assign(s.uniforms, { current: sea.current })
      s.vertexShader = after(after(s.vertexShader, 'common', 'attribute vec4 wake;\nattribute float rush;\nvarying vec4 vWake;\nvarying float vRush;'), 'begin_vertex', 'vWake = wake;\nvRush = rush;')
      s.fragmentShader = before(after(s.fragmentShader, 'common', HEAD), 'alphatest_fragment', FOAM)
    })
  }

  /** A strip of water around every pier that stands in a current; null where nothing does. */
  lay(piers: readonly Pier[], flow: (p: Pt) => readonly [number, number]): THREE.Mesh | null {
    const at: number[] = [], wake: number[] = [], rush: number[] = [], index: number[] = []
    for (const { from, to, half, stir = 1 } of piers) {
      const [fx, fy] = flow([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), speed = Math.hypot(fx, fy)
      if (speed < CALM / 2) continue
      const [d, e] = [fx / speed, fy / speed], along = (to[0] - from[0]) * d + (to[1] - from[1]) * e, [a, b] = along < 0 ? [to, from] : [from, to], long = Math.abs(along), n = at.length / 3
      // A bridge seldom crosses at a right angle: the strip leans with its pier and then goes with the stream.
      const lean = Math.max(-1.5, Math.min(1.5, ((b[0] - a[0]) * -e + (b[1] - a[1]) * d) / Math.max(1, long))), w = half + ASIDE
      for (const u of [-AHEAD, 0, long, long + BEHIND]) for (const v of [-w, w]) {
        const s = v + lean * Math.max(0, Math.min(long, u))
        at.push(a[0] + d * u - e * s, a[1] + e * u + d * s, 0); wake.push(u, v, half, long); rush.push(speed * stir)
      }
      for (let i = 0; i < 3; i++) { const k = n + i * 2; index.push(k, k + 2, k + 3, k, k + 3, k + 1) }
    }
    if (!index.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
    g.setAttribute('wake', new THREE.Float32BufferAttribute(wake, 4)); g.setAttribute('rush', new THREE.Float32BufferAttribute(rush, 1)); g.setIndex(index)
    const mesh = new THREE.Mesh(g, this.material)
    mesh.receiveShadow = true
    // Always over the water, which is transparent too.
    mesh.renderOrder = 2
    return mesh
  }

  set level(z: number) { if (this.mesh) this.mesh.position.z = z + 0.035 }
}
