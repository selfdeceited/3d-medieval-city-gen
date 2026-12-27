import { edited, type DistrictEdit, type Edits, type HouseEdit } from './edits.ts'
import { landHeight, LIMITS, NATURAL, PRESETS, type LandShape, type Paving, type StyleOptions } from './options.ts'
import { cleanEdits, cleanOptions, ENUMS } from './project.ts'
import { flightAt, goneOf, isUsual, leadWay, MOST_WAYS, nearestStreet, noStreets, WAY, WayError, type Terrain } from './relay.ts'
import type { Flight } from './stairs.ts'
import { FREE_PLACE, isPlace, isThing, MOST_THINGS, THING_KINDS, type Thing } from './things.ts'

export interface Look { options: StyleOptions; edits: Edits }
/** A change of the look from outside. Options go by their path, such as `buildings.roofPitch`. Null gives a value back to the level above. */
export interface Restyle {
  preset?: string
  options?: Record<string, unknown>
  districts?: { district: number; set: Record<string, unknown> | null }[]
  houses?: { house: number; set: Record<string, unknown> | null }[]
  things?: ThingChange[]
  streets?: StreetChange[]
}
type Spot = readonly [number, number]
export type StreetChange =
  /** A new street along a line drawn by hand. */
  | { do: 'lay'; line: readonly Spot[]; width?: number }
  /** Takes back a street that was laid so. */
  | { do: 'close'; at: Spot }
  | { do: 'raze'; house: number }
  | { do: 'rebuild'; house: number }
  /** Stairs become a slope, and back. */
  | { do: 'level'; at: Spot }
  | { do: 'steps'; at: Spot }
export type ThingChange =
  | { do: 'add'; kind: string; at: readonly [number, number]; turn?: number; place?: string }
  /** Without a kind everything goes. */
  | { do: 'clear'; place: string; kind?: string }
  /** The things that the settings put there. */
  | { do: 'reset'; place: string }

/** What the open city is made of, so that a change cannot name something that is not there. */
export interface Scope { radius: number; houses: number; districts: number; /** Things that stand at a place now. */ thingsOf: (place: string) => readonly Thing[]; /** Why a thing cannot stand here, or null. */ blocked: (kind: string, at: readonly [number, number]) => string | null; /** Streets, walls and water, to lay a street between them. */ terrain?: () => Terrain; /** Stairs that stand now. */ flights?: () => readonly Flight[] }

export class RestyleError extends Error {}

const leaves = (v: unknown, path = ''): [string, unknown][] => (typeof v === 'object' && v !== null && !Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => leaves(x, path ? `${path}.${k}` : k)) : [[path, v]])
export const readOption = (o: StyleOptions, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o)
export function writeOption(o: StyleOptions, path: string, value: unknown): void {
  const keys = path.split('.'), last = keys.pop()!
  ;(keys.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], o) as Record<string, unknown>)[last] = value
}

/** Sets an option together with what usually comes with it, except for what is chosen in the same go. */
export function chooseOption(o: StyleOptions, path: string, value: unknown, radius: number, own: (path: string) => boolean = () => false): void {
  writeOption(o, path, value)
  const also = (p: string, v: unknown) => { if (!own(p)) writeOption(o, p, v) }
  // A new surface comes in its own colour: brick is red, earth is brown. It can be changed after that.
  if (/^roads\.(main|street|square|country)$/.test(path)) also(`${path}Colour`, NATURAL[value as Paving])
  // Choosing a character while there is no fantasy asks for some.
  if (path === 'fantasy.kind' && !o.fantasy.degree) also('fantasy.degree', 0.5)
  // A mountain and a town hill need different heights.
  if (path === 'land.shape') also('land.height', landHeight(value as LandShape, radius))
}

/** Every option with its value and what it may be, for one who cannot see the panel. */
export function optionTable(o: StyleOptions): { path: string; value: unknown; allowed: string }[] {
  return leaves(o).map(([path, value]) => ({ path, value, allowed: ENUMS[path]?.map(([k]) => k).join('|') ?? (LIMITS[path] ? LIMITS[path].join('..') : typeof value === 'boolean' ? 'true|false' : Array.isArray(value) ? 'список цветов #rrggbb, до 12' : 'цвет #rrggbb') }))
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

/** What a preset decides; the rest belongs to the user. */
export const withPreset = (p: StyleOptions, now: StyleOptions): StyleOptions => structuredClone({ ...p, seed: now.seed, things: now.things, land: now.land, night: now.night, weather: now.weather, water: now.water, fantasy: now.fantasy })

/** Makes the whole change or none of it. Files are read leniently; here a value that does not fit is an error with a reason. */
export function restyle(now: Look, c: Restyle, city: Scope): Look & { said: string[] } {
  const said: string[] = []
  let options = structuredClone(now.options), edits = now.edits
  if (c.preset !== undefined) {
    const p = PRESETS.find(o => o.id === c.preset)
    if (!p) throw new RestyleError(`Стиля «${c.preset}» нет. Есть: ${PRESETS.map(o => o.id).join(', ')}.`)
    options = withPreset(p.options, options)
    said.push(`стиль «${p.title}»`)
  }
  if (c.options) {
    const table = new Map(optionTable(options).map(r => [r.path, r]))
    for (const [path, value] of Object.entries(c.options)) {
      const row = table.get(path)
      if (!row) throw new RestyleError(`Настройки «${path}» нет. Все настройки с пределами даёт editor_state с options: true.`)
      const next = structuredClone(options)
      writeOption(next, path, value)
      const clean = readOption(cleanOptions(next), path)
      if (!same(clean, value)) throw new RestyleError(`Настройка «${path}»: ${show(value)} не подходит. Можно: ${row.allowed}.`)
      chooseOption(options, path, value, city.radius, p => p in c.options!)
      said.push(`${path}: ${show(row.value)} → ${show(value)}`)
    }
  }
  const alter = (what: 'houses' | 'districts', id: number, set: Record<string, unknown> | null) => {
    const name = what === 'houses' ? `Дом ${id}` : `Район ${id}`
    if (!Number.isInteger(id) || id < (what === 'houses' ? 0 : -1) || id >= city[what]) throw new RestyleError(`${name}: такого нет. ${what === 'houses' ? 'Номера даёт find_buildings' : 'Номера даёт editor_state'}.`)
    if (!set) { const all = { ...edits[what] }; delete all[id]; edits = { ...edits, [what]: all }; said.push(`${name}: как в городе`); return }
    for (const [field, raw] of Object.entries(set)) {
      const value = raw ?? undefined, before = (edits[what] as Record<string, Record<string, unknown>>)[id]?.[field]
      if (value !== undefined) {
        const clean = (cleanEdits({ [what]: { [id]: { [field]: value } } })[what][id] as Record<string, unknown> | undefined)?.[field]
        if (!same(clean, value)) throw new RestyleError(`${name}, поле «${field}»: ${show(value)} не подходит${clean === undefined ? '' : `, ближайшее возможное ${show(clean)}`}.`)
      }
      edits = { ...edits, [what]: edited(edits[what] as Record<string, HouseEdit & DistrictEdit>, String(id), field as never, value) }
      said.push(`${name}, ${field}: ${before === undefined ? '' : `${show(before)} → `}${value === undefined ? 'как в городе' : show(value)}`)
    }
  }
  for (const { district, set } of c.districts ?? []) alter('districts', district, set)
  for (const { house, set } of c.houses ?? []) alter('houses', house, set)
  for (const t of c.things ?? []) {
    const place = ('place' in t ? t.place : undefined) ?? FREE_PLACE
    if (!isPlace(place)) throw new RestyleError(`Места предметов «${place}» нет. У дома 12 это h12.`)
    if (t.do !== 'reset' && t.kind !== undefined && !isThing(t.kind)) throw new RestyleError(`Предмета «${t.kind}» нет. Есть: ${THING_KINDS.join(', ')}.`)
    const list = edits.places[place] ?? city.thingsOf(place)
    if (t.do === 'reset') { const all = { ...edits.places }; delete all[place]; edits = { ...edits, places: all }; said.push(`${place}: предметы по настройкам`); continue }
    if (t.do === 'clear') { const left = t.kind ? list.filter(o => o.kind !== t.kind) : []; edits = { ...edits, places: { ...edits.places, [place]: [...left] } }; said.push(`${place}: убрано предметов ${list.length - left.length}`); continue }
    const reason = city.blocked(t.kind, t.at)
    if (reason) throw new RestyleError(`Предмет ${t.kind} в точке ${t.at.join(', ')}: ${reason}`)
    if (list.length >= MOST_THINGS) throw new RestyleError(`${place}: больше ${MOST_THINGS} предметов на одном месте нельзя.`)
    const one = { kind: t.kind, x: t.at[0], y: t.at[1], turn: ((t.turn ?? 0) * Math.PI) / 180, v: Math.abs(Math.round(t.at[0] * 7 + t.at[1] * 13)) % 1000 } as Thing
    edits = { ...edits, places: { ...edits.places, [place]: [...list, one] } }
    said.push(`${place}: добавлен предмет ${t.kind}`)
  }
  for (const s of c.streets ?? []) edits = relay(edits, s, city, said)
  if (!said.length) throw new RestyleError('Не сказано, что менять.')
  return { options, edits, said }
}

const place = (p: Spot) => `[${p.map(Math.round).join(', ')}]`
/** One change of the streets of a finished map. */
function relay(edits: Edits, c: StreetChange, city: Scope, said: string[]): Edits {
  const land = city.terrain?.(), was = edits.streets ?? noStreets()
  if (!land) throw new RestyleError('Улицы этого города менять нельзя.')
  const gone = goneOf(land.houses, was), now: Terrain = { ...land, houses: land.houses.map((h, id) => (gone.has(id) ? { ...h, gone: true } : h)), streets: [...land.streets, ...was.ways.map(w => ({ pts: w.line, width: w.width }))] }
  const next = (s: Partial<typeof was>): Edits => { const streets = { ...was, ...s }, { streets: _, ...rest } = edits; return isUsual(streets) ? rest : { ...rest, streets } }
  const houseOf = (id: number) => { const h = land.houses[id]; if (!h) throw new RestyleError(`Дома ${id} нет. Номера даёт find_buildings.`); return h }
  if (c.do === 'lay') {
    const width = c.width ?? 3
    if (width < WAY[0] || width > WAY[1]) throw new RestyleError(`Ширина улицы: от ${WAY[0]} до ${WAY[1]} м.`)
    if (was.ways.length >= MOST_WAYS) throw new RestyleError(`Больше ${MOST_WAYS} своих улиц в одном городе не бывает.`)
    let w: ReturnType<typeof leadWay>
    try { w = leadWay(now, c.line, width) } catch (e) { throw e instanceof WayError ? new RestyleError(e.message) : e }
    const away = w.loose.map(i => { const p = w.line.at(i ? -1 : 0)!, n = nearestStreet(p, now.streets); return `${i ? 'конец' : 'начало'} ${place(p)} не дошло до улицы${n ? `, до ближайшей ${Math.round(n.away)} м` : ''}` })
    said.push(`новая улица шириной ${width} м, длиной ${Math.round(w.line.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - w.line[i - 1]![0], p[1] - w.line[i - 1]![1]) : 0), 0))} м, от ${place(w.line[0]!)} до ${place(w.line.at(-1)!)}; ${w.razed.length ? `снесены дома ${w.razed.map(id => `#${id}`).join(', ')}` : 'дома не тронуты'}${away.length ? `; ${away.join('; ')}` : '; оба конца выходят на улицы'}`)
    return next({ ways: [...was.ways, { line: w.line, width }] })
  }
  if (c.do === 'close') {
    const n = nearestStreet(c.at, was.ways.map(w => ({ pts: w.line, width: w.width })))
    if (!n || n.away > 12) throw new RestyleError(`Рядом с ${place(c.at)} нет улицы, проложенной вручную. Улицы самого города здесь убрать нельзя, это делается в плане.`)
    said.push(`убрана своя улица у ${place(n.at)}, снесённые под неё дома вернулись`)
    return next({ ways: was.ways.filter(w => w.line !== n.street.pts) })
  }
  if (c.do === 'raze') {
    if (houseOf(c.house).role !== 'house') throw new RestyleError(`Здание ${c.house}: замок и церкви снести нельзя.`)
    if (gone.has(c.house)) throw new RestyleError(`Дом ${c.house} уже снесён.`)
    said.push(`снесён дом #${c.house}`)
    return next({ razed: [...was.razed, c.house] })
  }
  if (c.do === 'rebuild') {
    houseOf(c.house)
    if (!was.razed.includes(c.house)) throw new RestyleError(gone.has(c.house) ? `На месте дома ${c.house} идёт своя улица. Сначала уберите её: close.` : `Дом ${c.house} стоит на месте.`)
    said.push(`дом #${c.house} вернулся`)
    return next({ razed: was.razed.filter(id => id !== c.house) })
  }
  if (c.do === 'level') {
    const all = city.flights?.() ?? [], i = flightAt(c.at, all)
    if (i === null) throw new RestyleError(`Рядом с ${place(c.at)} нет уличной лестницы. Ступени у двери дома убираются вместе с домом. Где лестницы, говорит look_at_screen.`)
    const pts = all[i]!.pts
    said.push(`лестница у ${place(pts[pts.length >> 1]!)} стала ровным подъёмом`)
    return next({ plain: [...was.plain, pts[pts.length >> 1]!.map(v => Math.round(v * 100) / 100) as unknown as readonly [number, number]] })
  }
  const back = was.plain.map(p => ({ p, d: Math.hypot(p[0] - c.at[0], p[1] - c.at[1]) })).sort((a, b) => a.d - b.d)[0]
  if (!back || back.d > 20) throw new RestyleError(`Рядом с ${place(c.at)} нет убранной лестницы.`)
  said.push(`лестница у ${place(back.p)} вернулась`)
  return next({ plain: was.plain.filter(p => p !== back.p) })
}
