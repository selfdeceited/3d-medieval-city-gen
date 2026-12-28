import * as THREE from 'three'
import { drawn, GRADES, type Graphics, type Look } from './graphics.ts'
import { paperShader } from './paper.ts'

const VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const LEVELS = 6

const DEPTH = /* glsl */ `
uniform sampler2D depth; uniform mat4 unproject; uniform float reversed;
bool isSky(float d) { return reversed > 0.5 ? d < 1e-7 : d > 0.9999999; }
vec3 viewAt(vec2 uv, float d) { vec4 p = unproject * vec4(uv * 2.0 - 1.0, reversed > 0.5 ? d : d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
`
/** Share of the open sky around a point, from the depth of its neighbours. */
const CORNERS = /* glsl */ `
varying vec2 vUv; uniform vec2 texel, shape; uniform float radius, zoom;
${DEPTH}
vec3 at(vec2 uv) { return viewAt(uv, textureLod(depth, uv, 0.0).r); }
void main() {
  float d = texture2D(depth, vUv).r;
  if (isSky(d)) { gl_FragColor = vec4(1.0, 1e5, 0.0, 1.0); return; }
  vec3 p = viewAt(vUv, d), r = at(vUv + vec2(texel.x, 0.0)) - p, l = p - at(vUv - vec2(texel.x, 0.0)), u = at(vUv + vec2(0.0, texel.y)) - p, b = p - at(vUv - vec2(0.0, texel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float reach = min(radius * zoom / -p.z, 0.11), turn = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))), shut = 0.0;
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + 0.5) / 14.0, a = turn + float(i) * 2.39996;
    vec3 q = at(vUv + vec2(cos(a), sin(a)) * shape * sqrt(k) * reach) - p;
    float far2 = dot(q, q);
    shut += max(0.0, dot(q, n) / sqrt(far2 + 1e-4) - 0.12) * max(0.0, 1.0 - far2 / (radius * radius));
  }
  gl_FragColor = vec4(clamp(1.0 - shut * 2.3 / 14.0, 0.0, 1.0), -p.z, 0.0, 1.0);
}`
const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D source; uniform vec2 texel; uniform float first;
vec3 take(vec2 o) { vec3 c = min(texture2D(source, vUv + o * texel).rgb, vec3(24.0)); if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.95, 1.9, l) / (1.0 + l * 0.12); } return c; }
void main() { gl_FragColor = vec4(take(vec2(0.0)) * 0.25 + (take(vec2(-1.0)) + take(vec2(1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, 1.0))) * 0.125 + (take(vec2(1.6, 0.0)) + take(vec2(-1.6, 0.0)) + take(vec2(0.0, 1.6)) + take(vec2(0.0, -1.6))) * 0.0625, 1.0); }`
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D source; uniform vec2 texel;
vec3 take(float x, float y) { return texture2D(source, vUv + vec2(x, y) * texel).rgb; }
void main() { gl_FragColor = vec4((take(-1.0, -1.0) + take(1.0, -1.0) + take(-1.0, 1.0) + take(1.0, 1.0) + 2.0 * (take(-1.0, 0.0) + take(1.0, 0.0) + take(0.0, 1.0) + take(0.0, -1.0)) + 4.0 * take(0.0, 0.0)) / 16.0 * 0.85, 1.0); }`
/** Light of the open sky around the sun, smeared away from it. */
const BEAMS = /* glsl */ `
varying vec2 vUv; uniform sampler2D source; uniform vec3 sun; uniform vec2 shape;
${DEPTH}
void main() {
  vec2 way = (sun.xy - vUv) / 26.0, p = vUv; vec3 sum = vec3(0.0); float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))); p += way * jitter;
  for (int i = 0; i < 24; i++) { if (isSky(textureLod(depth, p, 0.0).r)) sum += min(textureLod(source, p, 0.0).rgb, vec3(3.0)) * smoothstep(0.5, 0.0, length((p - sun.xy) * shape)); p += way; }
  gl_FragColor = vec4(sum / 24.0 * sun.z, 1.0);
}`
const FINISH = /* glsl */ `
varying vec2 vUv; uniform sampler2D source, corners, glow, beams; uniform vec2 texel; uniform vec4 page; uniform float cornersOn, glowOn, exposure, fogged; uniform int grade;
${DEPTH}
void main() {
  vec3 c = texture2D(source, vUv).rgb;
  if (cornersOn > 0.5) {
    float d = texture2D(depth, vUv).r;
    if (!isSky(d)) {
      float z = -viewAt(vUv, d).z, sum = 0.0, all = 0.0;
      // Only neighbours at the same distance count, so shade does not creep over edges.
      for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 a = texture2D(corners, vUv + (vec2(x, y) + 0.5) * texel * 2.0).rg; float w = 1.0 / (0.02 + abs(a.g - z) / z * 12.0); sum += a.r * w; all += w; }
      c *= mix(1.0, 0.16 + 0.84 * pow(sum / all, 1.25), exp(-pow(fogged * z, 2.0)));
    }
  }
  if (glowOn > 0.5) c += texture2D(glow, vUv).rgb * 0.34 + texture2D(beams, vUv).rgb * 0.36;
  c = clamp(c * exposure, 0.0, 8.0);
  // Only the brightest light is bent, so chosen colours stay as they are.
  vec3 over = max(c - 0.82, 0.0); c = min(c, 0.82) + 0.18 * (1.0 - exp(-over / 0.18 * 0.8));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (grade == 1) c *= vec3(1.07, 1.0, 0.86);
  if (grade == 2) c = mix(vec3(l), c, 0.88) * vec3(0.9, 1.0, 1.12);
  if (grade == 3) { c = mix(vec3(l), c, 1.08); c = mix(c * vec3(0.84, 1.0, 1.12), c * vec3(1.1, 1.0, 0.88), smoothstep(0.02, 0.45, l)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.35); c *= 1.0 - 0.3 * pow(length((gl_FragCoord.xy + page.xy) / page.zw - 0.5) * 1.35, 3.0); }
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c));
  gl_FragColor = vec4(c + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) / 255.0, 1.0);
}`

const float = (w: number, h: number, more: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...more })

/** A sheet the picture lies on, in pixels: where the first pixel of this piece is, the size of the whole and the width of the pen. */
export interface Sheet { x: number; y: number; w: number; h: number; line: number }

/** Finishing touches on the whole picture: shade in corners, shine, sunbeams, colour and the pen of a draughtsman. */
export class Post {
  private readonly renderer: THREE.WebGLRenderer
  private readonly screen = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)))
  private readonly camera = new THREE.OrthographicCamera()
  private readonly scene = new THREE.Scene()
  private picture: THREE.WebGLRenderTarget | null = null
  private targets: { corners: THREE.WebGLRenderTarget; beams: THREE.WebGLRenderTarget; glow: THREE.WebGLRenderTarget[] } | null = null
  /** The finished picture, before it is drawn by hand. */
  private clean: THREE.WebGLRenderTarget | null = null
  private readonly passes = Object.fromEntries(Object.entries({ corners: CORNERS, down: DOWN, up: UP, beams: BEAMS, finish: FINISH, paper: paperShader(DEPTH) }).map(([k, fragmentShader]) => [k, new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
    ...(k === 'up' ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : {}),
    uniforms: Object.fromEntries(['source', 'depth', 'corners', 'glow', 'beams', 'texel', 'unproject', 'reversed', 'radius', 'zoom', 'first', 'sun', 'shape', 'cornersOn', 'glowOn', 'exposure', 'fogged', 'grade', 'page', 'line', 'lines', 'worn'].map(n => [n, { value: null as unknown }])),
  })])) as unknown as Record<'corners' | 'down' | 'up' | 'beams' | 'finish' | 'paper', THREE.ShaderMaterial>

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer
    this.screen.frustumCulled = false
    this.scene.add(this.screen)
  }

  static wanted(g: Graphics): boolean { return g.corners || g.glow || g.mirror || g.grade !== 'natural' }

  private fit(w: number, h: number): void {
    if (this.picture?.width === w && this.picture.height === h) return
    this.free()
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType), half = (k: number): [number, number] => [Math.max(1, w >> k), Math.max(1, h >> k)]
    this.picture = float(w, h, { samples: 4, depthBuffer: true, depthTexture })
    this.targets = { corners: float(...half(1), { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), beams: float(...half(2)), glow: Array.from({ length: LEVELS }, (_, i) => float(...half(i + 1))) }
  }

  /** Gives the memory back while the plain picture is enough. */
  free(): void {
    this.picture?.depthTexture?.dispose()
    this.picture?.dispose()
    if (this.targets) for (const t of [this.targets.corners, this.targets.beams, ...this.targets.glow]) t.dispose()
    this.clean?.dispose()
    this.picture = this.targets = this.clean = null
  }

  private run(name: keyof Post['passes'], to: THREE.WebGLRenderTarget | null, values: Record<string, unknown>): void {
    const m = this.passes[name]
    for (const [k, v] of Object.entries(values)) m.uniforms[k]!.value = v
    this.screen.material = m
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.scene, this.camera)
  }

  /** What the scene is drawn into; programs made for another target would have to be made again. */
  get canvas(): THREE.WebGLRenderTarget {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.fit(size.x, size.y)
    return this.picture!
  }

  /** Colour and pen for a picture that is ready in `from`, which keeps its depth. Without `to` it goes to the screen. */
  finish(from: THREE.WebGLRenderTarget, camera: THREE.Camera, look: Look, fog: number, sheet: Sheet, to: THREE.WebGLRenderTarget | null = null, more: Record<string, unknown> = { cornersOn: 0, glowOn: 0 }): void {
    const { width, height } = from, pen = drawn(look.grade), grade = GRADES.findIndex(([k]) => k === look.grade)
    const all = { depth: from.depthTexture, unproject: camera.projectionMatrixInverse, reversed: this.renderer.capabilities.reversedDepthBuffer ? 1 : 0, texel: new THREE.Vector2(1 / width, 1 / height), fogged: fog, grade, page: new THREE.Vector4(sheet.x, sheet.y, sheet.w, sheet.h) }
    if (pen && (this.clean?.width !== width || this.clean.height !== height)) { this.clean?.dispose(); this.clean = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false }) }
    this.run('finish', pen ? this.clean : to, { ...all, source: from.texture, exposure: this.renderer.toneMappingExposure, ...more })
    if (pen) this.run('paper', to, { ...all, source: this.clean!.texture, line: sheet.line, lines: look.lines, worn: look.worn ? 1 : 0 })
  }

  /** `sheet` is the part of the screen that will be a picture; without it the whole screen is. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, g: Graphics, { radius, fog, sun, sheet }: { radius: number; fog: number; sun: { way: THREE.Vector3; power: number }; sheet?: Sheet }): void {
    const { renderer: r } = this, size = r.getDrawingBufferSize(new THREE.Vector2()), clear = r.autoClear
    this.fit(size.x, size.y)
    const picture = this.picture!, { corners, beams, glow } = this.targets!, texel = new THREE.Vector2(1 / size.x, 1 / size.y)
    r.setRenderTarget(picture)
    r.render(scene, camera)
    const source = picture.texture, depth = { depth: picture.depthTexture, unproject: camera.projectionMatrixInverse, reversed: r.capabilities.reversedDepthBuffer ? 1 : 0 }
    const zoom = camera.projectionMatrix.elements[5]! / 2
    if (g.corners) this.run('corners', corners, { ...depth, texel, radius, zoom, shape: new THREE.Vector2(size.y / size.x, 1) })
    if (g.glow) {
      const t = (x: THREE.WebGLRenderTarget) => new THREE.Vector2(1 / x.width, 1 / x.height)
      glow.forEach((to, i) => { this.run('down', to, i ? { source: glow[i - 1]!.texture, texel: t(glow[i - 1]!), first: 0 } : { source, texel, first: 1 }) })
      r.autoClear = false
      for (let i = LEVELS - 1; i > 0; i--) this.run('up', glow[i - 1]!, { source: glow[i]!.texture, texel: t(glow[i]!) })
      r.autoClear = clear
      const way = sun.way.clone().transformDirection(camera.matrixWorldInverse), ahead = way.z < -0.05, p = way.multiplyScalar(camera.far * 0.5).applyMatrix4(camera.projectionMatrix)
      this.run('beams', beams, { ...depth, source, sun: new THREE.Vector3(p.x / 2 + 0.5, p.y / 2 + 0.5, ahead ? sun.power * Math.max(0, 1 - Math.max(Math.abs(p.x), Math.abs(p.y)) / 1.9) : 0), shape: new THREE.Vector2(size.x / size.y, 1) })
    }
    this.finish(picture, camera, g, fog, sheet ?? { x: 0, y: 0, w: size.x, h: size.y, line: Math.max(1, size.y / 800) }, null, { corners: corners.texture, glow: glow[0]!.texture, beams: beams.texture, cornersOn: g.corners ? 1 : 0, glowOn: g.glow ? 1 : 0 })
  }
}
