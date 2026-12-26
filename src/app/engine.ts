import type { HouseFact } from '../build/buildings/house.ts'
import { noEdits, type Edits } from '../core/edits.ts'
import { defaultOptions, type StyleOptions } from '../core/options.ts'
import type { CityInfo, Request, Response } from './protocol.ts'
import type { CityScene, Shape } from './scene.ts'

/** The worker does not use road settings; a fixed value keeps them from forcing a full rebuild. */
const ROADS = defaultOptions().roads

export interface Look { options: StyleOptions; edits: Edits }

/** Talks to the build worker. While a build runs, newer options replace the waiting ones. */
export class Engine {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  private readonly scene: CityScene
  options: StyleOptions
  edits: Edits = noEdits()
  /** What stands on every plot now, by building id. */
  facts = new Map<number, HouseFact>()
  info: CityInfo | null = null
  private shape: Shape | null = null
  private sequence = 0
  private fresh = true
  private loading: { id: number; state: Look; resolve: (i: CityInfo) => void; reject: (e: Error) => void } | null = null
  private busy = false
  private queued = false
  private painted = ''
  private asked = ''
  onBusy: ((busy: boolean) => void) | null = null
  onBuilt: ((ms: number) => void) | null = null
  onError: ((message: string) => void) | null = null

  constructor(scene: CityScene, options: StyleOptions) {
    this.scene = scene
    this.options = options
    // Made here, not in the worker: a nested worker would start only when its busy parent is done.
    const ports = [0, 1].map(() => {
      const helper = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' }), { port1, port2 } = new MessageChannel()
      helper.postMessage(port1, [port1])
      return port2
    })
    this.worker.postMessage({ type: 'helpers', ports } satisfies Request, ports)
    this.worker.onmessage = (e: MessageEvent<Response>) => void this.receive(e.data)
    this.worker.onerror = e => { this.busy = false; this.onBusy?.(false); this.onError?.(`Сбой построения: ${e.message}`) }
  }

  /** Rejects with a message for the user; the previous city then stays on screen. */
  load(name: string, text: string, state: Look = { options: this.options, edits: noEdits() }): Promise<CityInfo> {
    this.loading?.reject(new Error('Загрузка отменена: выбран другой город.'))
    return new Promise((resolve, reject) => {
      this.loading = { id: ++this.sequence, state, resolve, reject }
      this.post({ type: 'load', id: this.sequence, name, text })
    })
  }

  restyle(options: StyleOptions, edits = this.edits): void {
    this.options = options
    this.edits = edits
    // Roads are drawn by the scene, so they change at once and need no build.
    this.scene.styleRoads(options)
    if (this.shape && this.wanted() !== this.asked) this.build()
  }

  private wanted(): string { const { roads: _, ...o } = this.options; return JSON.stringify([this.sequence, o, this.edits]) }

  private build(): void {
    if (this.busy) { this.queued = true; return }
    this.busy = true
    this.asked = this.wanted()
    this.onBusy?.(true)
    // Repainting the ground is the slow part and depends on few options.
    const { trees: _t, relief: _r, waterColour: _w, ...look } = this.options.environment, key = JSON.stringify(look) + this.sequence
    this.post({ type: 'build', id: this.sequence, options: { ...this.options, roads: ROADS }, edits: this.edits, paint: key !== this.painted, fresh: this.fresh, tiled: this.scene.tiled })
    this.painted = key
    this.fresh = false
  }

  /** The scene no longer matches what the worker built last. */
  private repeat(): void { this.painted = ''; this.asked = ''; this.fresh = true }

  private post(m: Request): void { this.worker.postMessage(m) }

  private async receive(m: Response): Promise<void> {
    if (m.type === 'loaded') {
      if (m.id !== this.loading?.id) return
      this.shape = m.grid
      this.painted = ''
      this.fresh = true
      Object.assign(this, this.loading.state)
      this.info = m.info
      this.facts = new Map()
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
        if (m.type === 'patched') this.scene.replaceHouses(m.cells, m.houses)
        else await this.scene.showMeshes(m.meshes, this.shape, m.heights, m.maps, m.roads, this.options)
        for (const [id, f] of m.facts) this.facts.set(id, f)
        this.onBuilt?.(m.ms)
      } catch (e) { this.repeat(); this.onError?.(`Не удалось показать город: ${(e as Error).message}`) }
    }
    this.busy = false
    if (this.queued) { this.queued = false; this.build() } else this.onBusy?.(false)
  }
}
