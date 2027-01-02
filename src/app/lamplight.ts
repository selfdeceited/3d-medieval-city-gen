import * as THREE from 'three'
import { drawModel } from '../build/models/draw.ts'
import { thing, type PlacedThing, type UsualKind } from '../core/things.ts'
import { after, hook } from './hook.ts'

/** A flame: height above its foot and strength; 1 is a street lamp. */
const FLAMES: Partial<Record<UsualKind, readonly [z: number, power: number]>> = { lamp: [3, 1], paperlamp: [2.1, 0.9], brazier: [1.15, 0.75], firebowl: [1.75, 0.85], campfire: [0.55, 0.6], cauldron: [0.35, 0.4], lighthouse: [3.3, 0.7] }
/** Metres lit around a lamp, and the height its pool of light is worked out for. */
const REACH = 15, HANG = 2.9
const MOST = 2048, FINEST = 0.45

export interface Light { x: number; y: number; z: number; power: number }
export const lightsOf = (things: readonly PlacedThing[]): Light[] => things.flatMap(t => { const m = thing(t.kind).model; if (m) return drawModel(m).lights.map(({ at: [a, b, z], power }) => ({ x: t.x + Math.cos(t.turn) * a - Math.sin(t.turn) * b, y: t.y + Math.sin(t.turn) * a + Math.cos(t.turn) * b, z: t.z + z, power })); const f = FLAMES[t.kind as UsualKind]; return f ? [{ x: t.x, y: t.y, z: t.z + f[0], power: f[1] }] : [] })

const SHARED = `uniform sampler2D lampMap; uniform vec4 lampBox; uniform float lampOn; varying vec3 vLampAt;`
const SHADE = /* glsl */ `
if (lampOn > 0.0) {
  vec3 lampN = inverseTransformDirection(normal, viewMatrix);
  // A wall takes the light just before it, not the dark inside the house.
  vec2 lampUv = (vec2(vLampAt.x, -vLampAt.z) + vec2(lampN.x, -lampN.z) * 0.9 - lampBox.xy) * lampBox.zw;
  vec4 lamp = textureLod(lampMap, lampUv, 0.0);
  if (lamp.a > 0.002 && all(greaterThan(lampUv, vec2(0.0))) && all(lessThan(lampUv, vec2(1.0)))) {
    // Mean way to the lamps that shine here.
    vec3 way = vec3(lamp.x, lamp.z - vLampAt.y * lamp.a, -lamp.y) / lamp.a;
    float flat2 = dot(way.xz, way.xz), far2 = flat2 + way.y * way.y;
    float facing = dot(lampN, way) / sqrt(far2 + 0.05);
    float lit = lamp.a * min(2.0, (flat2 + ${(HANG * HANG).toFixed(2)}) / (far2 + 1.5)) * (max(facing, 0.0) * 0.92 + 0.08);
    reflectedLight.directDiffuse += lampOn * lit * vec3(1.0, 0.6, 0.27) * BRDF_Lambert(material.diffuseContribution);
  }
}
`

/**
 * Light of all lamps, baked into one map seen from above, so its price does not depend on their number.
 * rgb = way to the light (east, north) and its height, all multiplied by a = strength.
 */
export class Lamplight {
  private readonly shared = { lampMap: { value: null as THREE.Texture | null }, lampBox: { value: new THREE.Vector4(0, 0, 1, 1) }, lampOn: { value: 0 } }
  private readonly done = new WeakSet<THREE.Material>()
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera()
  private readonly material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide,
    uniforms: { box: { value: new THREE.Vector4() }, around: { value: null }, town: { value: new THREE.Vector4() } },
    vertexShader: `attribute vec4 light; uniform vec4 box; varying vec2 vAt; varying vec4 vLight;
      void main() { vLight = light; vAt = light.xy + position.xy * ${REACH.toFixed(1)}; gl_Position = vec4((vAt - box.xy) * box.zw * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D around; uniform vec4 town; varying vec2 vAt; varying vec4 vLight;
      float house(vec2 p) { vec2 uv = (p - town.xy) * town.zw; return any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? 1.0 : textureLod(around, uv, 0.0).r; }
      void main() {
        vec2 way = vLight.xy - vAt; float d2 = dot(way, way), edge = 1.0 - d2 / ${(REACH * REACH).toFixed(1)};
        if (edge <= 0.0) discard;
        float w = vLight.w * edge * edge * ${(HANG * HANG).toFixed(2)} / (d2 + ${(HANG * HANG).toFixed(2)}), seen = 1.0, l = sqrt(d2);
        // Houses between the lamp and this place keep the light away; walls themselves stay lit.
        for (int i = 1; i < 20; i++) { float t = float(i) / 20.0; if (t * l > l - 0.9) break; seen = min(seen, smoothstep(0.0, 0.05, house(vLight.xy - way * t))); }
        w *= 0.03 + 0.97 * seen;
        gl_FragColor = vec4(way * w, vLight.z * w, w);
      }`,
  })
  private readonly quads: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private target: THREE.WebGLRenderTarget | null = null

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    this.quads = new THREE.Mesh(g, this.material)
    this.quads.frustumCulled = false
    this.scene.add(this.quads)
  }

  /** 0 = lamps are out. */
  /** Strength of the light in all materials. */
  get lit(): { value: number } { return this.shared.lampOn }
  set power(v: number) { this.shared.lampOn.value = this.target ? v * 13 : 0 }

  /** Lets lamps shine on everything made of this material. */
  shine(m: THREE.Material): void {
    if (this.done.has(m) || !(m instanceof THREE.MeshStandardMaterial)) return
    this.done.add(m)
    hook(m, 'lamps', s => {
      Object.assign(s.uniforms, this.shared)
      s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vLampAt;'), 'project_vertex', 'vec4 lampAt = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nlampAt = instanceMatrix * lampAt;\n#endif\nvLampAt = (modelMatrix * lampAt).xyz;')
      s.fragmentShader = after(after(s.fragmentShader, 'common', SHARED), 'lights_fragment_end', SHADE)
    })
  }

  /** `around` is the map of distances to houses, `town` the part of the land it covers. */
  bake(renderer: THREE.WebGLRenderer, lights: readonly Light[], around: THREE.Texture | null, town: { x: number; y: number; w: number; h: number }): void {
    if (!lights.length || !around) { this.target?.dispose(); this.target = null; this.shared.lampOn.value = 0; return }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const { x, y } of lights) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    x0 -= REACH + 1; y0 -= REACH + 1; x1 += REACH + 1; y1 += REACH + 1
    const cell = Math.max(FINEST, Math.max(x1 - x0, y1 - y0) / MOST), w = Math.ceil((x1 - x0) / cell), h = Math.ceil((y1 - y0) / cell)
    if (!this.target || this.target.width !== w || this.target.height !== h) {
      this.target?.dispose()
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false })
      this.shared.lampMap.value = this.target.texture
    }
    this.shared.lampBox.value.set(x0, y0, 1 / (w * cell), 1 / (h * cell))
    const g = this.quads.geometry, u = this.material.uniforms
    g.dispose()
    g.setAttribute('light', new THREE.InstancedBufferAttribute(new Float32Array(lights.flatMap(l => [l.x, l.y, l.z, l.power])), 4))
    g.instanceCount = lights.length
    u.box!.value.copy(this.shared.lampBox.value)
    u.around!.value = around
    u.town!.value.set(town.x, town.y, 1 / town.w, 1 / town.h)
    const colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(null)
    renderer.setClearColor(colour, alpha)
  }
}
