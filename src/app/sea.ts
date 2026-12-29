import * as THREE from 'three'
import type { Cuts } from '../core/cuts.ts'
import type { Pool } from '../core/land.ts'
import type { StyleOptions } from '../core/options.ts'
import { AIR_VERTEX, SKY, type Air } from './air.ts'
import { after, hook } from './hook.ts'
import type { Shape } from './scene.ts'

const HEAD = /* glsl */ `
${SKY}
uniform sampler2D flowMap, mirror;
uniform mat4 mirrorAt;
uniform vec4 flowBox;
uniform vec3 wind;
uniform float waterAt, waves, current, mirrorOn, downpour;
varying vec3 vAirAt;
varying float vStill;
// Slope of the ripples; long waves go with the wind, short ones cross them.
vec2 ripple(vec2 p) {
  vec2 go = wind.xy * airTime;
  return (texture2D(airNoise, p / 61.0 - go * 0.021).gb - 0.502) * 1.1 + (texture2D(airNoise, p / 19.0 - go * 0.05 + 0.4).gb - 0.502) * 0.9 + (texture2D(airNoise, vec2(p.y, -p.x) / 7.3 - go.yx * 0.06).gb - 0.502) * 0.6;
}
float foamy;
`
const NORMAL = /* glsl */ `
vec2 seaAt = vec2(vAirAt.x, -vAirAt.z);
vec4 land = texture2D(flowMap, (seaAt - flowBox.xy) * flowBox.zw);
// The sea does not run below a pond.
if (land.b > 0.01 && vStill < 0.5) discard;
float deep = max(0.0, mix(waterAt, vAirAt.y, vStill) - land.a), level = step(0.5, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y);
vec2 run = land.rg * current * 2.4;
float t0 = fract(airTime / 5.0), t1 = fract(airTime / 5.0 + 0.5), blend = abs(t0 * 2.0 - 1.0), speed = length(run);
// The pattern is carried along and swapped before it is torn apart.
vec2 slopes = mix(ripple(seaAt - run * t0 * 5.0), ripple(seaAt - run * t1 * 5.0 + 17.0), blend);
float rough = waves * mix(1.0, 0.4, vStill) * (0.1 + 0.6 * wind.z) * smoothstep(0.0, 1.2, deep) + speed * 0.13;
vec2 lean = slopes * rough + (texture2D(airNoise, seaAt / 1.9 + vec2(airTime * 0.9, -airTime * 1.1)).gb - 0.502) * downpour * 0.35;
vec3 seaN = normalize(vec3(-lean.x, 1.0, lean.y));
if (level > 0.5) normal = normalize((viewMatrix * vec4(seaN, 0.0)).xyz);

// Colour of the depth, clear shallows, foam where small waves run out.
float body = smoothstep(0.0, 1.9, deep), torn = mix(texture2D(airNoise, (seaAt - run * t0 * 5.0) / 6.0).r, texture2D(airNoise, (seaAt - run * t1 * 5.0) / 6.0 + 0.3).r, blend);
float fine = texture2D(airNoise, seaAt / 2.3 + slopes * 0.12).r;
float lap = 0.16 + 0.1 * sin(airTime * 0.9 + torn * 6.0 + (seaAt.x + seaAt.y) * 0.05), crest = smoothstep(0.75, 1.3, length(slopes) * rough * 3.2) * smoothstep(0.35, 0.9, wind.z);
foamy = level * clamp(smoothstep(lap + 0.16, lap - 0.06, deep) * smoothstep(0.38, 0.72, torn * 0.45 + fine * 0.55) * min(1.0, 0.35 + waves * 0.5) + smoothstep(0.8, 0.98, torn) * smoothstep(0.9, 2.2, speed) * 0.5 * smoothstep(0.46, 0.6, texture2D(airNoise, (seaAt - run * airTime * 0.12) / 71.0).r) + crest * 0.6, 0.0, 1.0) * (1.0 - 0.85 * vStill);
diffuseColor.rgb = mix(mix(diffuseColor.rgb * 1.35 + vec3(0.02, 0.05, 0.04), diffuseColor.rgb * 0.62, body), vec3(0.82, 0.87, 0.88), foamy * 0.85);

vec3 toEye = normalize(cameraPosition - vAirAt), bounce = reflect(-toEye, seaN);
bounce.y = abs(bounce.y);
float facing = clamp(dot(toEye, seaN), 0.0, 1.0), sheen = (0.02 + 0.98 * pow(1.0 - facing, 5.0)) * level * (1.0 - foamy);
vec3 seen = skyAt(normalize(bounce), vAirAt);
if (mirrorOn > 0.5 && vStill < 0.5) {
  vec4 spot = mirrorAt * vec4(vAirAt, 1.0);
  vec4 there = texture2D(mirror, spot.xy / spot.w + lean * vec2(0.09, 0.16));
  seen = mix(seen, there.rgb / max(there.a, 0.001), there.a);
}
diffuseColor.a = max(mix(0.3, 0.93, body), max(sheen, foamy * 0.9));
if (level < 0.5) diffuseColor.a = 0.86;
`

/** The water of the city: current, waves, foam, tides and reflections. */
export class Sea {
  readonly material = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0, transparent: true })
  private readonly own = {
    flowMap: { value: null as THREE.Texture | null }, flowBox: { value: new THREE.Vector4(0, 0, 1, 1) }, mirror: { value: null as THREE.Texture | null }, mirrorAt: { value: new THREE.Matrix4() },
    waterAt: { value: 0 }, waves: { value: 1 }, current: { value: 1 }, mirrorOn: { value: 0 }, downpour: { value: 0 },
  }
  private readonly eye = new THREE.PerspectiveCamera()
  private readonly plane = new THREE.Vector4()
  private target: THREE.WebGLRenderTarget | null = null

  constructor(air: Air) {
    hook(this.material, 'sea', s => {
      Object.assign(s.uniforms, air.uniforms, this.own)
      s.vertexShader = after(after(s.vertexShader, 'common', '// Ponds have it, the sea does not.\nattribute float still;\nvarying float vStill;\nvarying vec3 vAirAt;'), 'project_vertex', `${AIR_VERTEX}\nvStill = still;`)
      s.fragmentShader = after(after(after(s.fragmentShader, 'common', HEAD), 'normal_fragment_maps', NORMAL), 'emissivemap_fragment', 'totalEmissiveRadiance += seen * sheen;\nroughnessFactor = mix(roughnessFactor, 0.9, foamy);')
    })
  }

  style({ water, environment, weather }: StyleOptions, rain: number): void {
    this.material.color.set(environment.waterColour)
    this.own.waves.value = water.waves * (weather.wind === 0 ? 0.35 : 1)
    this.own.current.value = water.flow
    this.own.downpour.value = rain
  }

  /** Speed of the rivers as the user set it. */
  get current(): { value: number } { return this.own.current }
  set level(z: number) { this.own.waterAt.value = z }
  get level(): number { return this.own.waterAt.value }

  /** Depth, current and ponds for every point of the ground. */
  land({ x0, y0, cell, nx, ny }: Shape, heights: Float32Array, flow: Float32Array | null, pools: readonly Pool[], cuts: Cuts | null = null): void {
    const data = new Uint16Array(nx * ny * 4), half = THREE.DataUtils.toHalfFloat
    for (let k = 0; k < heights.length; k++) { data[k * 4] = half(flow?.[k * 2] ?? 0); data[k * 4 + 1] = half(flow?.[k * 2 + 1] ?? 0); data[k * 4 + 3] = half(heights[k]!) }
    for (const o of pools) for (const k of o.cells) for (const q of [k, k + 1, k + nx, k + nx + 1]) if (heights[q]! < o.z) data[q * 4 + 2] = half(1)
    cuts?.marks.forEach((on, k) => { if (on) for (const q of [k, k + 1, k + nx, k + nx + 1]) data[q * 4 + 2] = half(1) })
    const t = new THREE.DataTexture(data, nx, ny, THREE.RGBAFormat, THREE.HalfFloatType)
    t.magFilter = t.minFilter = THREE.LinearFilter
    t.needsUpdate = true
    this.own.flowMap.value?.dispose()
    this.own.flowMap.value = t
    this.own.flowBox.value.set(x0 - cell / 2, y0 - cell / 2, 1 / (nx * cell), 1 / (ny * cell))
  }

  /** Draws what stands above the water as seen from below its surface; null switches reflections off. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera | null, size: THREE.Vector2): void {
    this.own.mirrorOn.value = camera ? 1 : 0
    if (!camera) { this.target?.dispose(); this.target = null; return }
    const w = Math.max(1, size.x >> 1), h = Math.max(1, size.y >> 1)
    if (!this.target || this.target.width !== w || this.target.height !== h) { this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 }); this.own.mirror.value = this.target.texture }
    camera.updateMatrixWorld()
    const { eye } = this, z = this.level, up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), sight = camera.getWorldDirection(new THREE.Vector3()), p = camera.position
    eye.position.set(p.x, 2 * z - p.y, p.z)
    eye.up.set(up.x, -up.y, up.z)
    eye.lookAt(eye.position.x + sight.x, eye.position.y - sight.y, eye.position.z + sight.z)
    eye.near = camera.near; eye.far = camera.far
    eye.updateMatrixWorld()
    // A renderer with reversed depth marks its cameras; this one gets its lens ready made and must not be fitted again.
    Object.assign(eye, { _reversedDepth: camera.reversedDepth })
    const m = eye.projectionMatrix.copy(camera.projectionMatrix).elements
    m[8]! *= -1
    this.own.mirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    // The near side of the lens lies on the water, so nothing below it gets into the picture.
    const c = this.plane.set(0, 1, 0, -z + 0.05).applyMatrix4(eye.matrixWorld.clone().transpose()), a = 1 / (((Math.sign(c.x) + m[8]!) / m[0]!) * c.x + ((Math.sign(c.y) + m[9]!) / m[5]!) * c.y - c.z + c.w / camera.far)
    if (camera.reversedDepth) { m[2] = -a * c.x; m[6] = -a * c.y; m[10] = -1 - a * c.z; m[14] = -a * c.w } else { m[2] = 2 * a * c.x; m[6] = 2 * a * c.y; m[10] = 2 * a * c.z + 1; m[14] = 2 * a * c.w }
    const shadows = renderer.shadowMap.needsUpdate
    renderer.shadowMap.needsUpdate = false
    const colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(scene, eye)
    renderer.setRenderTarget(null)
    renderer.setClearColor(colour, alpha)
    renderer.shadowMap.needsUpdate = shadows
  }
}
