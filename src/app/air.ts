import * as THREE from 'three'
import type { StyleOptions } from '../core/options.ts'
import { Rng } from '../core/random.ts'
import { after, before, hook } from './hook.ts'
import { daylight, type Daylight } from './sky.ts'

/** What a kind of weather does; everything 0..1. */
export interface Sky { cover: number; overcast: number; rain: number; snowfall: number; snow: number; wet: number; fog: number; storm: boolean }
export function skyOf({ kind, power: p }: StyleOptions['weather']): Sky {
  const s: Sky = { cover: 0.08 + 0.3 * p, overcast: 0, rain: 0, snowfall: 0, snow: 0, wet: 0, fog: 0, storm: false }
  if (kind === 'cloudy') Object.assign(s, { cover: 0.5 + 0.45 * p, overcast: 0.2 + 0.5 * p })
  if (kind === 'rain') Object.assign(s, { cover: 1, overcast: 0.55 + 0.25 * p, rain: 0.25 + 0.75 * p, wet: 0.55 + 0.45 * p, fog: 0.12 + 0.2 * p })
  if (kind === 'storm') Object.assign(s, { cover: 1, overcast: 0.78 + 0.17 * p, rain: 0.6 + 0.4 * p, wet: 1, fog: 0.25, storm: true })
  if (kind === 'fog') Object.assign(s, { cover: 0.7, overcast: 0.5 + 0.3 * p, wet: 0.25, fog: 0.4 + 0.6 * p })
  if (kind === 'snow') Object.assign(s, { cover: 1, overcast: 0.4 + 0.3 * p, snowfall: 0.2 + 0.8 * p, snow: 0.43 + 0.55 * p, fog: 0.15 + 0.22 * p })
  return s
}
const FROM = { e: 0, ne: 45, n: 90, nw: 135, w: 180, sw: 225, s: 270, se: 315 }
/** Direction the wind blows to on the map. */
export function windOf({ from }: StyleOptions['weather']): readonly [number, number] { const a = ((FROM[from] + 180) * Math.PI) / 180; return [Math.cos(a), Math.sin(a)] }

/** Clouds drift at this height, metres. */
const HIGH = 900

/** Colour of the sky in any direction, shared by the dome, the water and the puddles. */
export const SKY = /* glsl */ `
uniform vec3 skyTop, skyHorizon, skyBelow, sunWay, sunTint;
uniform float clouded, cloudy, airTime, haze, starry, flash;
uniform sampler2D airNoise;
uniform vec2 cloudMove;
float cloudAt(vec2 p) {
  vec2 q = (p - cloudMove) / 3400.0;
  float n = texture2D(airNoise, q).r * 0.6 + texture2D(airNoise, q * 3.3 + 0.31).r * 0.27 + texture2D(airNoise, q * 9.7 + 0.7).r * 0.13;
  float from = mix(0.86, 0.02, clouded);
  return smoothstep(from, from + 0.3, n);
}
vec3 plainSky(vec3 d) { return mix(d.y > 0.0 ? mix(skyHorizon, skyTop, pow(d.y, 0.55)) : mix(skyHorizon, skyBelow, pow(-d.y, 0.45)), skyHorizon, haze * mix(smoothstep(0.7, 0.0, abs(d.y)), 1.0, haze * 0.8)); }
vec3 skyAt(vec3 d, vec3 eye) {
  vec3 c = plainSky(d);
  if (cloudy > 0.0 && d.y > 0.015) {
    vec2 p = vec2(eye.x, -eye.z) + vec2(d.x, -d.z) / d.y * ${HIGH.toFixed(1)}, toSun = vec2(sunWay.x, -sunWay.z);
    float k = cloudAt(p), thick = cloudAt(p + toSun * 170.0);
    vec3 lit = skyHorizon * 0.8 + sunTint * 0.36 * max(0.0, 1.0 - clouded * 0.6), dark = mix(skyTop, skyHorizon, 0.6) * 0.66;
    c = mix(c, mix(lit, dark, thick * 0.75) + flash * vec3(0.7, 0.75, 0.95) * k, k * smoothstep(0.015, 0.2, d.y) * 0.92 * (1.0 - haze * 0.8));
  }
  return c;
}
`

const SURFACE_HEAD = /* glsl */ `
${SKY}
uniform float wetness, snowing, cloudShade;
varying vec3 vAirAt;
`
/** Snow lies on what looks up, rain darkens and polishes it. */
const SURFACE = (ground: boolean, green: boolean) => /* glsl */ `
vec3 airN = inverseTransformDirection(normal, viewMatrix), airFlat = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
if (snowing > 0.0) {
  float patchy = texture2D(airNoise, vAirAt.xz / 23.0).r * 0.6 + texture2D(airNoise, vAirAt.xz / 5.0).r * 0.4;
  // From afar the small patches would show how they repeat.
  patchy = mix(patchy, 0.66 + (texture2D(airNoise, vAirAt.xz / 730.0).r - 0.5) * 0.3, smoothstep(120.0, 420.0, distance(cameraPosition, vAirAt)));
  float lies = smoothstep(0.3, 0.62, airFlat.y + (patchy - 0.5) * 0.25) * smoothstep(1.15 - snowing * 1.25, 1.5 - snowing * 1.25, patchy * 0.7 + 0.3 * airN.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.92), lies * (0.72 + 0.24 * snowing));
  roughnessFactor = mix(roughnessFactor, 0.85, lies);
  normal = normalize(mix(normal, nonPerturbedNormal, lies * 0.65));
}
if (wetness > 0.0) {
  float drenched = wetness * mix(0.4, 1.0, smoothstep(0.1, 0.7, airFlat.y));
  float pool = ${ground ? 'smoothstep(0.62, 0.74, texture2D(airNoise, vAirAt.xz / 31.0).r * 0.75 + texture2D(airNoise, vAirAt.xz / 7.0).r * 0.25) * smoothstep(0.985, 0.998, airFlat.y) * smoothstep(0.35, 0.8, wetness) * smoothstep(260.0, 90.0, distance(cameraPosition, vAirAt))' : '0.0'};
  diffuseColor.rgb *= 1.0 - 0.46 * drenched - 0.2 * pool;
  roughnessFactor = mix(mix(roughnessFactor, 0.42, drenched * 0.8), 0.08, pool);
  normal = normalize(mix(normal, nonPerturbedNormal, pool * 0.92));
  vec3 toEye = normalize(cameraPosition - vAirAt), shineN = inverseTransformDirection(normal, viewMatrix);
  float grazing = pow(1.0 - clamp(dot(toEye, shineN), 0.0, 1.0), 5.0);
  vec3 bounce = reflect(-toEye, shineN);
  bounce.y = abs(bounce.y);
  float shine = (0.03 + 0.97 * grazing) * (drenched * ${green ? '0.06' : '0.25'} + pool * 0.6);
  diffuseColor.rgb *= 1.0 - shine;
  totalEmissiveRadiance += plainSky(bounce) * shine * mix(0.9, 0.55, clouded);
}
`
const CLOUD_SHADE = /* glsl */ `
if (cloudShade > 0.0) {
  float under = 1.0 - cloudShade * cloudAt(vec2(vAirAt.x, -vAirAt.z) + vec2(sunWay.x, -sunWay.z) / max(sunWay.y, 0.2) * (${HIGH.toFixed(1)} - vAirAt.y));
  reflectedLight.directDiffuse *= under;
  reflectedLight.directSpecular *= under;
}
`
export const AIR_VERTEX = 'vec4 airAt = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nairAt = instanceMatrix * airAt;\n#endif\nvAirAt = (modelMatrix * airAt).xyz;'

/** Things that move: shaders in map space, where wind.xy is the way of the wind and wind.z its strength. */
const MOVES = {
  still: '',
  /** Grass sways by itself. */
  grass: '',
  hover: 'transformed.z += sin(airTime * 0.8 + uv.x) * uv.y;',
  tree: /* glsl */ `
#ifdef USE_INSTANCING
{
  vec2 root = instanceMatrix[3].xy;
  float size2 = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), up = max(0.0, position.z), gust = 0.55 + 0.45 * sin(airTime * 0.7 - dot(root, wind.xy) * 0.035);
  vec2 lean = wind.xy * wind.z * (0.35 * gust + 0.12 * sin(airTime * (1.7 + wind.z) + root.x * 0.7 + root.y)) + vec2(sin(airTime * 3.1 + position.y * 9.0 + root.x), cos(airTime * 2.7 + position.x * 9.0 + root.y)) * 0.045 * wind.z;
  lean *= up * up * sqrt(size2) * 0.32;
  transformed += transpose(mat3(instanceMatrix)) * vec3(lean, 0.0) / size2;
}
#endif`,
  flag: /* glsl */ `
if (uv.x > 4000.0) {
  float l = uv.x - 5000.0, side = sign(uv.y), open = smoothstep(0.0, 0.32, wind.z);
  vec2 pole = transformed.xy - vec2(-normal.y, normal.x) * side * (l + 0.05), to = wind.xy, across = vec2(-to.y, to.x);
  float a = sin(airTime * 0.9 + pole.x) * 0.16 * (1.2 - wind.z), wave = sin(l * 2.9 - airTime * (2.5 + 7.0 * wind.z) + pole.y);
  to = normalize(to + across * a);
  transformed.xy = pole + to * (0.05 + l * mix(0.22, 0.98, open)) + across * wave * 0.13 * l * (0.35 + open * 0.65);
  transformed.z -= l * (1.0 - open) * 0.95 + l * l * 0.03 * (1.0 - wind.z);
  vNormal = normalize(normalMatrix * vec3(vec2(to.y, -to.x) * side, 0.0) + normalMatrix * vec3(to * 0.35 * cos(l * 2.9 - airTime * (2.5 + 7.0 * wind.z) + pole.y), 0.0) * side);
}
#ifndef USE_INSTANCING
else if (uv.x < -4000.0) {
  float blow = wind.z * (0.42 + 0.3 * sin(airTime * 1.3 + transformed.x * 0.4) + 0.2 * sin(airTime * (3.0 + 4.0 * wind.z) + transformed.y * 3.0));
  transformed.xy += wind.xy * blow * uv.y;
  transformed.z += blow * blow * uv.y * 0.3;
}
#endif`,
  cloth: /* glsl */ `
#ifdef USE_INSTANCING
if (uv.x < -260.0 && uv.x > -300.0) {
  vec2 root = instanceMatrix[3].xy;
  float blow = wind.z * (0.42 + 0.3 * sin(airTime * 1.3 + root.x) + 0.2 * sin(airTime * (3.0 + 4.0 * wind.z) + position.y * 3.0 + uv.y * 2.0));
  transformed.xy += transpose(mat2(instanceMatrix)) * wind.xy * blow * uv.y;
  transformed.z += blow * blow * uv.y * 0.3;
}
#endif`,
}

/** Seamless noise: r = value, evenly spread over 0..1; g and b = its slope. */
function noise(): THREE.DataTexture {
  const n = 256, v = new Float32Array(n * n), r = new Rng(77, 1)
  for (const [grid, weight] of [[4, 0.5], [8, 0.26], [16, 0.13], [32, 0.07], [64, 0.04]] as const) {
    const g = Float32Array.from({ length: grid * grid }, () => r.next()), smooth = (t: number) => t * t * (3 - 2 * t)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const a = (x / n) * grid, b = (y / n) * grid, i = Math.floor(a), j = Math.floor(b), s = smooth(a - i), t = smooth(b - j), at = (p: number, q: number) => g[((q % grid) * grid) + (p % grid)]!
      v[y * n + x]! += weight * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t)
    }
  }
  const order = [...v.keys()].sort((a, b) => v[a]! - v[b]!), even = new Float32Array(n * n), out = new Uint8Array(n * n * 4)
  order.forEach((k, i) => { even[k] = i / order.length })
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x, dx = even[y * n + ((x + 1) % n)]! - even[y * n + ((x + n - 1) % n)]!, dy = even[((y + 1) % n) * n + x]! - even[((y + n - 1) % n) * n + x]!
    out.set([even[k]! * 255, Math.max(0, Math.min(255, 128 + dx * 700)), Math.max(0, Math.min(255, 128 + dy * 700)), 255], k * 4)
  }
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const ACTORS = { rain: 7000, puffs: 6 }

/** Sky, weather and wind: one set of numbers that every shader of the scene reads. */
export class Air {
  readonly uniforms = {
    skyTop: { value: new THREE.Color() }, skyHorizon: { value: new THREE.Color() }, skyBelow: { value: new THREE.Color() }, sunWay: { value: new THREE.Vector3(0, 1, 0) }, sunTint: { value: new THREE.Color() },
    clouded: { value: 0.2 }, cloudy: { value: 1 }, airTime: { value: 0 }, haze: { value: 0 }, starry: { value: 0 }, flash: { value: 0 }, airNoise: { value: noise() as THREE.Texture }, cloudMove: { value: new THREE.Vector2() },
    wetness: { value: 0 }, snowing: { value: 0 }, cloudShade: { value: 0 }, wind: { value: new THREE.Vector3(1, 0, 0.3) },
  }
  readonly fog = new THREE.FogExp2(0xffffff, 0)
  readonly dome: THREE.Mesh
  /** Rain, snow and smoke; left out of reflections. */
  readonly drifting = new THREE.Group()
  private readonly fall: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private readonly smoke: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private readonly done = new WeakSet<THREE.Material>()
  private sky: Sky = skyOf({ kind: 'clear', power: 0.5, wind: 0.3, from: 'w' })
  private clouds = true
  private nextFlash = 6
  /** Light of the sky without lightning. */
  private calm = 1

  constructor() {
    const u = this.uniforms
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: u,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir;
        ${SKY}
        void main(){
          vec3 d = normalize(vDir), c = skyAt(d, cameraPosition);
          float veil = cloudy > 0.0 && d.y > 0.015 ? cloudAt(vec2(cameraPosition.x, -cameraPosition.z) + vec2(d.x, -d.z) / d.y * ${HIGH.toFixed(1)}) : clouded * 0.8, open = (1.0 - veil * 0.95) * (1.0 - haze) * smoothstep(-0.03, 0.05, d.y), near = max(dot(d, sunWay), 0.0);
          // The sun by day, the moon and the stars by night.
          float disc = smoothstep(cos(0.021), cos(0.0165), near);
          c += sunTint * open * (disc * mix(9.0, 2.2, starry) + pow(near, 700.0) * 0.5 + pow(near, 24.0) * 0.12 * (1.0 - starry));
          if (starry > 0.0 && d.y > 0.0) {
            vec3 q = d * 210.0, cell = floor(q);
            float h = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55), glint = smoothstep(0.42, 0.05, length(fract(q) - 0.5));
            c += vec3(0.8, 0.88, 1.0) * step(0.985, h) * glint * (0.4 + 40.0 * (h - 0.985)) * starry * open * smoothstep(0.0, 0.25, d.y);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.dome.renderOrder = -1
    this.dome.frustumCulled = false

    const quad = (count: number, seeds: (r: Rng) => number[]) => {
      const g = new THREE.InstancedBufferGeometry(), r = new Rng(5, count)
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      const all = Array.from({ length: count }, () => seeds(r))
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(all.flat()), all[0]?.length ?? 4))
      g.instanceCount = count
      return g
    }
    const particles = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, ...uniforms }, vertexShader, fragmentShader })
    this.fall = new THREE.Mesh(quad(ACTORS.rain, r => [r.next(), r.next(), r.next(), r.next()]), particles(/* glsl */ `
      attribute vec4 seed; uniform float airTime, room, white, speed; uniform vec3 wind; varying vec2 vAt; varying float vFade;
      void main() {
        float k = room / 40.0;
        vec3 fall = (white > 0.5 ? vec3(wind.x * wind.z * 5.0, -1.5 - seed.w * 0.7, -wind.y * wind.z * 5.0) : vec3(wind.x * wind.z * 13.0, -19.0 - seed.w * 5.0, -wind.y * wind.z * 13.0)) * k;
        vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * room * 0.42, middle = cameraPosition + ahead;
        vec3 p = seed.xyz * room + fall * airTime;
        if (white > 0.5) p += vec3(sin(airTime * 0.9 + seed.w * 40.0), 0.0, cos(airTime * 0.7 + seed.z * 40.0)) * 0.5 * k;
        p = mod(p - middle, room) - room * 0.5 + middle;
        vec3 toEye = normalize(cameraPosition - p), along = white > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(fall), across = normalize(cross(along, toEye));
        if (white > 0.5) along = cross(toEye, across);
        float size = (white > 0.5 ? 0.014 + 0.018 * seed.w : 0.0055) * k;
        p += across * position.x * size + along * position.y * (white > 0.5 ? size : (0.26 + 0.2 * seed.w) * k);
        vAt = position.xy;
        float far = distance(p, cameraPosition);
        vFade = smoothstep(1.5 * k, 7.0 * k, far) * smoothstep(room * 0.9, room * 0.4, far);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, /* glsl */ `
      uniform vec3 skyHorizon; uniform float white, flash; varying vec2 vAt; varying float vFade;
      void main() {
        float a = white > 0.5 ? smoothstep(1.0, 0.35, length(vAt)) * 0.9 : max(0.0, 1.0 - abs(vAt.x)) * smoothstep(1.0, 0.2, abs(vAt.y)) * 0.42;
        gl_FragColor = vec4(skyHorizon * (white > 0.5 ? 1.25 : 1.1) + (white > 0.5 ? 0.05 : 0.03) + flash * 0.3, a * vFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { room: { value: 40 }, white: { value: 0 } }))
    this.smoke = new THREE.Mesh(quad(0, () => [0, 0, 0, 0]), particles(/* glsl */ `
      attribute vec4 seed; uniform float airTime; uniform vec3 wind; varying vec2 vAt; varying float vThin, vSeed;
      void main() {
        float t = fract(seed.w + airTime / 11.0), lift = t * (7.5 - 4.5 * wind.z);
        vec3 p = vec3(seed.x, seed.z + lift, -seed.y);
        p.xz += vec2(wind.x, -wind.y) * wind.z * (t * 5.0 + t * t * 15.0) + vec2(sin(t * 6.0 + seed.w * 50.0), cos(t * 5.0 + seed.w * 70.0)) * 0.45 * t;
        vThin = smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - t);
        vAt = position.xy; vSeed = seed.w;
        vec4 v = viewMatrix * vec4(p, 1.0);
        v.xy += position.xy * (0.3 + 1.9 * t);
        gl_Position = projectionMatrix * v;
      }`, /* glsl */ `
      uniform vec3 skyHorizon, sunTint; uniform sampler2D airNoise; varying vec2 vAt; varying float vThin, vSeed;
      void main() {
        float a = smoothstep(1.0, 0.1, length(vAt)) * (0.35 + texture2D(airNoise, vAt * 0.12 + vSeed * 7.0).r) * vThin * 0.42;
        if (a < 0.004) discard;
        gl_FragColor = vec4(skyHorizon * 0.55 + sunTint * 0.16, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, {}))
    for (const m of [this.fall, this.smoke]) { m.frustumCulled = false; m.renderOrder = 3 }
    this.fall.visible = this.smoke.visible = false
    this.drifting.add(this.smoke, this.fall)
  }

  /** Lets the weather act on a material; `move` says how it answers the wind. */
  touch(m: THREE.Material, move: keyof typeof MOVES = 'still', ground = false): void {
    if (this.done.has(m)) return
    this.done.add(m)
    hook(m, `air ${move}${ground ? ' ground' : ''}`, s => {
      Object.assign(s.uniforms, this.uniforms)
      s.vertexShader = after(after(after(s.vertexShader, 'common', 'uniform float airTime;\nuniform vec3 wind;\nvarying vec3 vAirAt;'), 'begin_vertex', MOVES[move]), 'project_vertex', AIR_VERTEX)
      s.fragmentShader = after(before(after(s.fragmentShader, 'common', SURFACE_HEAD), 'lights_physical_fragment', SURFACE(ground, move === 'tree' || move === 'grass')), 'lights_fragment_end', CLOUD_SHADE)
    })
  }

  set(weather: StyleOptions['weather'], clouds: boolean): void {
    this.sky = skyOf(weather)
    this.clouds = clouds
    const u = this.uniforms, [x, y] = windOf(weather)
    u.wind.value.set(x, y, weather.wind)
    u.clouded.value = this.sky.cover
    u.cloudy.value = clouds ? 1 : 0
    u.wetness.value = this.sky.wet
    u.snowing.value = this.sky.snow
  }

  get rain(): number { return this.sky.rain }
  get overcast(): number { return this.sky.overcast }

  /** Light and colours for an hour under the present weather. `dim` darkens the night. */
  daylight(hour: number, dark: number): Daylight {
    const d = daylight(hour), dim = 1 - dark * 0.85 * d.night, o = this.sky.overcast, u = this.uniforms
    d.sunIntensity *= dim * (1 - 0.9 * o)
    d.skyIntensity *= dim * (1 + 0.12 * o)
    // Under clouds the sky loses its colour and most of its light.
    for (const c of [d.top, d.horizon, d.below]) { const g = c.r * 0.25 + c.g * 0.6 + c.b * 0.15; c.lerp(new THREE.Color(g * 0.97, g, g * 1.05), o * 0.9).multiplyScalar(dim * (1 - 0.3 * o)) }
    d.skyColour.lerp(new THREE.Color(0.75, 0.8, 0.86), o * 0.6)
    u.skyTop.value.copy(d.top); u.skyHorizon.value.copy(d.horizon); u.skyBelow.value.copy(d.below)
    u.sunWay.value.copy(d.direction)
    u.sunTint.value.copy(d.sunColour).multiplyScalar(d.sunIntensity / 3.6)
    u.starry.value = Math.max(0, d.night - 0.35) / 0.65
    u.haze.value = Math.min(1, this.sky.fog * 1.15)
    u.cloudShade.value = this.clouds ? 0.72 * Math.max(0, 1 - o * 1.4) : 0
    this.calm = d.skyIntensity
    this.fog.color.copy(d.horizon)
    return d
  }

  /** `far` = distance to what the camera looks at; seen from high above the fog is thinner, or the city would vanish. */
  look(far: number, onFoot: boolean): void {
    const f = this.sky.fog, sight = f > 0 ? Math.max(2400 * (1 - f) ** 2 + 55, onFoot ? 0 : far * (3.4 - 1.9 * f)) : Math.max(16000, far * 10)
    this.fog.density = 1.73 / sight
    this.fall.material.uniforms.room!.value = onFoot ? 40 : Math.max(40, far * 0.5)
  }

  /** Moves everything on; returns the light of the sky now, lightning included. */
  step(seconds: number, moving: boolean): number {
    const u = this.uniforms, w = u.wind.value
    if (moving) {
      u.airTime.value += seconds
      const v = (4 + 34 * w.z) * seconds
      u.cloudMove.value.set((u.cloudMove.value.x + w.x * v) % 340000, (u.cloudMove.value.y + w.y * v) % 340000)
      // One soft pulse now and then, never a flicker.
      if (this.sky.storm && (this.nextFlash -= seconds) < 0) { u.flash.value = 0.5 + Math.random() * 0.5; this.nextFlash = 7 + Math.random() * 14 }
    }
    u.flash.value = this.sky.storm && moving ? u.flash.value * Math.exp(-seconds * 3.2) : 0
    const { rain, snowfall } = this.sky, n = Math.max(rain, snowfall)
    this.fall.visible = n > 0 && moving
    this.fall.geometry.instanceCount = Math.round(ACTORS.rain * n)
    this.fall.material.uniforms.white!.value = snowfall > 0 ? 1 : 0
    return this.calm * (1 + u.flash.value * 1.6)
  }

  /** Smoke over a part of the chimneys. */
  kindle(mouths: readonly (readonly [number, number, number])[]): void {
    const g = this.smoke.geometry, n = mouths.length * ACTORS.puffs, seeds = new Float32Array(n * 4)
    mouths.forEach((m, i) => { for (let k = 0; k < ACTORS.puffs; k++) seeds.set([m[0], m[1], m[2], ((i * 0.618) % 1 + k / ACTORS.puffs) % 1], (i * ACTORS.puffs + k) * 4) })
    g.dispose()
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
    g.instanceCount = n
    this.smoke.visible = n > 0
  }
}
