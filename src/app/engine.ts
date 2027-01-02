import { tracesOf } from '../core/walling.ts'
import { tr } from '../core/lang.ts'
import { speaking } from './words.ts'
import { floorAt } from '../build/environment/floors.ts'
import type { HouseFact } from '../build/buildings/house.ts'
import type { Barriers } from '../core/foundry.ts'
import type { Ring } from '../core/geom.ts'
import { noEdits, type Edits } from '../core/edits.ts'
import { defaultOptions, type StyleOptions } from '../core/options.ts'
import { learnModels } from '../core/things.ts'
import type { Goal } from '../build/things/guide.ts'
import type { CityInfo, Request, Response } from './protocol.ts'
import type { Flight } from '../core/stairs.ts'
import type { CityScene, Shape } from './scene.ts'

/** The worker uses only the width of roads, to keep things off them; the scene draws the rest, the snow, the night, the weather and the water at once. */
const forWorker = (o: StyleOptions): StyleOptions => ({ ...o, roads: { ...defaultOptions().roads, width: o.roads.width, stairs: o.roads.stairs }, land: { ...o.land, snow: 0 }, night: defaultOptions().night, weather: defaultOptions().weather, water: defaultOptions().water })

export type Groups = Extract<Response, { type: 'groups' }>['groups']
export interface Look { options: StyleOptions; edits: Edits }

/** Talks to the build worker. While a build runs, newer options replace the waiting ones. */
export class Engine {
  private readonly worker = speaking(new Worker(new URL('./worker.start.ts', import.meta.url), { type: 'module' }))
  private readonly scene: CityScene
  options: StyleOptions
  edits: Edits = noEdits()
  /** What stands on every plot now, by building id. */
  facts = new Map<number, HouseFact>()
  info: CityInfo | null = null
  /** Places that signposts and the compass lead to. */
  goals: Goal[] = []
  /** Stairs in the streets now. */
  flights: Flight[] = []
  private shape: Shape | null = null
  private sequence = 0
  private fresh = true
  private loading: { id: number; state: Look; resolve: (i: CityInfo) => void; reject: (e: Error) => void } | null = null
  private busy = false
  private queued = false
  private resting: (() => void)[] = []
  private sorted: ((g: Groups) => void) | null = null
  private walled: ((b: Barriers | null) => void) | null = null
  private painted = ''
  /** Changes of the streets and houses that the ground has. */
  private streets = ''
  /** City whose models are on screen. */
  private shown = 0
  /** Answers are shown in the order they came. */
  private turn = Promise.resolve()
  private asked = ''
  onBusy: ((busy: boolean) => void) | null = null
  onBuilt: ((ms: number) => void) | null = null
  onError: ((message: string) => void) | null = null

  constructor(scene: CityScene, options: StyleOptions) {
    this.scene = scene
    this.options = options
    // Made here, not in the worker: a nested worker would start only when its busy parent is done.
    const ports = [0, 1, 2].map(() => {
      const helper = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' }), { port1, port2 } = new MessageChannel()
      helper.postMessage(port1, [port1])
      return port2
    })
    this.worker.postMessage({ type: 'helpers', ports } satisfies Request, ports)
    this.worker.onmessage = (e: MessageEvent<Response>) => { this.turn = this.turn.then(() => this.receive(e.data)) }
    this.worker.onerror = e => { this.busy = false; this.onBusy?.(false); this.rest(); this.onError?.(tr('Building failed: {0}', e.message)) }
  }

  /** Rejects with a message for the user; the previous city then stays on screen. */
  load(name: string, text: string, state: Look = { options: this.options, edits: noEdits() }): Promise<CityInfo> {
    this.loading?.reject(new Error(tr('Loading was cancelled: another city was chosen.')))
    return new Promise((resolve, reject) => {
      this.loading = { id: ++this.sequence, state, resolve, reject }
      this.post({ type: 'load', id: this.sequence, name, text })
    })
  }

  restyle(options: StyleOptions, edits = this.edits): void {
    this.options = options
    this.edits = edits
    learnModels(edits.models)
    // Roads and light are drawn by the scene, so they change at once.
    this.scene.paved = edits
    this.scene.style(options)
    if (this.shown === this.sequence) this.scene.felled = edits.felled
    if (this.shape && this.wanted() !== this.asked) this.build()
  }

  /** Waits until everything that was asked for is on screen. */
  idle(): Promise<void> { return this.busy || this.loading ? new Promise(ok => this.resting.push(ok)) : Promise.resolve() }
  private rest(): void { for (const f of this.resting.splice(0)) f() }

  private wanted(): string { const { squares: _, ways: _w, felled: _f, ...edits } = this.edits; return JSON.stringify([this.sequence, forWorker(this.options), edits]) }

  private build(): void {
    if (this.busy) { this.queued = true; return }
    this.busy = true
    this.asked = this.wanted()
    this.onBusy?.(true)
    // Repainting the ground is the slow part and depends on few options.
    const { trees: _t, flora: _f, goods: _g, relief: _r, waterColour: _w, ...look } = this.options.environment, streets = JSON.stringify([this.edits.streets, this.edits.site?.moved, tracesOf(this.edits.site?.walls)]), key = JSON.stringify([look, this.edits.halls]) + this.sequence + streets
    this.post({ type: 'build', id: this.sequence, options: forWorker(this.options), edits: this.edits, paint: key !== this.painted, fresh: this.fresh || streets !== this.streets, tiled: this.scene.tiled })
    this.painted = key
    this.streets = streets
    this.fresh = false
  }

  /** The scene no longer matches what the worker built last. */
  private repeat(): void { this.painted = ''; this.asked = ''; this.fresh = true }

  private post(m: Request): void { this.worker.postMessage(m) }

  /** Everything on screen but the houses, sorted by what it is; asked for when the city is written to a file. */
  async groups(): Promise<Groups> {
    await this.idle()
    return new Promise(ok => { this.sorted = ok; this.post({ type: 'groups', id: this.sequence }) })
  }

  /** What stops people inside a frame on the map, with all edits. */
  async barriers(frame: Ring): Promise<Barriers> {
    await this.idle()
    return new Promise((ok, no) => { this.walled = b => { this.walled = null; if (b) ok(b); else no(new Error(tr('the city is not built yet'))) }; this.post({ type: 'barriers', id: this.sequence, frame }) })
  }

  private async receive(m: Response): Promise<void> {
    if (m.type === 'barriers') { this.walled?.(m.barriers); return }
    if (m.type === 'failed') this.walled?.(null)
    if (m.type === 'groups') { this.sorted?.(m.groups); this.sorted = null; return }
    if (m.type === 'loaded') {
      if (m.id !== this.loading?.id) return
      this.shape = m.grid
      this.painted = ''
      this.fresh = true
      Object.assign(this, this.loading.state)
      learnModels(this.edits.models)
      this.info = m.info
      this.facts = new Map()
      this.scene.paved = this.edits
      this.scene.showCity(m.info)
      this.loading.resolve(m.info)
      this.loading = null
      this.build()
      return
    }
    if (m.type === 'failed' && this.loading && m.id === this.loading.id) {
      this.loading.reject(new Error(m.message))
      this.loading = null
      return
    }
    if (m.type === 'failed') { this.repeat(); this.onError?.(m.message) }
    else if (this.shape && m.id === this.sequence) {
      try {
        if (m.type === 'built') Object.assign(this.info!, m.gates)
        if (m.type === 'things') {
          if (m.things) { this.goals = m.things.goals; this.scene.showThings(m.things.list) }
          this.onBuilt?.(m.ms)
        } else if (m.type === 'patched') this.scene.replaceHouses(m.cells, m.houses)
        else await this.scene.showMeshes(m.meshes, this.shape, m.heights, m.maps, m.roads, this.options, m.pools, m.reaches, m.quarries)
        if (m.type === 'built') this.scene.felled = this.edits.felled
        // Things of another city must not stay on these streets.
        if (m.id !== this.shown) this.scene.showThings([])
        this.shown = m.id
        if (m.type === 'built') { this.flights = m.flights; this.scene.floors = floorAt(m.floors); this.info!.plots = m.plots; m.plots.forEach((p, id) => { if (p.gone) this.facts.delete(id) }) }
        if (m.type !== 'things') for (const [id, f] of m.facts) this.facts.set(id, f)
      } catch (e) { this.repeat(); this.onError?.(tr('The city could not be shown: {0}', (e as Error).message)) }
    }
    // Things or a failure come last; the models alone do not end a build.
    if (m.type !== 'things' && m.type !== 'failed') return
    this.busy = false
    if (this.queued) { this.queued = false; this.build() } else { this.onBusy?.(false); this.rest() }
  }
}
