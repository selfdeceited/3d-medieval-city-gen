import type { Pt3 } from '../core/marks.ts'
import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { leanGeometry } from '../build/environment/leanGeometry.ts'
import { LOW, type CityMeshes, type TreeBatch, type TreeKind } from '../build/result.ts'
import { linear } from '../core/colour.ts'
import type { GroundGrid } from '../core/ground.ts'
import type { Reach } from '../core/cuts.ts'
import type { Quarry } from '../core/quarry.ts'
import type { Pool } from '../core/land.ts'
import { keyOf, single, spotOf } from '../core/felling.ts'
import { lineDistance, pointInRing, type Pt, type Ring } from '../core/geom.ts'
import { CELL, offsetRing, type Beacon, type MaterialId, type MeshArrays, type MeshPart } from '../core/mesh.ts'
import type { Edits } from '../core/edits.ts'
import { defaultOptions, type StyleOptions } from '../core/options.ts'
import { under } from '../core/table.ts'
import { waterLevel } from '../core/water.ts'
import { Air } from './air.ts'
import { Grass } from './grass.ts'
import { drawn, LEVELS, PLAIN, type Graphics, type Look } from './graphics.ts'
import { Lamplight, lightsOf, type Light } from './lamplight.ts'
import { daylight } from './sky.ts'
import { Pavement, roadTextures } from './pavement.ts'
import { Plants } from './plants.ts'
import { Post, type Sheet } from './post.ts'
import type { CityInfo, GroundMaps, RoadData } from './protocol.ts'
import { outlineOf, thing, type PlacedThing } from '../core/things.ts'
import { Solid, type World } from '../core/walk.ts'
import { Wakes } from './wakes.ts'
import { Beams } from './beams.ts'
import { LAMP } from '../build/things/models.ts'
import { Sea } from './sea.ts'
import { Terrain } from './terrain.ts'
import { surface } from './textures.ts'
import { Things } from './things.ts'

const DETAIL_RANGE = 620
/** In the photo mode windows, lamps and other small things are drawn this much further away. */
const FURTHER = 6000
/** Candles behind the glass: every window has a brightness and a restlessness of its own, read from its tint (see `litGlass`), and now and then its flame ducks. */
const GLOWING = /* glsl */ `
float own = fract(vColor.g * 311.7), beat = airTime * (0.7 + own * 0.6) + own * 61.0;
float flame = 0.93 + 0.045 * sin(beat * 5.3) + 0.035 * sin(beat * 8.9 + 1.7) - 0.3 * pow(max(0.0, sin(beat * 0.61) * sin(beat * 1.37 + 2.0)), 6.0);
totalEmissiveRadiance *= night * smoothstep(0.02, 0.06, vColor.r - vColor.b) * (0.55 + 0.45 * fract(own * 7.3)) * flame * (1.0 + afar * clamp(length(vViewPosition) / 500.0 - 0.6, 0.0, 3.0));`
/** The view from right above stands so many metres over the sea, higher than any mountain. */
const HIGH = 3000
/** Geometry sent to the GPU per frame while a new city is being prepared. */
const UPLOAD_BYTES = 14e6
/** Materials nearly every city has. */
const MATERIALS: readonly MaterialId[] = ['plaster', 'masonry', 'planks', 'timber', 'tile', 'slate', 'thatch', 'shingle', 'glass', 'metal', 'paving', 'soil', 'brick', 'glow']
const ROUGHNESS: Partial<Record<MaterialId, number>> = { glass: 0.25, metal: 0.45, slate: 0.7, tile: 0.85 }

export type Shape = Omit<GroundGrid, 'shore'>

/** The city from right above: the middle of the view on the map, its turn in degrees and pixels of the page on a metre. */
export interface FlatView { at: Pt; turn: number; scale: number; look?: Look; /** Width and height of the part that will be a picture, in pixels of the page; it lies in the middle. */ page?: readonly [number, number] }

/** What a mesh of plants knows about them: six numbers each, and 1 for those that do not stand there now. */
interface Grove { data: Float32Array; kind: TreeKind; gone: Uint8Array }

export class CityScene {
  readonly camera = new THREE.PerspectiveCamera(42, 1, 1, 12000)
  readonly controls: MapControls
  readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  /** Model space is z-up; see core/mesh.ts. */
  private readonly root = new THREE.Group()
  private readonly sun = new THREE.DirectionalLight()
  private readonly sky = new THREE.HemisphereLight()
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>()
  private readonly night = { value: 0 }
  /** 1 when far windows shine brighter, or they would drown between the pixels. */
  private readonly afar = { value: 0 }
  private details: { mesh: THREE.Mesh; centre: THREE.Vector3 }[] = []
  private city = new THREE.Group()
  private terrain: Terrain | null = null
  private readonly staging = new THREE.Scene()
  /** Holds the materials whose programs were made ahead, or they would be thrown away. */
  private readonly warmth = new THREE.Group()
  private readonly pixel = new THREE.WebGLRenderTarget(1, 1)
  private revision = 0
  private fence: THREE.Mesh | null = null
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  private groundMaps: { town: THREE.Texture; all: THREE.Texture } | null = null
  private readonly pavement = new Pavement()
  readonly things = new Things(this.night, geometry, id => this.material(id))
  private readonly lamps = new Lamplight()
  private readonly air = new Air()
  private readonly sea = new Sea(this.air)
  private readonly wakes = new Wakes(this.air, this.sea)
  private readonly beams = new Beams(this.air)
  private beacons: readonly Beacon[] = []
  private readonly plants = new Plants(geometry, this.air.uniforms.sunWay, m => { this.lamps.shine(m); this.air.touch(m, 'tree') })
  private readonly grass = new Grass(m => { this.lamps.shine(m); this.air.touch(m, 'grass') })
  private readonly post: Post
  private options = defaultOptions()
  private effects: Graphics = { ...PLAIN, ...LEVELS[1].graphics }
  /** Mouths of the chimneys that may smoke. */
  private chimneys: (readonly [number, number, number])[] = []
  private readonly smokeAt = new THREE.Vector3(Infinity, 0, 0)
  private drawn = 0
  private readonly grown = new Set<boolean>()
  private entire = false
  private readonly leanModels = new Map<string, THREE.BufferGeometry>()
  private wheels: { group: THREE.Group; axis: THREE.Vector3; speed: number }[] = []
  /** The water rose or sank. */
  onLevel: (() => void) | null = null
  private town = { x: 0, y: 0, w: 1, h: 1 }
  private info: CityInfo | null = null
  private hour = 15
  private dirty = true
  /** Nobody has moved the camera since this city was opened. */
  private untouched = true
  /** The terrain on screen belongs to the city before. */
  private foreign = true
  /** Pixels on the right covered by the panel; the view is centred in what is left. */
  private inset = 0
  /** Nothing is drawn while another view is on the screen. */
  asleep = false
  private flight: { from: THREE.Vector3; to: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; start: number } | null = null
  /** Places of the trees that the user removed. */
  private missing: ReadonlySet<string> = new Set()
  private trunkList: { x: number; y: number; r: number }[] = []
  private readonly solids = new WeakMap<THREE.BufferGeometry, Solid>()
  private onFoot = false
  private nailed = false
  /** Looks straight down without perspective, for a virtual table. */
  private readonly above = new THREE.OrthographicCamera()
  private flat: FlatView | null = null
  private shooting = false
  private further = 0
  /** Called before every frame with the seconds since the last one. */
  onStep: ((seconds: number) => void) | null = null
  /** The same for a flight of the camera. */
  onFly: ((seconds: number) => void) | null = null
  onFrame: ((ms: number) => void) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true })
    // A linear curve keeps the colours the user picks; filmic curves shift roofs and slate.
    this.renderer.toneMapping = THREE.LinearToneMapping
    this.renderer.toneMappingExposure = 0.92
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    this.post = new Post(this.renderer)
    this.glow.fog = false
    this.staging.overrideMaterial = new THREE.MeshBasicMaterial()
    this.root.rotation.x = -Math.PI / 2
    this.root.add(this.city, this.things.group, this.plants.group, this.grass.group, this.beams.group)
    this.lamps.shine(this.things.material)
    this.lamps.shine(this.things.signs.mesh.material)
    this.air.touch(this.things.material, 'cloth')
    this.air.touch(this.things.signs.mesh.material)
    this.scene.add(this.root, this.sun, this.sun.target, this.sky, this.air.dome, this.air.drifting)
    this.scene.fog = this.air.fog
    this.controls = new MapControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.12
    this.controls.zoomToCursor = true
    this.controls.minDistance = 12
    this.controls.maxPolarAngle = Math.PI * 0.492
    this.controls.addEventListener('change', () => { this.dirty = true })
    this.controls.addEventListener('start', () => { this.flight = null; this.untouched = false })
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    let last = performance.now()
    this.renderer.setAnimationLoop(now => { if (this.asleep) { last = now; return } this.onStep?.((now - last) / 1000); this.onFly?.((now - last) / 1000); this.frame(now); this.onFrame?.(now - last); last = now })
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.effects.sharp ? 1.5 : 1))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    if (this.inset) this.camera.setViewOffset(w, h, this.inset / 2, 0, w, h); else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  private material(id: MaterialId): THREE.MeshStandardMaterial {
    let m = this.materials.get(id)
    if (!m) {
      const { map, normalMap } = surface(id)
      m = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: ROUGHNESS[id] ?? 0.95, metalness: id === 'metal' ? 0.6 : 0 })
      if (id === 'glass') {
        m.emissive.set('#ffb35c')
        m.onBeforeCompile = s => {
          s.uniforms.night = this.night
          s.uniforms.airTime = this.air.uniforms.airTime
          s.uniforms.afar = this.afar
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night, airTime, afar;')
            .replace('#include <emissivemap_fragment>', GLOWING)
        }
      }
      m.name = id
      this.lamps.shine(m)
      if (id === 'glow') {
        m.map = m.normalMap = null
        m.roughness = 0.3
        m.onBeforeCompile = s => {
          s.uniforms.night = this.night
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (0.4 + night * 1.5);')
        }
      }
      if (id !== 'glass') this.air.touch(m, id === 'plaster' ? 'flag' : id === 'glow' ? 'hover' : 'still')
      this.materials.set(id, m)
    }
    return m
  }

  /** Prepares the programs of the graphics card beside the page; the first use of one that is not ready stops everything. */
  private async compile(what: THREE.Object3D): Promise<void> {
    this.renderer.setRenderTarget(Post.wanted(this.effects) ? this.post.canvas : null)
    const ready = this.renderer.compileAsync(what, this.camera, this.scene)
    this.renderer.setRenderTarget(null)
    await ready
  }

  /** Makes the programs of a usual city while the first one is still being worked out. */
  async warm(): Promise<void> {
    const none: MeshArrays = { positions: new Float32Array(9), normals: new Int8Array(9), uvs: new Float32Array(6), colours: new Uint16Array(9), indices: new Uint32Array(3) }
    const shape: Shape = { x0: 0, y0: 0, cell: 1, nx: 3, ny: 3, town: [1, 1, 2, 2] }, blank = new THREE.Texture()
    blank.colorSpace = THREE.SRGBColorSpace
    // One a frame: each of them paints its texture first.
    const add = async (...all: THREE.Object3D[]) => { this.warmth.add(...all); for (const o of all) void this.compile(o); await new Promise(requestAnimationFrame) }
    const thing = new THREE.InstancedMesh(geometry(none), this.things.material, 1), land = new Terrain(shape, new Float32Array(9), this.pavement, this.sea.material, [])
    thing.setColorAt(0, new THREE.Color())
    land.materials.forEach(m => { this.lamps.shine(m); this.air.touch(m, 'still', true) })
    land.paint({ town: blank, all: blank })
    await add(land.group)
    await add(thing, this.trees({ kind: 'broadleaf', data: new Float32Array(6) }))
    for (const id of MATERIALS) if (!this.materials.has(id)) await add(new THREE.Mesh(geometry(none), this.material(id)))
  }

  showCity(info: CityInfo): void {
    this.info = info
    this.mark(null)
    this.foreign = true
    this.overview(false)
    this.untouched = true
  }

  /** Swaps in a rebuilt city. Buffers go to the GPU over several frames, so the page never freezes; the old city stays until then. */
  async showMeshes(meshes: CityMeshes, shape: Shape, heights: Float32Array, maps: GroundMaps | null, roads: RoadData | null, options: StyleOptions, pools: readonly Pool[], reaches: readonly Reach[], quarries: readonly Quarry[]): Promise<void> {
    const revision = ++this.revision, city = new THREE.Group(), details: typeof this.details = []
    let batch: THREE.Object3D[] = [], bytes = 0
    const stale = () => revision !== this.revision
    const upload = async () => {
      this.staging.add(...batch)
      this.renderer.setRenderTarget(this.pixel)
      this.renderer.render(this.staging, this.camera)
      this.renderer.setRenderTarget(null)
      city.add(...batch)
      batch = []
      bytes = 0
      await new Promise(requestAnimationFrame)
    }
    const add = async (mesh: THREE.Mesh, size: number) => {
      mesh.frustumCulled = false
      batch.push(mesh)
      if ((bytes += size) > UPLOAD_BYTES) await upload()
    }
    for (const [i, p] of [...meshes.houses, ...meshes.parts].entries()) {
      const mesh = this.part(p, i < meshes.houses.length, details)
      await add(mesh, p.positions.length * 10 + p.indices.length * 4)
      if (stale()) break
    }
    if (!stale()) for (const t of meshes.trees) if (t.data.length) await add(this.trees(t), t.data.length * 40)
    // A mill wheel goes with the stream at its foot.
    const wheels = meshes.wheels.map(({ at: [x, y, z], axis, parts }) => {
      const group = new THREE.Group(), [fx, fy] = this.current(shape, x, y), along = fy * axis[0] - fx * axis[1]
      group.position.set(x, y, z)
      group.add(...parts.map(p => { const m = new THREE.Mesh(geometry(p), this.material(p.material)); m.castShadow = m.receiveShadow = true; return m }))
      return { group, axis: new THREE.Vector3(axis[0], axis[1], 0), speed: Math.sign(along || 1) * Math.min(0.9, 0.35 + Math.hypot(fx, fy) * 0.4) }
    })
    for (const w of wheels) { batch.push(w.group); await upload() }
    const wakes = this.wakes.lay(meshes.piers, p => this.current(shape, ...p))
    if (wakes) await add(wakes, 1000)
    if (batch.length) await upload()
    if (!stale()) await this.compile(city)
    if (stale()) { release(city); maps?.town.close(); maps?.all.close(); return }

    let textures = this.groundMaps
    if (maps) {
      textures = { town: groundTexture(maps.town), all: groundTexture(maps.all) }
      for (const t of [textures.town, textures.all]) { this.renderer.initTexture(t); await new Promise(requestAnimationFrame) }
    }
    if (roads) {
      const ready = roadTextures(roads)
      for (const t of ready.all) { this.renderer.initTexture(t); await new Promise(requestAnimationFrame) }
      this.pavement.use(ready)
    }
    this.style(options)
    const { x0, y0, cell, town: [i0, j0, i1, j1] } = shape
    this.town = { x: x0 + i0 * cell, y: y0 + j0 * cell, w: (i1 - i0) * cell, h: (j1 - j0) * cell }
    if (!this.terrain?.matches(shape, heights)) {
      const old = this.terrain, { x, z } = this.controls.target, before = this.foreign ? null : old?.height(x, -z)
      this.terrain = new Terrain(shape, heights, this.pavement, this.sea.material, pools, reaches, quarries)
      this.sea.land(shape, heights, this.info?.flow ?? null, pools, this.terrain.cuts)
      this.root.add(this.terrain.group)
      this.terrain.materials.forEach(m => { this.lamps.shine(m); this.air.touch(m, 'still', true) })
      if (old) { this.root.remove(old.group); old.dispose() }
      // The view rises and sinks together with the land below it.
      this.foreign = false
      if (this.untouched) { this.overview(false); this.untouched = true } else if (before != null && !this.onFoot) {
        const rise = this.terrain.height(x, -z) - before
        for (const v of [this.camera.position, this.controls.target, ...(this.flight ? [this.flight.from, this.flight.to, this.flight.fromTarget, this.flight.toTarget] : [])]) v.y += rise
      }
    }
    this.foreign = false
    this.terrain.paint(textures!)
    this.flood()
    if (maps) { this.groundMaps?.town.dispose(); this.groundMaps?.all.dispose(); this.groundMaps = textures }
    city.traverse(o => { o.frustumCulled = true })
    this.root.remove(this.city)
    release(this.city)
    this.city = city
    this.clear(this.things.all)
    this.root.add(city)
    this.lawn()
    await this.leaf(true)
    if (stale()) return
    this.details = details
    this.wheels = wheels
    this.wakes.mesh = wakes
    this.wakes.level = this.sea.level
    this.beacons = meshes.beacons
    this.fires()
    this.dirty = true
  }

  /** New kinds of plants wait until their programs are ready; meanwhile the old ones stand there. */
  private async leaf(fresh = false): Promise<void> {
    const { plants, grass } = this, leafy = () => this.effects.plants && !drawn(this.effects.grade), want = leafy()
    if (!this.city.children.length || (plants.on === want && !fresh)) return
    const trees = this.city.children.filter(o => o.userData.data) as THREE.InstancedMesh[], lean = this.lean(want)
    if (fresh) { plants.take(trees); this.shade(trees) }
    if (want) grass.leaves = plants.leaves
    // Only the first time of its kind: later the programs are there.
    if (!this.grown.has(want)) {
      const probe = trees[0] && new THREE.InstancedMesh(trees[0].geometry, lean, 1)
      if (probe) { probe.castShadow = probe.receiveShadow = true; probe.setColorAt(0, new THREE.Color()) }
      for (const o of [...plants.ready(want).slice(0, 2), ...(want ? grass.meshes.slice(0, 1) : []), ...(probe ? [probe] : [])]) await this.compile(o)
      this.grown.add(want)
      if (leafy() !== want) return
    }
    for (const t of trees) t.material = lean
    plants.on = grass.live = want
    this.dirty = true
  }

  /** Material of the lean trees: one that melts into leafy ones, or one for the plain look. */
  private lean(leafy: boolean): THREE.MeshStandardMaterial {
    const id = leafy ? 'tree melting' : 'tree'
    let m = this.materials.get(id)
    if (!m) { this.materials.set(id, (m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))); this.lamps.shine(m); this.air.touch(m, 'tree'); this.plants.thin(m, leafy) }
    return m
  }

  /** Pictures from right above show every plant with all its facets; elsewhere only the near ones do, in layers of their own. */
  private whole(on: boolean): void {
    if (this.entire === on) return
    this.entire = on
    this.dress()
  }

  /** Gives the trees the models that go with the view and the time of the year. */
  private dress(): void {
    const on = this.entire
    for (const o of this.city.children) if (o.userData.data) (o as THREE.InstancedMesh).geometry = on ? this.plants.full(o.userData.kind as TreeKind) : this.leanModel(o.userData.kind as TreeKind)
  }

  private leanModel(kind: TreeKind): THREE.BufferGeometry {
    const { winter } = this.plants, id = `${kind} ${winter}`
    let g = this.leanModels.get(id)
    if (!g) this.leanModels.set(id, (g = geometry(leanGeometry(kind, winter))))
    return g
  }

  /** Tells the grass what grows in the shade. */
  private shade(trees: readonly THREE.InstancedMesh[]): void {
    const crowns: number[] = []
    for (const o of trees) if (!LOW.has(o.userData.kind as TreeKind)) { const { data: d, gone } = o.userData as Grove; for (let i = 0; i < d.length; i += 6) if (!gone[i / 6]) crowns.push(d[i]!, d[i + 1]!, d[i + 3]! * 0.34) }
    this.grass.under(crowns)
  }

  /** Tells the grass where the ground is green. */
  private lawn(): void {
    const { town, all } = this.pavement.zones, maps = this.groundMaps, t = this.town, s = this.terrain?.box
    if (maps && s) this.grass.lay({ town: { map: maps.town, ...town, box: [t.x, t.y, t.w, t.h] }, all: { map: maps.all, ...all, box: s } })
  }

  /** Which way the water runs at a point, with its speed. */
  private current({ x0, y0, cell, nx, ny }: Shape, x: number, y: number): readonly [number, number] {
    const f = this.info?.flow, k = Math.round((y - y0) / cell) * nx + Math.round((x - x0) / cell)
    return f && k >= 0 && k < nx * ny ? [f[k * 2]!, f[k * 2 + 1]!] : [0, 0]
  }

  /** Lighthouses of the map and those that stand among the things. */
  private fires(): void { this.beams.show([...this.beacons, ...this.things.all.flatMap(t => (t.kind === 'lighthouse' ? [{ at: [t.x, t.y, t.z + LAMP.at[2]] as const, room: LAMP.room }] : []))]) }

  showThings(list: readonly PlacedThing[]): void {
    this.things.show(list)
    this.fires()
    this.clear(list)
    const gates = (this.info?.lanterns ?? []).map(l => ({ x: l.x, y: l.y, z: this.ground(l.x, l.y) + l.z, power: 0.9 }))
    this.lamps.bake(this.renderer, list.length || !this.foreign ? [...lightsOf(list), ...gates] : [], this.pavement.around, this.town)
    this.dirty = true
  }

  /** Bare ground at a map point. */
  ground(x: number, y: number): number { return this.terrain?.height(x, y) ?? 0 }

  /** The highest thing over a map point: a roof, a tower, a tree or the ground. */
  top(x: number, y: number): number {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, HIGH, -y), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObjects(this.city.children.filter(o => o.userData.solid), false)[0]
    let z = Math.max(this.ground(x, y), this.sea.level, hit ? hit.point.y : -Infinity)
    for (const t of this.trunkList) { const size = t.r * 20, away = Math.hypot(t.x - x, t.y - y); if (away < size * 0.5) z = Math.max(z, this.ground(t.x, t.y) + size * 1.25) }
    for (const t of this.things.all) { const [a, b] = thing(t.kind).half; if (Math.hypot(t.x - x, t.y - y) < Math.hypot(a, b) + 1) z = Math.max(z, t.z + (Math.max(a, b) > 4 ? Math.max(a, b) * 2.2 : 3.4)) }
    return z
  }

  /** True in a pond, whose water stands at a height of its own. */
  pond(x: number, y: number): boolean { return this.terrain?.pond(x, y) ?? false }

  /** Half the width of a main road. */
  get halfRoad(): number { return this.pavement.halfWidth }

  /** True when the paving tiles are on the GPU. */
  get tiled(): boolean { return this.pavement.tiled }

  /** Height of the water now. */
  get level(): number { return this.sea.level }

  /** Surfaces of single squares and ways, shown by the next `style`. */
  paved: Pick<Edits, 'squares' | 'ways' | 'streets'> = {}

  /** Everything that needs no new models: roads, snow, weather, water and the night. */
  style(options: StyleOptions): void {
    this.options = options
    this.air.set(options.weather, this.effects.clouds)
    const winter = options.weather.kind === 'snow'
    if (winter !== this.plants.winter) { this.plants.winter = winter; this.dress() }
    this.sea.style(options, this.air.rain)
    this.flood()
    this.pavement.style(options, this.info ?? { roadWidth: 8, squares: 0 }, this.paved)
    this.grass.style(this.pavement.halfWidth, this.pavement.snowFrom)
    this.dirty = true
  }

  private flood(): void {
    const z = waterLevel(this.options.water, this.hour, this.info?.sea ?? false), moved = Math.abs(z - this.sea.level) > 0.004
    this.sea.level = this.pavement.level = this.wakes.level = this.beams.level = z
    this.terrain?.flood(z)
    if (moved) this.onLevel?.()
  }

  set graphics(g: Graphics) {
    const { shadow } = this.sun, side = Math.min(Number(g.shadows), this.renderer.capabilities.maxTextureSize)
    this.effects = g
    if (shadow.mapSize.x !== side) { shadow.mapSize.set(side, side); shadow.map?.dispose(); shadow.map = null }
    if (!Post.wanted(g) && !this.flat) this.post.free()
    this.air.set(this.options.weather, g.clouds)
    this.smokeAt.x = Infinity
    void this.leaf()
    this.resize()
  }

  /** Chimneys of the houses that stand now. */
  set hearths(list: (readonly [number, number, number])[]) { this.chimneys = list; this.smokeAt.x = Infinity; this.dirty = true }

  private part(p: MeshPart, houses: boolean, details: typeof this.details): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry(p), this.material(p.material))
    mesh.castShadow = p.layer === 'base'
    mesh.receiveShadow = true
    mesh.userData = { solid: p.layer === 'base', houses: houses ? p.cell : '' }
    if (p.layer === 'detail') {
      const [x, y] = p.cell.split(',').map(Number) as [number, number]
      details.push({ mesh, centre: new THREE.Vector3((x + 0.5) * CELL, 0, -(y + 0.5) * CELL) })
    }
    return mesh
  }

  /** Swaps the houses of some map cells after an edit. */
  replaceHouses(cells: readonly string[], parts: readonly MeshPart[]): void {
    const old = new Set(this.city.children.filter(o => cells.includes(o.userData.houses as string)))
    this.city.remove(...old)
    for (const o of old) (o as THREE.Mesh).geometry.dispose()
    this.details = this.details.filter(d => !old.has(d.mesh))
    for (const p of parts) this.city.add(this.part(p, true, this.details))
    this.dirty = true
  }

  set walking(on: boolean) {
    this.onFoot = on
    this.flight = null
    this.controls.enabled = !on && !this.nailed && !this.flat
    this.camera.fov = on ? 65 : 42
    this.dirty = true
  }

  get fixed(): boolean { return this.nailed }
  /** Nails the camera to its place: neither the mouse nor what is left of its swing moves it. */
  set fixed(on: boolean) {
    if (on === this.nailed) return
    this.nailed = on
    this.controls.enabled = !on && !this.onFoot && !this.flat
    if (!on || this.onFoot) return
    this.flight = null
    const { position } = this.camera, { target } = this.controls, eye = position.clone(), to = target.clone()
    this.controls.enableDamping = false
    this.controls.update()
    this.controls.enableDamping = true
    position.copy(eye)
    target.copy(to)
    this.camera.lookAt(to)
    this.dirty = true
  }

  standAt(eye: THREE.Vector3, sight: THREE.Vector3): void {
    this.camera.position.copy(eye)
    // Light and shadows follow the target.
    this.controls.target.copy(eye).addScaledVector(sight, 12)
    this.camera.lookAt(this.controls.target)
    this.dirty = true
  }

  /** The city as something to walk in. Always the models on screen, edits included. */
  world(): World {
    let asked = 0
    const { sea } = this
    return {
      // Ankle-deep water at a very high tide stops nobody.
      get shore() { return Math.min(sea.level + 0.3, -0.3) }, level: (x, y) => this.terrain!.height(x, y), inside: (x, y) => this.terrain!.contains(x, y, 2) && !this.terrain!.pond(x, y), still: (x, y) => this.terrain!.still(x, y) - 0.15,
      trunks: (x, y) => [...this.trunkList.filter(t => Math.abs(t.x - x) < 3 && Math.abs(t.y - y) < 3), ...this.things.blockers(x, y)],
      solids: (x, y) => {
        const out: Solid[] = [], frame = this.renderer.info.render.frame
        for (const o of this.city.children) {
          if (!o.userData.solid) continue
          const g = (o as THREE.Mesh).geometry
          if (!g.boundingBox) g.computeBoundingBox()
          const b = g.boundingBox!, gap = Math.max(b.min.x - x, x - b.max.x, b.min.y - y, y - b.max.y)
          if (gap > 40) continue
          let s = this.solids.get(g)
          if (!s) {
            // Parts further away are prepared ahead, one per frame.
            if (gap > 3 && asked === frame) continue
            if (gap > 3) asked = frame
            this.solids.set(g, (s = new Solid({ positions: g.attributes.position!.array, indices: g.index!.array }, (u, v) => this.terrain!.height(u, v))))
          }
          if (gap <= 1) out.push(s)
        }
        return out
      },
    }
  }

  /** Where a ray meets the bare ground. Much faster than asking every triangle of it. */
  private soil({ origin: o, direction: d }: THREE.Ray): { point: THREE.Vector3; distance: number } | null {
    const land = this.terrain, above = (t: number) => { const x = o.x + d.x * t, y = -(o.z + d.z * t); return land!.contains(x, y, 0) ? o.y + d.y * t - land!.height(x, y) : NaN }
    if (!land) return null
    let from = 0
    for (let t = 0; t < 12_000;) {
      const gap = above(t)
      if (gap <= 0) { let a = from, b = t; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (above(m) <= 0) b = m; else a = m } return { point: new THREE.Vector3().copy(d).multiplyScalar(b).add(o), distance: b } }
      from = t
      // Outside the map the ray may still come in; nothing on it is steeper than 60 degrees.
      t += Number.isNaN(gap) ? 4 : Math.max(0.3, gap * 0.5)
      if (d.y > 0 && gap > 400) return null
    }
    return null
  }

  /** Map point under a screen position with its height, the direction of sight over the map and the thing in front of it; null over the sky. */
  pick(clientX: number, clientY: number): { at: Pt; z: number; sight: Pt; thing: PlacedThing | null } | null {
    this.root.updateMatrixWorld()
    const ray = this.sight(clientX, clientY)
    const wall = ray.intersectObjects(this.city.children.filter(o => o.userData.solid), true)[0], soil = this.soil(ray.ray), hit = soil && (!wall || soil.distance < wall.distance) ? soil : wall, near = this.things.hit(ray)
    return hit ? { at: [hit.point.x, -hit.point.z], z: hit.point.y, thing: near && near.distance < hit.distance + 0.05 ? near.thing : null, sight: [ray.ray.direction.x, -ray.ray.direction.z] } : null
  }

  private sight(clientX: number, clientY: number): THREE.Raycaster {
    const box = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), this.camera)
    return ray
  }

  /** Place of the tree or large bush under a screen position, if nothing stands before it. */
  treeUnder(clientX: number, clientY: number): Pt | null {
    this.root.updateMatrixWorld()
    const groves = this.groves.filter(o => single(o.userData.kind as TreeKind)), solid = this.city.children.filter(o => o.userData.solid)
    // Twigs are thin, so a bare tree is also met a little beside them.
    for (const [dx, dy] of this.plants.winter ? [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]] as const : [[0, 0]] as const) {
      const ray = this.sight(clientX + dx, clientY + dy), hit = ray.intersectObjects(groves, false)[0]
      if (!hit) continue
      const before = Math.min(ray.intersectObjects(solid, true)[0]?.distance ?? Infinity, this.soil(ray.ray)?.distance ?? Infinity, this.things.hit(ray)?.distance ?? Infinity), d = (hit.object.userData as Grove).data, i = hit.instanceId! * 6
      if (hit.distance < before) return spotOf(d[i]!, d[i + 1]!)
    }
    return null
  }

  private get groves(): THREE.InstancedMesh[] { return this.city.children.filter(o => o.userData.data) as THREE.InstancedMesh[] }
  /** Places of all trees and large bushes, the removed ones too. */
  get woods(): Pt[] { return this.groves.flatMap(o => { const { kind, data: d } = o.userData as Grove; return single(kind) ? Array.from({ length: d.length / 6 }, (_, i) => spotOf(d[i * 6]!, d[i * 6 + 1]!)) : [] }) }
  /** What grows or grew at a place. */
  tree(at: Pt): { kind: TreeKind; at: Pt; tall: number; gone: boolean } | null {
    const key = keyOf(...at)
    for (const o of this.groves) {
      const { kind, data: d, gone } = o.userData as Grove
      if (single(kind)) for (let i = 0; i < d.length; i += 6) if (keyOf(d[i]!, d[i + 1]!) === key) { const g = this.leanModel(kind); g.computeBoundingBox(); return { kind, at: [d[i]!, d[i + 1]!], tall: g.boundingBox!.max.z * d[i + 3]!, gone: gone[i / 6] === 1 } }
    }
    return null
  }
  /** Trees that the user removed; the others stand. */
  set felled(list: readonly Pt[] | undefined) {
    const next = new Set((list ?? []).map(p => keyOf(...p)))
    if (next.size === this.missing.size && [...next].every(k => this.missing.has(k))) return
    this.missing = next
    this.clear(this.things.all)
    this.dirty = true
  }

  /** Map point of the land under a screen position, past everything that stands on it. */
  land(clientX: number, clientY: number): Pt | null {
    const box = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), this.camera)
    const hit = this.soil(ray.ray)
    return hit && [hit.point.x, -hit.point.z]
  }

  /** Height of a castle platform over a point. */
  floors: (x: number, y: number) => number = () => -Infinity

  /** Glowing fence around a building or, lower and closer, around a thing. On the `ground` it follows the slope. */
  mark(ring: Ring | null, how: { foot: number } | 'ground' | null = null): void {
    const thing = how === 'ground' ? null : how
    this.fence?.geometry.dispose()
    if (this.fence) this.root.remove(this.fence)
    this.fence = null
    if (ring && this.terrain) {
      const wide = offsetRing(ring, () => (thing ? 0.25 : 0.7)), z = thing ? [thing.foot] : wide.map(p => Math.max(this.terrain!.height(p[0], p[1]), how ? -Infinity : this.floors(p[0], p[1]))), low = Math.min(...z) - (thing ? 0.3 : 1), high = Math.max(...z) + (thing ? 1.5 : 4)
      const pos: number[] = [], alpha: number[] = []
      wide.forEach((a, i) => {
        const b = wide[(i + 1) % wide.length]!, flat = how !== 'ground', [la, ha, lb, hb] = flat ? [low, high, low, high] : [z[i]! - 0.6, z[i]! + 2.4, z[(i + 1) % z.length]! - 0.6, z[(i + 1) % z.length]! + 2.4]
        for (const [p, h, t] of [[a, la, 1], [b, lb, 1], [b, hb, 0], [a, la, 1], [b, hb, 0], [a, ha, 0]] as const) { pos.push(p[0], p[1], h); alpha.push(0.35, 1, 0.8, t * 0.95) }
      })
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(alpha, 4))
      this.fence = new THREE.Mesh(g, this.glow)
      this.root.add(this.fence)
    }
    this.dirty = true
  }

  /** Flies to a thing. */
  approach({ x, y, z }: PlacedThing): void {
    const target = new THREE.Vector3(x, z + 1, -y), d = this.camera.position.clone().sub(this.controls.target).setY(0).normalize()
    this.lookFrom(target.clone().addScaledVector(d, 15).add(new THREE.Vector3(0, 15, 0)), target, true)
  }

  /** Flies to the street front of a building, to the best place with a clear view of it. */
  visit(door: Pt, front: Pt, animate = true): void {
    const z = this.terrain?.height(door[0], door[1]) ?? 0, target = new THREE.Vector3(door[0], z + 6.5, -door[1]), base = Math.atan2(front[1], front[0])
    const solid = this.city.children.filter(o => o.userData.solid), ray = new THREE.Raycaster(), from = new THREE.Vector3(door[0] + front[0] * 1.2, z + 4.5, -(door[1] + front[1] * 1.2))
    let best = target, score = -Infinity
    // A city that was swapped in just now has not been drawn yet.
    this.root.updateMatrixWorld()
    for (const [far, up] of [[27, 0.42], [21, 0.62], [30, 0.95]] as const) for (const turn of [0.5, -0.5, 0.95, -0.95, 0]) {
      const a = base + turn, d = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), -Math.sin(a) * Math.cos(up))
      ray.set(from, d)
      ray.far = far
      const free = (ray.intersectObjects(solid, false)[0]?.distance ?? far) - 1.5
      if (free > score + 0.5) { score = free; best = from.clone().addScaledVector(d, Math.max(6, free)) }
      if (free > far - 2) { this.lookFrom(best, target, animate); return }
    }
    this.lookFrom(best, target, animate)
  }

  /** Eye and target, for saving. */
  get viewpoint(): number[] { return [...this.camera.position.toArray(), ...this.controls.target.toArray()].map(v => Math.round(v * 100) / 100) }

  /** Trees give way to buildings that the user put on free land, and some were removed by hand. */
  private clear(list: readonly PlacedThing[]): void {
    const built = list.filter(t => thing(t.kind).model?.sort === 'building').map(outlineOf), m = new THREE.Matrix4(), { groves } = this
    let changed = false
    for (const mesh of groves) {
      const { data, gone: was } = mesh.userData as Grove
      for (let i = 0; i < was.length; i++) {
        const at: Pt = [data[i * 6]!, data[i * 6 + 1]!], gone = (this.missing.size > 0 && this.missing.has(keyOf(...at))) || built.some(r => pointInRing(at, r) || lineDistance(at, r, true) < 1.2)
        if (gone === (was[i] === 1)) continue
        was[i] = gone ? 1 : 0
        changed = true
        mesh.getMatrixAt(i, m)
        // Hidden ones lie far below; their size stays for the way back.
        m.elements[14] = m.elements[14]! + (gone ? -9000 : 9000)
        mesh.setMatrixAt(i, m)
        mesh.instanceMatrix.needsUpdate = true
        mesh.boundingSphere = null
      }
    }
    this.trunkList = groves.flatMap(o => { const { kind, data: d, gone } = o.userData as Grove; return LOW.has(kind) ? [] : Array.from(gone, (g, i) => ({ x: d[i * 6]!, y: d[i * 6 + 1]!, r: (kind === 'giant' ? 0.08 : 0.05) * d[i * 6 + 3]!, g })).filter(t => !t.g) })
    if (!changed) return
    this.shade(groves)
    this.plants.renew()
  }

  private trees({ kind, data }: TreeBatch): THREE.InstancedMesh {
    const n = data.length / 6, mesh = new THREE.InstancedMesh(this.entire ? this.plants.full(kind) : this.leanModel(kind), this.lean(this.plants.on), n)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [x, y, z, k, r, tint] = data.subarray(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number]
      mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(up, r), s.setScalar(k)))
      mesh.setColorAt(i, leaves(c, tint))
    }
    mesh.castShadow = mesh.receiveShadow = true
    Object.assign(mesh.userData, { data, kind, gone: new Uint8Array(n) } satisfies Grove)
    return mesh
  }

  setInset(pixels: number): void {
    this.inset = pixels
    this.resize()
  }

  /** 0 by day, 1 in the dead of night. */
  get dark(): number { return daylight(this.hour).night }
  /** Lamps in the streets and on the gates. */
  get lights(): Light[] { return [...lightsOf(this.things.all), ...(this.info?.lanterns ?? []).map(l => ({ ...l, power: 0.9 }))] }

  /** Small things and lit windows stay in the picture up to the horizon; costs speed, so only the photo mode asks for it. */
  set distant(on: boolean) { this.further = on ? FURTHER : 0; this.afar.value = on ? 1 : 0; this.smokeAt.x = Infinity; this.dirty = true }

  setHour(hour: number): void {
    this.hour = hour
    this.flood()
    this.dirty = true
  }

  /** Place of a map point on the canvas, in pixels of the page; null behind the eye. */
  project([x, y, z]: Pt3): Pt | null {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement, v = new THREE.Vector3(x, z, -y)
    const eye = this.flat ? this.above : this.camera
    eye.updateMatrixWorld()
    if (v.clone().applyMatrix4(eye.matrixWorldInverse).z > -0.1) return null
    v.project(eye)
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]
  }

  /** What the camera sees, without the panels, as JPEG in base64. Works in a tab nobody looks at as well. */
  snapshot(width = 1280, over?: (ctx: CanvasRenderingContext2D, place: (p: Pt3) => Pt | null, scale: number) => void): string {
    const { inset } = this, canvas = document.createElement('canvas'), from = this.renderer.domElement
    this.flight = null
    this.setInset(0)
    this.dirty = true
    this.frame(performance.now())
    // Read in the same task: later the drawing may be gone.
    canvas.width = Math.min(width, from.width)
    canvas.height = Math.round((canvas.width * from.height) / from.width)
    const ctx = canvas.getContext('2d')!, k = canvas.width / from.clientWidth
    ctx.drawImage(from, 0, 0, canvas.width, canvas.height)
    over?.(ctx, p => { const q = this.project(p); return q && [q[0] * k, q[1] * k] }, Math.max(1, k))
    this.setInset(inset)
    this.dirty = true
    return canvas.toDataURL('image/jpeg', 0.86).split(',')[1]!
  }

  /** What the camera sees, as a picture of `side` pixels or more on its longer side. */
  photograph(side = 3840): Promise<Blob> {
    const { renderer } = this, { domElement: canvas, capabilities } = renderer, { clientWidth: w, clientHeight: h } = canvas
    const k = Math.min(Math.max(devicePixelRatio, side / Math.max(w, h)), capabilities.maxTextureSize / Math.max(w, h))
    renderer.setPixelRatio(k)
    renderer.setSize(w, h, false)
    this.dirty = true
    this.frame(performance.now())
    // Taken in the same task: later the drawing may be gone.
    const picture = new Promise<Blob>((good, bad) => canvas.toBlob(b => { if (b) good(b); else bad(new Error('no picture')) }, 'image/png'))
    this.resize()
    this.frame(performance.now())
    return picture
  }

  /** What stands on screen, for a file. */
  pieces() {
    const all = this.city.children
    return {
      houses: all.filter(o => o.userData.houses) as THREE.Mesh[], trees: all.filter(o => o.userData.data) as THREE.InstancedMesh[], wheels: this.wheels, land: this.terrain!.parts,
      geometry, leaves, plant: (kind: TreeKind) => this.plants.full(kind), material: (id: MaterialId) => this.material(id),
    }
  }

  /** The land from right above under even light: the town or the whole slab, north at the top. `fine` is the wish in pixels a metre. */
  async groundPicture(part: 'town' | 'all', fine: number, most: number): Promise<OffscreenCanvas> {
    const { extent: e } = this.info!, box = part === 'town' ? this.town : { x: e.minX, y: e.minY, w: e.maxX - e.minX, h: e.maxY - e.minY }, k = Math.min(fine, most / Math.max(box.w, box.h)), w = Math.round(box.w * k), h = Math.round(box.h * k), SIDE = 1024
    const stage = new THREE.Scene(), root = new THREE.Group(), eye = new THREE.OrthographicCamera(), canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d')!
    const target = new THREE.WebGLRenderTarget(SIDE, SIDE, { type: THREE.HalfFloatType, samples: 4 }), half = new Uint16Array(SIDE * SIDE * 4), u = this.air.uniforms, light = this.lamps.lit
    root.rotation.x = -Math.PI / 2
    // Meshes of its own, so that the ones on screen stay where they are.
    root.add(...this.terrain!.parts.filter(p => p.part === part).map(p => new THREE.Mesh(p.mesh.geometry, p.mesh.material)))
    stage.add(root, new THREE.AmbientLight('#ffffff', Math.PI))
    const bytes = screenBytes(1)
    try {
      for (let y = 0; y < h; y += SIDE) for (let x = 0; x < w; x += SIDE) {
        const x0 = box.x + x / k, top = box.y + box.h - y / k
        Object.assign(eye, { left: 0, right: SIDE / k, top: 0, bottom: -SIDE / k, near: 1, far: 9000 })
        eye.position.set(x0, 4000, -top)
        eye.rotation.set(-Math.PI / 2, 0, 0)
        eye.updateProjectionMatrix()
        // Neither rain nor lamps belong to the picture. The screen is drawn between the pieces, with all of them.
        const was = [u.wetness.value, u.snowing.value, light.value] as const
        u.wetness.value = u.snowing.value = light.value = 0
        this.renderer.setRenderTarget(target)
        this.renderer.clear()
        this.renderer.render(stage, eye)
        this.renderer.setRenderTarget(null)
        ;[u.wetness.value, u.snowing.value, light.value] = was
        await this.renderer.readRenderTargetPixelsAsync(target, 0, 0, SIDE, SIDE, half)
        ctx.putImageData(pictureOf(half, SIDE, bytes), x, y)
      }
    } finally { target.dispose() }
    return canvas
  }

  /** Frames the whole built-up area. */
  overview(animate = true): void {
    if (!this.info) return
    const { centre, radius } = this.info
    const target = new THREE.Vector3(centre[0], this.foreign ? 0 : this.ground(...centre), -centre[1])
    const fit = radius / Math.tan((this.camera.fov * Math.PI) / 360) / Math.min(1, this.camera.aspect * (1 - Math.abs(this.inset) / this.renderer.domElement.clientWidth))
    // High land is looked at from the opposite side and from lower down, so that its height shows.
    const land = this.foreign ? null : this.terrain!.rise(...centre), high = land ? Math.min(1, Math.max(0, (land.height - 25) / 35)) : 0, from = new THREE.Vector3(-0.35, 0, 0.85)
    if (land && land.above > 22) from.lerp(new THREE.Vector3(-land.dir[0], 0, land.dir[1]), 0.85)
    this.lookFrom(target.clone().add(from.normalize().setY(0.78 - 0.36 * high).normalize().multiplyScalar(fit * 1.12)), target, animate)
    this.controls.maxDistance = fit * 3
  }

  /** Nearer to what the camera looks at, or further from it. */
  zoom(by: number): void {
    const { target, minDistance, maxDistance } = this.controls, sight = (this.flight?.to ?? this.camera.position).clone().sub(this.flight?.toTarget ?? target), far = Math.min(maxDistance, Math.max(minDistance, sight.length() * by)), middle = (this.flight?.toTarget ?? target).clone()
    this.lookFrom(middle.clone().add(sight.setLength(far)), middle, true)
  }

  lookFrom(position: THREE.Vector3, target: THREE.Vector3, animate: boolean): void {
    this.untouched = false
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.flight = { from: this.camera.position.clone(), to: position, fromTarget: this.controls.target.clone(), toTarget: target, start: performance.now() }
      return
    }
    this.flight = null
    this.camera.position.copy(position)
    this.controls.target.copy(target)
    if (this.nailed) this.camera.lookAt(target); else this.controls.update()
    this.dirty = true
  }

  /** The view from right above; null for the usual one. */
  get table(): FlatView | null { return this.flat }
  set table(view: FlatView | null) {
    this.flat = view
    if (view) this.flight = null
    this.controls.enabled = !view && !this.nailed && !this.onFoot
    this.air.dome.visible = this.air.drifting.visible = !view
    this.dirty = true
  }

  /** Makes the programs for drawing straight to the page ahead of time. */
  async readyForTable(look: Look): Promise<void> { this.renderer.setRenderTarget(look.grade === 'natural' ? null : this.post.canvas); const ready = this.renderer.compileAsync(this.scene, this.camera); this.renderer.setRenderTarget(null); await ready }

  /** Puts the camera, the sun and small things in place for a rectangle of the map, seen from right above. `middle` and `reach` tell what the light has to cover. */
  private aim(at: Pt, turn: number, w: number, h: number, middle: Pt, reach: number, all: boolean): void {
    const { above } = this, x = middle[0], y = middle[1], close = all || reach < DETAIL_RANGE
    Object.assign(above, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2, near: 1, far: HIGH + 1000 })
    above.position.set(at[0], HIGH, -at[1])
    above.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (turn * Math.PI) / 180).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2))
    above.updateProjectionMatrix()
    above.updateMatrixWorld()
    this.plants.show(false)
    this.whole(close)
    this.grass.hide()
    this.light(new THREE.Vector3(x, this.ground(x, y), -y), reach + 25)
    for (const d of this.details) d.mesh.visible = close && Math.hypot(d.centre.x - x, d.centre.z + y) < reach + CELL
    this.things.cull(new THREE.Vector3(x, y, close ? this.ground(x, y) : HIGH), close ? reach : 0)
    this.air.fog.density = 0
    this.sea.reflect(this.renderer, this.scene, null, new THREE.Vector2())
  }

  /** The city from right above in any size, drawn piece by piece: `w` by `h` metres around `at`, `fine` pixels on a metre. */
  async tablePicture({ at, turn, w, h, fine, look, day = false }: { at: Pt; turn: number; w: number; h: number; fine: number; look: Look; /** By daylight, whatever the hour. */ day?: boolean }): Promise<OffscreenCanvas> {
    // The pen looks at what is around, so with a filter the pieces overlap by `RIM` pixels.
    const SIDE = 1024, filter = look.grade !== 'natural', RIM = filter ? 32 : 0, STEP = SIDE - RIM * 2, W = Math.round(w * fine), H = Math.round(h * fine), canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d')!, half = new Uint16Array(filter ? 0 : SIDE * SIDE * 4), plain = new Uint8Array(filter ? SIDE * SIDE * 4 : 0)
    const target = new THREE.WebGLRenderTarget(SIDE, SIDE, { type: THREE.HalfFloatType, samples: 4, ...(filter ? { depthTexture: new THREE.DepthTexture(SIDE, SIDE, THREE.FloatType) } : {}) }), ready = filter ? new THREE.WebGLRenderTarget(SIDE, SIDE, { depthBuffer: false }) : null, hidden = [this.air.dome, this.air.drifting, ...(this.fence ? [this.fence] : [])], seen = hidden.map(o => o.visible)
    const bytes = screenBytes(this.renderer.toneMappingExposure)
    // Nothing else is drawn meanwhile, or the light would follow the page.
    this.shooting = true
    const { hour } = this
    if (day && (hour < 9 || hour > 16)) this.setHour(14)
    try {
      for (const o of hidden) o.visible = false
      this.sky.intensity = this.air.step(0, false)
      for (let top = 0; top < H; top += STEP) for (let left = 0; left < W; left += STEP) {
        const x = left - RIM, y = top - RIM, mid = under({ at, turn }, [(x + SIDE / 2) / fine - w / 2, (y + SIDE / 2) / fine - h / 2])
        this.aim(mid, turn, SIDE / fine, SIDE / fine, at, Math.hypot(w, h) / 2, true)
        this.renderer.shadowMap.needsUpdate = !left && !top
        this.renderer.setRenderTarget(target)
        this.renderer.clear()
        this.renderer.render(this.scene, this.above)
        if (ready) this.post.finish(target, this.above, look, 0, { x, y: H - y - SIDE, w: W, h: H, line: penOn(fine) }, ready)
        this.renderer.setRenderTarget(null)
        if (ready) await this.renderer.readRenderTargetPixelsAsync(ready, 0, 0, SIDE, SIDE, plain); else await this.renderer.readRenderTargetPixelsAsync(target, 0, 0, SIDE, SIDE, half)
        ctx.putImageData(ready ? upright(plain, SIDE) : pictureOf(half, SIDE, bytes), x, y, RIM, RIM, STEP, STEP)
      }
    } finally {
      target.depthTexture?.dispose()
      target.dispose()
      ready?.dispose()
      hidden.forEach((o, i) => { o.visible = seen[i]! })
      this.shooting = false
      this.setHour(hour)
    }
    return canvas
  }

  private frame(now: number): void {
    if (this.shooting) return
    if (this.flight) {
      const f = this.flight, t = Math.min(1, (now - f.start) / 900), k = 1 - (1 - t) ** 3
      this.camera.position.lerpVectors(f.from, f.to, k)
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, k)
      if (t === 1) this.flight = null
      if (this.nailed) this.camera.lookAt(this.controls.target)
      this.dirty = true
    }
    if (!this.onFoot && !this.flat) {
      if (!this.nailed) this.controls.update()
      // Never look from inside a mountain.
      const { x, y, z } = this.camera.position, low = this.terrain?.contains(x, -z, 0) ? this.terrain.height(x, -z) + 2 : -Infinity
      if (y < low) { this.camera.position.y = low; this.camera.lookAt(this.controls.target); this.dirty = true }
    }
    // With nothing but wind and water going on, half the frames are enough, and the shadows stay.
    const { effects } = this, moving = effects.motion && this.info !== null
    if (!this.dirty && !(moving && now - this.drawn > 28)) return
    const eye = this.camera.position, far = eye.distanceTo(this.controls.target), seconds = Math.min(0.1, (now - this.drawn) / 1000)
    this.drawn = now
    if (this.flat) {
      const { at, turn, scale } = this.flat, { clientWidth: w, clientHeight: h } = this.renderer.domElement
      if (this.dirty) { this.dirty = false; this.aim(at, turn, w / scale, h / scale, at, Math.hypot(w, h) / scale / 2, false) }
      this.sky.intensity = this.air.step(seconds, moving)
      this.things.float(this.sea.level, this.air.uniforms.airTime.value, 0, (x, y) => this.ground(x, y))
      this.air.fog.density = 0
      const { look, page } = this.flat
      if (!look || look.grade === 'natural') { this.renderer.render(this.scene, this.above); return }
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2()), k = size.y / h, [W, H] = page ?? [w, h]
      this.post.render(this.scene, this.above, { ...effects, corners: false, glow: false, mirror: false, ...look }, { radius: 1, fog: 0, sun: { way: this.air.uniforms.sunWay.value, power: 0 }, sheet: { x: ((W - w) / 2) * k, y: ((H - h) / 2) * k, w: W * k, h: H * k, line: penOn(scale * k) } })
      return
    }
    if (this.dirty) {
      this.dirty = false
      this.light()
      for (const d of this.details) d.mesh.visible = Math.hypot(d.centre.x - eye.x, eye.y, d.centre.z - eye.z) < DETAIL_RANGE + CELL / 2 + this.further
      this.things.cull(new THREE.Vector3(eye.x, -eye.z, eye.y), this.further)
      this.air.dome.position.copy(eye)
      this.plants.show(true)
      this.whole(false)
      this.plants.update(this.camera)
      this.grass.update(this.controls.target.x, -this.controls.target.z, far, (x, y) => this.ground(x, y))
      this.camera.near = this.onFoot ? 0.12 : Math.max(0.3, far / 200)
      this.camera.updateProjectionMatrix()
      this.air.look(far, this.onFoot)
      if (this.smokeAt.distanceTo(eye) > 40) this.smoke(eye, moving)
    }
    this.sky.intensity = this.air.step(seconds, moving)
    if (moving) for (const w of this.wheels) w.group.rotateOnAxis(w.axis, w.speed * this.options.water.flow * seconds)
    this.things.float(this.sea.level, this.air.uniforms.airTime.value, moving ? 0.35 + this.options.water.waves * (0.3 + this.options.weather.wind) : 0, (x, y) => this.ground(x, y))
    const whole = Post.wanted(effects)
    // Fog is mixed in after the exposure when the picture goes straight to the screen.
    this.air.fog.color.copy(this.air.uniforms.skyHorizon.value).multiplyScalar(whole ? 1 : this.renderer.toneMappingExposure)
    this.reflect(effects.mirror && this.terrain !== null && !!this.info?.wet && this.camera.reversedDepth === this.renderer.capabilities.reversedDepthBuffer)
    if (!whole) { this.renderer.render(this.scene, this.camera); return }
    const { sunWay, starry } = this.air.uniforms
    this.post.render(this.scene, this.camera, effects, { radius: this.onFoot ? 1.3 : Math.max(1.5, Math.min(6, far * 0.012)), fog: this.air.fog.density, sun: { way: sunWay.value, power: (1 - starry.value) * (1 - this.air.overcast) } })
  }

  private reflect(on: boolean): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    if (!on) { this.sea.reflect(this.renderer, this.scene, null, size); return }
    this.plants.show(false)
    const small = [...this.grass.meshes, this.air.dome, this.air.drifting, ...this.details.map(d => d.mesh), ...(this.fence ? [this.fence] : []), ...(this.wakes.mesh ? [this.wakes.mesh] : [])].filter(o => o.visible)
    for (const o of small) o.visible = false
    this.things.mirrored(true)
    this.terrain!.mirrored = true
    this.sea.reflect(this.renderer, this.scene, this.camera, size)
    this.terrain!.mirrored = false
    this.things.mirrored(false)
    for (const o of small) o.visible = true
    this.plants.show(true)
  }

  /** Every fourth chimney or so smokes; only the near ones are drawn. */
  private smoke(eye: THREE.Vector3, on: boolean): void {
    this.smokeAt.copy(eye)
    const far = (c: readonly [number, number, number]) => Math.hypot(c[0] - eye.x, -c[1] - eye.z, c[2] - eye.y)
    this.air.kindle(on ? this.chimneys.map(c => ({ c, d: far(c) })).filter(o => o.d < (this.further ? 2000 : 700)).sort((a, b) => a.d - b.d).slice(0, 160).map(o => o.c) : [])
  }

  private light(target = this.controls.target, reach = this.camera.position.distanceTo(target) * 1.15): void {
    const mood = this.options.night, d = this.air.daylight(this.hour, mood.dark)
    this.sun.color.copy(d.sunColour); this.sun.intensity = d.sunIntensity
    // Lamps are lit early under a black sky.
    const dusk = Math.max(d.night, Math.max(0, this.air.overcast - 0.6) * 1.1)
    this.lamps.power = mood.lamps * dusk
    this.beams.style(mood.lighthouse, mood.lamps * dusk)
    this.beams.away = this.flat !== null
    this.sky.color.copy(d.skyColour); this.sky.groundColor.copy(d.groundColour)
    // Up close the same glow would burn out the window bars.
    this.night.value = dusk * (this.onFoot ? 0.9 : 2.4)
    if (!this.info) return
    // The shadow box follows the view: sharp up close, whole city from afar.
    const e = this.info.extent, whole = Math.hypot(e.maxX - e.minX, e.maxY - e.minY) / 2
    const r = Math.min(whole, Math.max(this.flat || this.shooting ? 30 : 90, reach)), s = this.sun.shadow.camera
    const centre = r >= whole ? new THREE.Vector3((e.minX + e.maxX) / 2, 0, -(e.minY + e.maxY) / 2) : target.clone()
    const step = (r * 2) / 256
    centre.set(Math.round(centre.x / step) * step, Math.round(centre.y / step) * step, Math.round(centre.z / step) * step)
    this.sun.target.position.copy(centre)
    this.sun.position.copy(centre).addScaledVector(d.direction, whole + 400)
    s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = (whole + 400) * 2
    s.updateProjectionMatrix()
    // Bias is a fraction of the depth range; keep it near 5 cm, or walls lose the shadow at their foot.
    this.sun.shadow.bias = -0.05 / (s.far - s.near)
    this.sun.shadow.normalBias = (r / this.sun.shadow.mapSize.x) * 1.5
    this.renderer.shadowMap.needsUpdate = true
  }
}

/** Width of the pen, in pixels, for a map with so many pixels on a metre. */
const penOn = (fine: number): Sheet['line'] => Math.max(1, Math.min(6, 0.8 + fine * 0.07))
/** The card counts rows from below. */
function upright(from: Uint8Array, side: number): ImageData {
  const image = new ImageData(side, side)
  for (let j = 0; j < side; j++) image.data.set(from.subarray((side - 1 - j) * side * 4, (side - j) * side * 4), j * side * 4)
  return image
}
/** Linear light of the card, as half floats, to the bytes of a picture. */
const screenBytes = (exposure: number): Uint8ClampedArray => Uint8ClampedArray.from({ length: 65536 }, (_, i) => { const v = THREE.DataUtils.fromHalfFloat(i) * exposure; return v > 0 ? 255 * (v < 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055) : 0 })
function pictureOf(half: Uint16Array, side: number, bytes: Uint8ClampedArray): ImageData {
  const image = new ImageData(side, side), { data } = image
  // The card counts rows from below.
  for (let j = 0; j < side; j++) for (let i = 0, a = (side - 1 - j) * side * 4, b = j * side * 4; i < side; i++, a += 4, b += 4) { data[b] = bytes[half[a]!]!; data[b + 1] = bytes[half[a + 1]!]!; data[b + 2] = bytes[half[a + 2]!]!; data[b + 3] = 255 }
  return image
}

/** Colour that leaves are multiplied by; `tint` is 0..1. */
const leaves = (c: THREE.Color, tint: number): THREE.Color => c.setHSL(0.2 + tint * 0.1, 0.18 + tint * 0.2, 0.78 + tint * 0.16)

function release(group: THREE.Group): void {
  group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose() })
}

function groundTexture(image: ImageBitmap): THREE.Texture {
  const t = new THREE.Texture(image)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  t.flipY = false
  // The bitmap is opaque; claiming it is premultiplied skips a slow per-pixel conversion on upload.
  t.premultiplyAlpha = true
  t.needsUpdate = true
  return t
}

function geometry(a: MeshArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(a.positions, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(a.normals, 3, true))
  g.setAttribute('uv', new THREE.BufferAttribute(a.uvs, 2))
  g.setAttribute('color', new THREE.BufferAttribute(a.colours instanceof Uint8Array ? linear(a.colours) : a.colours, 3, true))
  g.setIndex(new THREE.BufferAttribute(a.indices, 1))
  return g
}
