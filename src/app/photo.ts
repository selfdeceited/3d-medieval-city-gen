import { CHOICES, type Weather } from '../core/options.ts'
import { MOST_SHOTS, type Shot } from '../core/project.ts'
import { el } from './form.ts'
import type { Look } from './graphics.ts'
import { lookTools } from './LookTools.tsx'
import { Music } from './music.ts'
import type { CityScene } from './scene.ts'
import type { Store } from './ui/store.ts'
import type { Walk } from './walk.ts'

/** Without a move of the mouse the controls leave the picture after this many milliseconds. */
const IDLE = 3000, IDLE_BUSY = 9000
const STEPS = /^(Key[WASD]|Arrow.*|Shift.*)$/
const QUIET = 'city-upscale-3d quiet'
const wantsMusic = (): boolean => { try { return localStorage.getItem(QUIET) !== '1' } catch { return true } }

export interface PhotoSource {
  scene: CityScene
  walk: Walk
  weather: () => Weather
  setWeather: (w: Weather) => void
  changed: (on: boolean) => void
  look: Store<Look>
  save: (picture: Blob, end: string) => void
  warn: (text: string) => void
}

/** Nothing but the city on the whole screen, with a camera that can be nailed to its place. */
export class Photo {
  private readonly source: PhotoSource
  private readonly dock: HTMLElement
  private readonly music = new Music()
  private readonly weather = el('select', {}, ...CHOICES.weather.map(([value, text]) => el('option', { value }, text)))
  private readonly take = el('button', { type: 'button', id: 'photo-shot', className: 'primary', title: 'Картинка PNG без кнопок, не меньше 3840 пикселей по длинной стороне' }, 'Сохранить снимок')
  private readonly save = el('button', { type: 'button', id: 'keep-shot' }, 'Сохранить точку')
  private readonly hold = el('button', { type: 'button', id: 'fix-camera' })
  private readonly list = el('span', { id: 'shots', role: 'group', ariaLabel: 'Точки съёмки' })
  private readonly drop = el('button', { type: 'button', id: 'drop-shot' }, 'Удалить точку')
  private readonly sound = el('button', { type: 'button', id: 'music', title: 'Спокойная музыка, она сочиняется на ходу' }, 'Музыка')
  private shots: Shot[] = []
  /** The saved point the camera is fixed to. */
  private current = -1
  private full = false
  private idle = 0
  private mouse = [0, 0]
  /** The mode began on foot. */
  private onFoot = false
  active = false

  constructor(root: HTMLElement, source: PhotoSource) {
    this.source = source
    this.dock = root.closest<HTMLElement>('.dock')!
    const leave = el('button', { type: 'button', id: 'leave-photo', title: 'Клавиша Esc' }, 'Выйти')
    root.append(el('label', { className: 'sky' }, el('span', {}, 'Погода'), this.weather), lookTools(source.look, 'photo'), this.take, this.hold, this.save, this.list, this.drop, this.sound, leave)
    this.weather.onchange = () => source.setWeather(this.weather.value as Weather)
    this.take.onclick = () => void this.picture()
    this.save.onclick = () => { this.shots = [...this.shots, this.here()]; this.current = this.shots.length - 1; this.fix(true); this.list.querySelectorAll('button')[this.current]?.focus() }
    this.hold.onclick = () => { this.fix(!source.scene.fixed) }
    this.drop.onclick = () => { this.shots = this.shots.filter((_, i) => i !== this.current); this.current = -1; this.show(); this.hold.focus() }
    this.sound.onclick = () => {
      const on = !this.music.playing
      if (on) this.music.start(); else this.music.stop()
      try { localStorage.setItem(QUIET, on ? '0' : '1') } catch { /* storage is closed */ }
      this.show()
    }
    leave.onclick = () => this.leave()
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) this.full = this.active
      else if (this.full) { this.full = false; this.leave() }
    })
    window.addEventListener('keydown', e => {
      if (!this.active) return
      // Walking about should not bring the controls back.
      if (!STEPS.test(e.code) || this.dock.contains(e.target as Node)) this.wake()
      if (e.key === 'Escape') this.leave()
    })
    window.addEventListener('pointerdown', e => { if (this.active && e.pointerType !== 'mouse') this.wake() })
    window.addEventListener('pointermove', e => {
      // Hiding the pointer can report a move that never happened, and dragging the view should not bring the controls back.
      if (!this.active || (e.buttons && !this.dock.contains(e.target as Node)) || (e.clientX === this.mouse[0] && e.clientY === this.mouse[1])) return
      this.mouse = [e.clientX, e.clientY]
      this.wake()
    })
  }

  get points(): readonly Shot[] { return this.shots }
  set points(list: readonly Shot[]) { this.shots = [...list]; this.current = -1; this.show() }

  enter(): void {
    if (this.active) return
    const { walk } = this.source
    this.active = true
    this.onFoot = walk.active
    walk.quiet = true
    if (document.pointerLockElement) document.exitPointerLock()
    document.body.classList.add('photo')
    this.weather.value = this.source.weather()
    if (wantsMusic()) this.music.start()
    // Refused in some embedded pages; the mode then fills the window.
    try { void Promise.resolve(document.documentElement.requestFullscreen() as unknown).then(() => { if (!this.active && document.fullscreenElement) void document.exitFullscreen() }, () => {}) } catch { /* no full screen here */ }
    this.source.changed(true)
    this.show()
    this.wake()
    this.source.scene.renderer.domElement.focus()
  }

  leave(): void {
    if (!this.active) return
    const { walk } = this.source
    this.active = false
    clearTimeout(this.idle)
    document.body.classList.remove('photo', 'still')
    this.fix(false)
    walk.quiet = false
    this.music.stop()
    this.full = false
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    // A point at eye level may have put the user on the street; the overview returns.
    if (walk.active && !this.onFoot) walk.stop()
    this.source.changed(false)
  }

  private async picture(): Promise<void> {
    const { scene, save, warn } = this.source
    this.take.disabled = true
    try { save(await scene.photograph(), 'png') } catch { warn('Снимок не получился: видеокарте не хватило памяти. Закройте лишние вкладки и попробуйте ещё раз.') } finally { this.take.disabled = false }
  }

  /** Heights are kept above the ground, so a point follows the land when the relief changes. */
  private here(): Shot {
    const { scene, walk } = this.source, view = scene.viewpoint, foot = walk.active, [x, , z] = foot ? view : view.slice(3), low = scene.ground(x!, -z!)
    return { view: view.map((v, i) => (i % 3 === 1 ? Math.round((v - low) * 100) / 100 : v)), foot }
  }

  private go(index: number): void {
    const { scene, walk } = this.source, { view, foot } = this.shots[index]!, [x, , z] = foot ? view : view.slice(3), low = scene.ground(x!, -z!)
    const eye = scene.controls.target.clone().set(view[0]!, view[1]! + low, view[2]!), target = eye.clone().set(view[3]!, view[4]! + low, view[5]!), flies = !foot && !walk.active
    this.current = index
    this.fix(true)
    if (foot) walk.stand(eye, target); else { walk.stop(false); scene.lookFrom(eye, target, flies) }
    this.show()
  }

  private fix(on: boolean): void {
    if (!on) this.current = -1
    this.source.scene.fixed = on
    this.source.walk.paused = on
    this.show()
  }

  private show(): void {
    const { fixed } = this.source.scene
    this.hold.textContent = fixed ? 'Отпустить камеру' : 'Закрепить камеру'
    this.save.disabled = this.current >= 0 || this.shots.length >= MOST_SHOTS
    this.save.title = this.shots.length >= MOST_SHOTS ? `Больше ${MOST_SHOTS} точек сохранить нельзя, удалите лишнюю` : 'Запомнить этот ракурс и закрепить камеру'
    this.drop.hidden = this.current < 0
    this.sound.setAttribute('aria-pressed', String(this.music.playing))
    if (this.list.childElementCount !== this.shots.length) this.list.replaceChildren(...this.shots.map((_, i) => el('button', { type: 'button', ariaLabel: `Точка съёмки ${i + 1}`, title: 'Вернуться к этой точке', onclick: () => this.go(i) }, String(i + 1))))
    this.list.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === this.current)))
  }

  private wake(): void {
    document.body.classList.remove('still')
    clearTimeout(this.idle)
    // Someone at the controls gets more time, but a mouse left there does not keep them in the picture.
    const busy = this.dock.matches(':hover') || document.activeElement === this.weather
    this.idle = window.setTimeout(() => document.body.classList.add('still'), busy ? IDLE_BUSY : IDLE)
  }
}
