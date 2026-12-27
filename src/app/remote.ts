import * as THREE from 'three'
import { centroid, type Pt } from '../core/geom.ts'
import { describeMarks, whatIsAt, type Under } from '../core/marks.ts'
import { CHOICES, PRESETS } from '../core/options.ts'
import type { EditorAnswer, EditorAsk, Spot } from '../core/remote.ts'
import { optionTable, restyle, RestyleError, withPreset, type Look, type Restyle, type Scope } from '../core/restyle.ts'
import { standing } from '../core/relay.ts'
import { houseOf, ownKind, thing, type Thing } from '../core/things.ts'
import { KINDS, type Kind } from '../core/trades.ts'
import { WARD_TITLES } from '../core/wards.ts'
import type { Source } from './cities.ts'
import type { Engine } from './engine.ts'
import { link } from './link.ts'
import type { Marks } from './marks.ts'
import type { CityScene } from './scene.ts'

export interface RemoteHost {
  engine: Engine
  scene: CityScene
  marks: Marks
  open: (ask: Extract<EditorAsk, { do: 'open' }>) => Promise<Source>
  unsaved: () => boolean
  hour: { get: () => number; set: (h: number) => void }
  /** Shows a new look on the panel and in the city. */
  look: (l: Look) => void
  /** Ends a walk, the photo mode and a wait for a click. */
  free: () => void
  blocked: (kind: string, at: Pt) => string | null
  /** The library of own models changed. */
  library: () => void
  /** Tells the user what was done from outside. */
  tell: (text: string) => void
}

class Refusal extends Error {}
const round = (p: Pt) => `[${p.map(Math.round).join(', ')}]`
const word = (list: readonly (readonly [string, string])[], k: string) => list.find(([v]) => v === k)?.[1].toLowerCase() ?? k

/** Does what the assistant asks, on the page that the user sees. */
export class Remote {
  private readonly host: RemoteHost
  /** Looks before each change from outside. */
  private past: (Look & { hour: number })[] = []
  private line: Promise<void> = Promise.resolve()

  constructor(host: RemoteHost) {
    this.host = host
    const say = link('scene', { ask: ({ id, ask }: { id: number; ask: EditorAsk }) => { this.line = this.line.then(async () => say({ id, answer: await this.answer(ask) })) }, models: () => host.library() })
  }

  /** Another city is open; its looks have nothing to do with the old ones. */
  forget(): void { this.past = [] }

  private async answer(ask: EditorAsk): Promise<EditorAnswer> {
    try {
      if (ask.do === 'open') return await this.open(ask)
      const { engine } = this.host
      if (!engine.info) throw new Refusal('Город ещё не открыт.')
      await engine.idle()
      if (ask.do === 'state') return { text: this.state(ask.options) }
      if (ask.do === 'find') return { text: this.find(ask) }
      if (ask.do === 'change') return await this.change(ask)
      if (ask.do === 'undo') return await this.undo()
      if (ask.do === 'look') return this.look()
      return this.show(ask)
    } catch (e) {
      if (!(e instanceof Refusal || e instanceof RestyleError)) console.error(e)
      return { error: (e as Error).message }
    }
  }

  private picture(): { image: string } { return { image: this.host.scene.snapshot() } }

  private async open(ask: Extract<EditorAsk, { do: 'open' }>): Promise<EditorAnswer> {
    if (this.host.unsaved() && !ask.discard) throw new Refusal(`Во вкладке открыт «${this.host.engine.info?.name}» с несохранёнными правками. Город не открыт. Спросите пользователя: сохранить правки кнопкой «Сохранить» или отбросить (discard: true).`)
    this.host.free()
    await this.host.open(ask)
    await this.host.engine.idle()
    this.host.scene.overview(false)
    this.host.tell(`открыт город «${ask.name}»`)
    return { text: `Открыт.\n${this.state(false)}`, ...this.picture() }
  }

  /** What the open city is made of, for a change by command or by hand. */
  scope(): Scope {
    const { engine, scene } = this.host, info = engine.info!
    return {
      radius: info.radius, houses: info.plots.length, districts: info.districts.length, halls: info.halls, blocked: this.host.blocked, terrain: () => info.land, flights: () => engine.flights, height: (x, y) => scene.ground(x, y),
      thingsOf: (p): Thing[] => scene.things.of(p).map(({ kind, x, y, turn, v, up }) => ({ kind, x, y, turn, v, ...(up === undefined ? {} : { up }) })),
    }
  }
  /** A change made by the hand of the user, by the same rules. Throws when it cannot be done. */
  byHand(c: Restyle): string[] {
    const { options, edits } = this.host.engine, done = restyle({ options, edits }, c, this.scope())
    this.host.look(done)
    return done.said
  }

  /** What marks can point at, as it stands now. */
  private under(): Under {
    const { engine, scene } = this.host, { info, facts, edits, flights } = engine, { land, plots } = info!, now = standing(land, edits.streets, edits.site)
    return {
      streets: now.streets, towers: now.towers ?? [], main: land.main, houses: plots, flights, height: (x, y) => scene.ground(x, y),
      name: id => { const f = facts.get(id); return `${f ? KINDS[f.kind].title.toLowerCase() : 'дом'} #${id}` }, things: scene.things.all.map(t => ({ title: thing(t.kind).title.toLowerCase(), x: t.x, y: t.y })), fences: land.fences, rivers: land.rivers, water: land.water,
    }
  }
  /** The marks on the screen in words, or nothing. */
  marked(): string { const { list, sent } = this.host.marks; return list.length ? `${sent ? 'Пометки из прошлого сообщения, ещё на экране' : 'Пользователь нарисовал поверх города пометки'}:\n${describeMarks(list, this.under())}` : '' }
  private look(): EditorAnswer {
    const { scene, marks, hour, engine } = this.host, { x, y, z } = scene.camera.position, t = scene.controls.target, eye: Pt = [x, -z], at: Pt = [t.x, -t.z], up = y - scene.ground(...eye)
    const image = scene.snapshot(1280, (ctx, place, k) => marks.paint(ctx, place, k))
    return { text: `Страница 3D, «${engine.info!.name}», ${hour.get()} ч. Глаз ${round(eye)}, ${Math.round(up)} м над землёй, смотрит на ${round(at)}: ${whatIsAt(at, this.under())}.\n${this.marked() || 'Пометок на экране нет.'}`, image }
  }

  private house(id: number): string {
    const { info, facts, edits } = this.host.engine, f = facts.get(id), p = info!.plots[id]!
    if (!f) return `#${id}  снесён`
    if (f.model) return `#${id}  своя модель «${f.model.title}» (${f.model.id}), размер ${Math.round(f.model.scale * 100)}%${f.model.tight ? ', участок для неё мал, она выходит за его края' : ''}, район ${p.district}, ${round(p.centre)}`
    return `#${id}  ${KINDS[f.kind].title.toLowerCase()} (${f.kind}), этажей ${f.floors}, стены ${word(CHOICES.walls, f.walls)}, крыша ${word(CHOICES.roof, f.roof)} ${word(CHOICES.cover, f.cover)}, район ${p.district}, ${round(p.centre)}${edits.houses[id] ? ', есть правка' : ''}${edits.site?.moved[id] ? ', передвинут' : ''}`
  }

  private state(options: boolean): string {
    const { engine, scene, hour, unsaved } = this.host, info = engine.info!, { edits } = engine, now = JSON.stringify(engine.options), kinds = new Map<Kind, number>(), homes = new Map<number, number>()
    for (const f of engine.facts.values()) kinds.set(f.kind, (kinds.get(f.kind) ?? 0) + 1)
    for (const p of info.plots) if (!p.gone) homes.set(p.district, (homes.get(p.district) ?? 0) + 1)
    const style = PRESETS.find(p => JSON.stringify(withPreset(p.options, engine.options)) === now), places = Object.keys(edits.places)
    return [
      `«${info.name}», зданий ${engine.facts.size}, время ${hour.get()} ч, погода ${word(CHOICES.weather, engine.options.weather.kind)}, стиль ${style ? `${style.id} (${style.title})` : 'свой'}. Несохранённые правки: ${unsaved() ? 'есть' : 'нет'}.`,
      `Здания: ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`,
      'Районы (номер, название, характер, зданий):', ...info.districts.map((d, i) => `  ${i}  ${d.name}, ${WARD_TITLES[edits.districts[i]?.ward ?? d.ward].toLowerCase()}, ${homes.get(i) ?? 0}${edits.districts[i] ? `, правки ${JSON.stringify(edits.districts[i])}` : ''}`),
      ...(edits.streets ? [`Свои улицы: ${edits.streets.ways.map(w => `${round(w.line[0]!)}…${round(w.line.at(-1)!)} шириной ${w.width} м`).join('; ') || 'нет'}. Снесены дома: ${edits.streets.razed.join(', ') || 'нет'}. Убрано лестниц: ${edits.streets.plain.length}.`] : []),
      ...(edits.site ? [`Передвинуты дома: ${Object.keys(edits.site.moved).join(', ') || 'нет'}. Убраны башни: ${edits.site.towers.map(round).join(', ') || 'нет'}. Правки земли: ${edits.site.land.map(p => `${p.how}${p.by ? ` ${p.by} м` : ''} у ${round(centroid(p.ring))}`).join('; ') || 'нет'}.`] : []),
      ...(edits.models ? [`Свои модели в городе: ${Object.values(edits.models).map(m => { const at = scene.things.all.filter(t => t.kind === ownKind(m.id)); return `${m.id} «${m.title}», на домах ${Object.entries(edits.houses).filter(([, h]) => h.model === m.id).map(([k]) => `#${k}`).join(' ') || 'нет'}, отдельно ${at.length}${at.length ? ` (${at.slice(0, 5).map(t => `${t.place} ${round([t.x, t.y])}`).join('; ')})` : ''}` }).join('. ')}.`] : []),
      ...(info.halls.length ? [`Большие здания (halls): ${info.halls.map((h, i) => `${i} ${h.name ? `«${h.name}» ` : ''}${edits.halls?.[i] ?? h.form} ${round(centroid(h.ring))}`).join('; ')}`] : []),
      ...(edits.swaps ? [`Замены предметов: ${JSON.stringify(edits.swaps)}`] : []),
      `Правки домов: ${JSON.stringify(edits.houses).slice(0, 3000)}`, ...(places.length ? [`Предметы изменены в местах: ${places.slice(0, 60).join(', ')}`] : []),
      ...(options ? ['Настройки (путь = значение, пределы):', ...optionTable(engine.options).map(o => `  ${o.path} = ${JSON.stringify(o.value)}  ${o.allowed}`)] : []),
    ].join('\n')
  }

  private find({ kind, group, district, near, limit }: Extract<EditorAsk, { do: 'find' }>): string {
    const { info, facts } = this.host.engine, [x, y] = near ?? info!.centre, far = (id: number) => Math.hypot(info!.plots[id]!.centre[0] - x, info!.plots[id]!.centre[1] - y)
    const all = [...facts].filter(([id, f]) => (!kind || f.kind === kind) && (!group || KINDS[f.kind].group === group) && (district === undefined || info!.plots[id]!.district === district)).map(([id]) => id).sort((a, b) => far(a) - far(b))
    return all.length ? `Найдено ${all.length}, ближайшие:\n${all.slice(0, limit).map(id => this.house(id)).join('\n')}` : 'Таких зданий нет.'
  }

  private async change({ change, hour, picture }: Extract<EditorAsk, { do: 'change' }>): Promise<EditorAnswer> {
    const { engine } = this.host, before = { options: engine.options, edits: engine.edits, hour: this.host.hour.get() }
    let said: string[] = [], look: Look = before
    if (hour === undefined || Object.keys(change).length) {
      const done = restyle(before, change, this.scope())
      said = done.said
      look = { options: done.options, edits: done.edits }
    }
    this.past = [...this.past, before].slice(-30)
    if (look !== before) this.host.look(look)
    if (hour !== undefined) { this.host.hour.set(hour); said.push(`время: ${hour} ч`) }
    await engine.idle()
    this.host.tell(said.length > 2 ? `изменений ${said.length}` : said.join('; '))
    // What became of a model on a plot is known only now.
    for (const h of change.houses ?? []) if (h.set?.model) said.push(this.house(h.house))
    return { text: `Сделано:\n${said.map(s => `  ${s}`).join('\n')}`, ...(picture ? this.picture() : {}) }
  }

  private async undo(): Promise<EditorAnswer> {
    const before = this.past.pop()
    if (!before) throw new Refusal('Отменять нечего: через MCP этот город ещё не меняли.')
    this.host.look({ options: before.options, edits: before.edits })
    this.host.hour.set(before.hour)
    await this.host.engine.idle()
    this.host.tell('последнее изменение отменено')
    return { text: 'Последнее изменение отменено.', ...this.picture() }
  }

  /** Middle of a spot and how far to stand from it. */
  private middle(s: Spot): { at: Pt; far: number; house?: number } {
    const { engine, scene } = this.host, info = engine.info!
    const house = (id: number) => { const p = info.plots[id]; if (!p || p.gone) throw new Refusal(`Здания ${id} нет.`); return { at: p.centre, far: 34, house: id } }
    if ('at' in s) return { at: s.at, far: 70 }
    if ('building' in s) return house(s.building)
    if ('district' in s) {
      const all = info.plots.filter(p => p.district === s.district).map(p => p.centre)
      if (!all.length) throw new Refusal(`Района ${s.district} нет или в нём нет домов.`)
      const at: Pt = [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length]
      return { at, far: 60 + 1.7 * Math.max(...all.map(p => Math.hypot(p[0] - at[0], p[1] - at[1]))) }
    }
    const id = houseOf(s.place), ring = info.spots.find(o => o.key === s.place)?.ring, first = scene.things.of(s.place)[0]
    if (id !== null) return house(id)
    if (!ring && !first) throw new Refusal(`Места «${s.place}» в 3D нет. ${s.place.includes(':') || !/\d/.test(s.place) ? 'Это ключ плана: возьмите его координаты из look_at_towns и покажите точку at, они у плана и 3D общие.' : `Есть, например: ${info.spots.slice(0, 12).map(o => o.key).join(', ')}.`}`)
    return { at: ring ? centroid(ring) : [first!.x, first!.y], far: 45 }
  }

  private show({ spot, overview, from, distance, height, hour, picture }: Extract<EditorAsk, { do: 'show' }>): EditorAnswer {
    const { scene, engine } = this.host
    if (hour !== undefined) this.host.hour.set(hour)
    let told = 'Вид прежний.'
    if (spot || overview) {
      this.host.free()
      const m = spot && this.middle(spot)
      if (m?.house !== undefined && from === undefined && distance === undefined && height === undefined) { const p = engine.info!.plots[m.house]!; scene.visit(p.door, p.front, false) }
      else if (!m && from === undefined && distance === undefined) scene.overview(false)
      else {
        const { at, far } = m ?? { at: engine.info!.centre, far: engine.info!.radius * 2.2 }, d = distance ?? far, up = height ?? d * 0.55, a = ((from ?? 235) * Math.PI) / 180, eye: Pt = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d]
        // A low eye stands on its own ground, a high one hangs above the spot.
        const foot = scene.ground(...at), z = up < 6 ? scene.ground(...eye) + up : Math.max(foot + up, scene.ground(...eye) + 2)
        scene.lookFrom(new THREE.Vector3(eye[0], z, -eye[1]), new THREE.Vector3(at[0], foot + Math.min(up * 0.8, 4), -at[1]), false)
      }
      told = m?.house !== undefined ? this.house(m.house) : m ? `Место ${round(m.at)}.` : 'Весь город.'
    }
    return { text: `${told} Время ${this.host.hour.get()} ч.`, ...(picture ? this.picture() : {}) }
  }
}
