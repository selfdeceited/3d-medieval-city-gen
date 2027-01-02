import * as THREE from 'three'
import type { Beacon } from '../core/mesh.ts'
import type { StyleOptions } from '../core/options.ts'
import type { Air } from './air.ts'

/** Seconds for one turn of the lamp, and how the beams dip towards the ships. */
const TURN = 16, DIP = 0.02
/** Length of a beam in radii of the lamp room, and how much it widens on a metre. */
const LONG = 130, WIDER = 0.055
const TAU = Math.PI * 2, SIDES = 20, STEPS = 6

const HEAD = /* glsl */ `
attribute vec4 beacon; attribute float phase;
uniform float airTime, turning;
varying float vAlong;
const vec3 FIRE = vec3(1.0, 0.76, 0.42);
float angleNow() { return phase + turning * airTime * ${(TAU / TURN).toFixed(5)}; }
`
const TAIL = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Light of the lighthouses: beams that turn, their trail on the water and the glow of the fire. All of it is added to the picture and is no part of the model. */
export class Beams {
  readonly group = new THREE.Group()
  private readonly own = { on: { value: 0 }, turning: { value: 1 }, restless: { value: 0.12 } }
  private readonly rays: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private readonly trail: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private readonly halo: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private kind: StyleOptions['night']['lighthouse'] = 'beams'
  private count = 0
  private hidden = false

  constructor(air: Air) {
    const { airTime, airNoise, haze } = air.uniforms
    const light = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { airTime, airNoise, haze, ...this.own }, vertexShader: HEAD.replace(/const vec3 FIRE.*\n/, '') + vertexShader, fragmentShader: `uniform float airTime, on, haze; uniform sampler2D airNoise; varying float vAlong;\nconst vec3 FIRE = vec3(1.0, 0.76, 0.42);\n${fragmentShader}${TAIL}`,
    })
    const mesh = (positions: number[], index: number[], material: THREE.ShaderMaterial, order: number) => {
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      g.setIndex(index)
      const m = new THREE.Mesh(g, material)
      m.frustumCulled = false
      m.renderOrder = order
      this.group.add(m)
      return m
    }
    // Along the beam, around it and nothing: the shader bends it into a cone.
    const cone: number[] = [], sides: number[] = [], flat: number[] = [], strips: number[] = []
    for (let i = 0; i <= STEPS; i++) for (let k = 0; k <= SIDES; k++) cone.push((i / STEPS) ** 1.6, (k / SIDES) * TAU, 0)
    for (let i = 0; i < STEPS; i++) for (let k = 0; k < SIDES; k++) { const a = i * (SIDES + 1) + k, b = a + SIDES + 1; sides.push(a, b, b + 1, a, b + 1, a + 1) }
    for (let i = 0; i <= STEPS; i++) flat.push(i / STEPS, -1, 0, i / STEPS, 1, 0)
    for (let i = 0; i < STEPS; i++) { const a = i * 2; strips.push(a, a + 2, a + 3, a, a + 3, a + 1) }
    this.rays = mesh(cone, sides, light(/* glsl */ `
      varying vec3 vOut, vView; varying vec2 vDust;
      void main() {
        float a = angleNow(), t = position.x, room = beacon.w, far = t * room * ${LONG.toFixed(1)};
        vec3 way = normalize(vec3(cos(a), sin(a), -${DIP})), side = vec3(-sin(a), cos(a), 0.0), up = cross(way, side), round = side * cos(position.y) + up * sin(position.y);
        vec3 p = beacon.xyz + way * (room * 0.5 + far) + round * (room * 0.55 + far * ${WIDER});
        vec4 v = modelViewMatrix * vec4(p, 1.0);
        vAlong = t; vOut = normalize((modelViewMatrix * vec4(round - way * ${WIDER}, 0.0)).xyz); vView = v.xyz; vDust = vec2(far * 0.02 + p.z * 0.03, position.y * 0.3);
        gl_Position = projectionMatrix * v;
      }`, /* glsl */ `
      varying vec3 vOut, vView; varying vec2 vDust;
      void main() {
        // Thin at its edges, as a round body of light is.
        float body = pow(abs(dot(normalize(vOut), normalize(vView))), 1.7), dust = 0.75 + 0.5 * texture2D(airNoise, vDust + vec2(airTime * 0.006, airTime * 0.002)).r;
        float fades = pow(max(0.0, 1.0 - vAlong), 1.7) * smoothstep(0.0, 0.004, vAlong);
        // The eye in the middle of the beam does not see its skin.
        float close = smoothstep(1.0, 14.0, length(vView));
        gl_FragColor = vec4(FIRE, min(1.0, on * body * fades * dust * close * (0.14 + 0.3 * haze)));`), 4)
    this.trail = mesh(flat, strips, light(/* glsl */ `
      varying vec2 vAt; varying float vSide;
      uniform float level;
      void main() {
        float a = angleNow(), room = beacon.w, far = (0.02 + 0.98 * position.x) * room * ${(LONG * 0.9).toFixed(1)}, wide = room * 1.5 + far * ${(WIDER * 1.5).toFixed(4)};
        vec2 at = beacon.xy + vec2(cos(a), sin(a)) * far + vec2(-sin(a), cos(a)) * position.y * wide;
        vAlong = position.x; vSide = position.y; vAt = at;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, level + 0.06, 1.0);
      }`, /* glsl */ `
      varying vec2 vAt; varying float vSide;
      void main() {
        float soft = pow(max(0.0, 1.0 - vSide * vSide), 1.6), fades = smoothstep(0.0, 0.1, vAlong) * pow(max(0.0, 1.0 - vAlong), 1.3);
        // Small waves take the light and let it go.
        float n = texture2D(airNoise, vAt / 13.0 + airTime * 0.02).r * texture2D(airNoise, vAt / 5.0 - airTime * 0.031).r;
        gl_FragColor = vec4(FIRE, min(1.0, on * soft * fades * (0.04 + 0.42 * smoothstep(0.14, 0.52, n))));`), 3)
    this.trail.material.uniforms.level = { value: 0 }
    this.halo = mesh([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], light(/* glsl */ `
      varying vec2 vAt; varying float vPower;
      uniform float restless;
      void main() {
        vec4 v = modelViewMatrix * vec4(beacon.xyz, 1.0);
        vec3 eye = normalize(-v.xyz), sees = (vec4(eye, 0.0) * modelViewMatrix).xyz;
        float far = length(v.xyz), a = angleNow(), hit = abs(dot(normalize(sees.xy + 1e-4), vec2(cos(a), sin(a)))) * turning, t = airTime + phase * 7.0;
        float shiver = 1.0 + restless * (sin(t * 9.1) * 0.4 + sin(t * 14.7 + 1.3) * 0.3 + sin(t * 3.7) * 0.5);
        float flash = pow(hit, 90.0) * smoothstep(0.55, 0.0, abs(normalize(sees).z));
        vPower = shiver * (0.3 + 1.0 * flash);
        // In front of the bars of the lamp room.
        v.xyz += eye * min(far * 0.5, beacon.w * 1.5);
        v.xy += position.xy * max(beacon.w * 2.8, far * 0.009) * (0.85 + 0.15 * shiver + 0.8 * flash);
        vAt = position.xy; vAlong = 0.0;
        gl_Position = projectionMatrix * v;
      }`, /* glsl */ `
      varying vec2 vAt; varying float vPower;
      void main() {
        float d = length(vAt), core = smoothstep(0.2, 0.0, d), glow = pow(max(0.0, 1.0 - d), 2.6);
        if (d >= 1.0) discard;
        gl_FragColor = vec4(FIRE + core * 0.25, min(1.0, on * vPower * (core * 0.7 + glow * 0.42)));`), 5)
    this.group.visible = false
  }

  /** A beacon shows its two beams and one fire. */
  show(all: readonly Beacon[]): void {
    this.count = all.length
    const put = (m: Beams['rays'], twice: boolean) => {
      const g = m.geometry, list = all.flatMap((b, i) => (twice ? [0, Math.PI] : [0]).map(k => ({ b, phase: i * 2.4 + k })))
      g.dispose()
      g.setAttribute('beacon', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ b }) => [...b.at, b.room])), 4))
      g.setAttribute('phase', new THREE.InstancedBufferAttribute(new Float32Array(list.map(o => o.phase)), 1))
      g.instanceCount = list.length
    }
    put(this.rays, true); put(this.trail, true); put(this.halo, false)
    this.look()
  }

  /** `night` is 0 by day; a brighter lamp shines farther into the dark. */
  style(kind: Beams['kind'], night: number): void {
    this.kind = kind
    this.own.on.value = Math.min(1.6, night)
    this.own.turning.value = kind === 'beams' ? 1 : 0
    this.own.restless.value = kind === 'fire' ? 0.3 : kind === 'beams' ? 0.1 : 0
    this.look()
  }

  set level(z: number) { this.trail.material.uniforms.level!.value = z }
  /** A flat picture has no beams. */
  set away(on: boolean) { if (on !== this.hidden) { this.hidden = on; this.look() } }

  private look(): void {
    this.group.visible = this.count > 0 && this.own.on.value > 0.02 && !this.hidden
    this.rays.visible = this.trail.visible = this.kind === 'beams'
  }
}
