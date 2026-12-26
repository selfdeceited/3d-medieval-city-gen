import type { StyleOptions } from '../core/options.ts'
import type { CityInfo, Request, Response } from './protocol.ts'
import type { CityScene, Shape } from './scene.ts'

/** Talks to the build worker. While a build runs, newer options replace the waiting ones. */
export class Engine {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  private readonly scene: CityScene
  private options: StyleOptions
  private shape: Shape | null = null
  private sequence = 0
  private loading: { id: number; resolve: (i: CityInfo) => void; reject: (e: Error) => void } | null = null
  private busy = false
  private queued = false
  private painted = ''
  onBusy: ((busy: boolean) => void) | null = null
  onBuilt: ((ms: number) => void) | null = null
  onError: ((message: string) => void) | null = null

  constructor(scene: CityScene, options: StyleOptions) {
    this.scene = scene
    this.options = options
    this.worker.onmessage = (e: MessageEvent<Response>) => void this.receive(e.data)
    this.worker.onerror = e => { this.busy = false; this.onBusy?.(false); this.onError?.(`Сбой построения: ${e.message}`) }
  }

  /** Rejects with a message for the user; the previous city then stays on screen. */
  load(name: string, text: string): Promise<CityInfo> {
    this.loading?.reject(new Error('Загрузка отменена: выбран другой город.'))
    return new Promise((resolve, reject) => {
      this.loading = { id: ++this.sequence, resolve, reject }
      this.post({ type: 'load', id: this.sequence, name, text })
    })
  }

  restyle(options: StyleOptions): void {
    this.options = options
    if (this.shape) this.build()
  }

  private build(): void {
    if (this.busy) { this.queued = true; return }
    this.busy = true
    this.onBusy?.(true)
    // Repainting the ground is the slow part and depends on few options.
    const { trees: _t, relief: _r, waterColour: _w, ...look } = this.options.environment, key = JSON.stringify(look) + this.sequence
    this.post({ type: 'build', id: this.sequence, options: this.options, paint: key !== this.painted })
    this.painted = key
  }

  private post(m: Request): void { this.worker.postMessage(m) }

  private async receive(m: Response): Promise<void> {
    if (m.type === 'loaded') {
      if (m.id !== this.loading?.id) return
      this.shape = m.grid
      this.painted = ''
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
    if (m.type === 'failed') { this.painted = ''; this.onError?.(m.message) }
    else if (this.shape && m.id === this.sequence) {
      try {
        await this.scene.showMeshes(m.meshes, this.shape, m.heights, m.maps, this.options)
        this.onBuilt?.(m.ms)
      } catch (e) { this.painted = ''; this.onError?.(`Не удалось показать город: ${(e as Error).message}`) }
    }
    this.busy = false
    if (this.queued) { this.queued = false; this.build() } else this.onBusy?.(false)
  }
}
