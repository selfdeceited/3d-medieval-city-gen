import { edited, modelUses, type DistrictEdit, type Edits, type HouseEdit } from './edits.ts'
import { formsFor, titleOf, type HallShape } from './halls.ts'
import { landHeight, LIMITS, NATURAL, PRESETS, type LandShape, type Paving, type StyleOptions } from './options.ts'
import { cleanEdits, cleanOptions, ENUMS } from './project.ts'
import { MOST_MODELS, type Model } from './models.ts'
import { bounds, centroid, dist, lineDistance, pointInRing, signedArea, type Pt } from './geom.ts'
import { flightAt, isUsual, leadWay, MOST_WAYS, nearestStreet, noStreets, standing, WAY, WayError, type Terrain } from './relay.ts'
import { LIFT, MOST_PATCHES, nearestTower, noSite, overlap, PATCH, settle, settleNew, siteCount, towerName, type LandHow, type LandPatch, type Moved } from './site.ts'
import type { Flight } from './stairs.ts'
import { FREE_PLACE, isPlace, isUsualThing, learnModels, modelOf, MOST_THINGS, outlineOf, ownKind, thing, THING_KINDS, type Thing, type ThingKind, type UsualKind } from './things.ts'

export interface Look { options: StyleOptions; edits: Edits }
/** A change of the look from outside. Options go by their path, such as `buildings.roofPitch`. Null gives a value back to the level above. */
export interface Restyle {
  preset?: string
  options?: Record<string, unknown>
  districts?: { district: number; set: Record<string, unknown> | null }[]
  houses?: { house: number; set: Record<string, unknown> | null }[]
  /** Ready looks of the big buildings of the plan; null gives back the one that the plan chose. */
  halls?: { hall: number; form: string | null }[]
  things?: ThingChange[]
  /** An own model instead of an ordinary thing everywhere; null gives the ordinary one back. */
  swaps?: { kind: string; model: string | null }[]
  /** Own models that this change may use. Those of the city are renewed by them; the rest is kept only when used. */
  models?: Record<string, Model>
  /** Own models to take out of the city with everything made of them. */
  drop?: string[]
  streets?: StreetChange[]
  site?: SiteChange[]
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
export type SiteChange =
  /** To a point, or by metres east and north. `turn` is counterclockwise; without it the house faces its street as before. */
  | { do: 'move'; house: number; to?: Spot; by?: Spot; turn?: number }
  | { do: 'unmove'; house: number }
  /** Land inside an outline, or around a point. */
  | { do: 'land'; how: LandHow; ring?: readonly Spot[]; at?: Spot; radius?: number; by?: number; to?: number }
  | { do: 'unland'; at: Spot }
  | { do: 'raze_tower'; at: Spot }
  | { do: 'rebuild_tower'; at: Spot }
export type ThingChange =
  | { do: 'add'; kind: string; at: readonly [number, number]; turn?: number; place?: string }
  /** Without a kind everything goes. */
  | { do: 'clear'; place: string; kind?: string }
  /** The things that the settings put there. */
  | { do: 'reset'; place: string }

/** What the open city is made of, so that a change cannot name something that is not there. */
export interface Scope { radius: number; houses: number; districts: number; /** Things that stand at a place now. */ thingsOf: (place: string) => readonly Thing[]; halls?: readonly HallShapeOf[]; /** Why a thing cannot stand here, or null. */ blocked: (kind: string, at: readonly [number, number]) => string | null; /** The map as it was opened, with its streets, walls and water. */ terrain?: () => Terrain; /** Height of the land now. */ height?: (x: number, y: number) => number; /** Stairs that stand now. */ flights?: () => readonly Flight[] }

type HallShapeOf = Omit<HallShape, 'seed'>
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
export const withPreset = (p: StyleOptions, now: StyleOptions): StyleOptions => structuredClone({ ...p, seed: now.seed, things: now.things, land: now.land, night: now.night, watch: now.watch, weather: now.weather, water: now.water, fantasy: now.fantasy })

/** Makes the whole change or none of it. Files are read leniently; here a value that does not fit is an error with a reason. */
export function restyle(now: Look, c: Restyle, city: Scope): Look & { said: string[] } {
  try { return change(now, c, city) } catch (e) { learnModels(now.edits.models); throw e }
}
function change(now: Look, c: Restyle, city: Scope): Look & { said: string[] } {
  const said: string[] = []
  let options = structuredClone(now.options), edits = now.edits
  const offered: Record<string, Model> = { ...edits.models, ...c.models }
  learnModels(c.models)
  const known = (id: string): Model => { const m = Object.hasOwn(offered, id) ? offered[id] : undefined; if (!m) throw new RestyleError(`Своей модели «${id}» нет. Список даёт list_models.`); return m }
  for (const id of c.drop ?? []) {
    const m = known(id), kept = <T>(all: Record<string, T>, stays: (v: T) => boolean) => Object.fromEntries(Object.entries(all).filter(([, v]) => stays(v)))
    edits = { ...edits, places: Object.fromEntries(Object.entries(edits.places).map(([k, l]) => [k, l.filter(t => modelOf(t.kind) !== id)])), swaps: kept(edits.swaps ?? {}, v => v !== id) }
    for (const [house, e] of Object.entries(edits.houses)) if (e.model === id) edits = { ...edits, houses: edited(edits.houses, house, 'model', undefined) }
    delete offered[id]
    said.push(`своя модель «${m.title}» убрана из города`)
  }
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
      if (what === 'houses' && field === 'model' && typeof value === 'string') { const m = known(value); if (m.floats) throw new RestyleError(`Модель «${m.title}» стоит на воде, вместо дома её не поставить.`) } else if (value !== undefined) {
        const clean = (cleanEdits({ [what]: { [id]: { [field]: value } } })[what][id] as Record<string, unknown> | undefined)?.[field]
        if (!same(clean, value)) throw new RestyleError(`${name}, поле «${field}»: ${show(value)} не подходит${clean === undefined ? '' : `, ближайшее возможное ${show(clean)}`}.`)
      }
      edits = { ...edits, [what]: edited(edits[what] as Record<string, HouseEdit & DistrictEdit>, String(id), field as never, value) }
      if (what === 'houses' && field === 'model') { said.push(value === undefined ? `${name}: снова обычный дом` : `${name}: вместо него своя модель «${known(value as string).title}»`); continue }
      said.push(`${name}, ${field}: ${before === undefined ? '' : `${show(before)} → `}${value === undefined ? 'как в городе' : show(value)}`)
    }
  }
  for (const { district, set } of c.districts ?? []) alter('districts', district, set)
  for (const { house, set } of c.houses ?? []) alter('houses', house, set)
  for (const { hall, form } of c.halls ?? []) {
    const h = city.halls?.[hall], all = { ...edits.halls }
    if (!h) throw new RestyleError(`Большого здания ${hall} нет. ${city.halls?.length ? `Номера от 0 до ${city.halls.length - 1} даёт editor_state.` : 'В этом городе их нет вовсе.'}`)
    const fits = formsFor(h.ring), one = fits.find(([k]) => k === form), name = h.name ?? titleOf(h.form)
    if (form !== null && !one) throw new RestyleError(`«${name}»: вид «${form}» не подходит. На этом участке можно: ${fits.map(([k]) => k).join(', ')}.`)
    if (one && one[0] !== h.form) all[hall] = one[0]; else delete all[hall]
    edits = { ...edits, halls: all }
    said.push(`«${name}»: ${one ? one[1].toLowerCase() : `снова ${titleOf(h.form).toLowerCase()}`}`)
  }
  for (const t of c.things ?? []) {
    const place = ('place' in t ? t.place : undefined) ?? FREE_PLACE
    if (!isPlace(place)) throw new RestyleError(`Места предметов «${place}» нет. У дома 12 это h12.`)
    if (t.do !== 'reset' && t.kind !== undefined && modelOf(t.kind) !== null) known(modelOf(t.kind)!); else if (t.do !== 'reset' && t.kind !== undefined && !isUsualThing(t.kind)) throw new RestyleError(`Предмета «${t.kind}» нет. Есть: ${THING_KINDS.join(', ')}.`)
    const list = edits.places[place] ?? city.thingsOf(place)
    if (t.do === 'reset') { const all = { ...edits.places }; delete all[place]; edits = { ...edits, places: all }; said.push(`${place}: предметы по настройкам`); continue }
    if (t.do === 'clear') { const left = t.kind ? list.filter(o => o.kind !== t.kind) : []; edits = { ...edits, places: { ...edits.places, [place]: [...left] } }; said.push(`${place}: убрано предметов ${list.length - left.length}`); continue }
    let at = t.at, turn = t.turn ?? 0, note = ''
    const { model, half, title } = thing(t.kind as ThingKind), name = model ? `${title} (${t.kind})` : t.kind
    if (model?.sort === 'building' && !model.floats && city.terrain) {
      const put = settleNew(standing(city.terrain(), edits.streets, edits.site), half, [at[0], at[1]], t.turn, builtIn(edits))
      if ('why' in put) throw new RestyleError(`Здание ${name} в точку ${at.join(', ')} не встаёт: ${put.why}, и рядом нет свободного места. Можно назвать другую точку, снести дом (streets raze) или поставить его на участок дома (houses, поле model).`)
      ;({ at, turn } = put)
      note = `${put.off > 0.5 ? `, на ${put.off.toFixed(1)} м в стороне от названной точки` : ''}, у ${at.map(v => Math.round(v)).join(', ')}, лицом на ${Math.round((turn + 360) % 360)}°`
    } else { const reason = city.blocked(t.kind, at); if (reason) throw new RestyleError(`Предмет ${name} в точке ${at.join(', ')}: ${reason}`) }
    if (list.length >= MOST_THINGS) throw new RestyleError(`${place}: больше ${MOST_THINGS} предметов на одном месте нельзя.`)
    const one = { kind: t.kind, x: at[0], y: at[1], turn: (turn * Math.PI) / 180, v: Math.abs(Math.round(at[0] * 7 + at[1] * 13)) % 1000 } as Thing
    edits = { ...edits, places: { ...edits.places, [place]: [...list, one] } }
    said.push(`${place}: ${model?.sort === 'building' ? 'построено здание' : 'добавлен предмет'} ${name}${note}`)
  }
  for (const { kind, model } of c.swaps ?? []) {
    if (!isUsualThing(kind)) throw new RestyleError(`Предмета «${kind}» нет. Есть: ${THING_KINDS.join(', ')}.`)
    const swaps = { ...edits.swaps }
    if (model === null) delete swaps[kind]; else {
      const m = known(model), [deep, long] = thing(ownKind(model)).half
      if (m.sort === 'building' || Math.max(deep, long) > 4) throw new RestyleError(`Модель «${m.title}» слишком велика, чтобы стоять везде вместо предмета.`)
      if (!thing(kind).water !== !m.floats) throw new RestyleError(`${thing(kind).title} и «${m.title}»: одно стоит на воде, другое на земле.`)
      swaps[kind as UsualKind] = model
    }
    edits = { ...edits, swaps }
    said.push(model === null ? `${thing(kind).title}: снова обычный предмет` : `${thing(kind).title}: везде своя модель «${offered[model]!.title}»`)
  }
  for (const s of c.streets ?? []) edits = relay(edits, s, city, said)
  for (const s of c.site ?? []) edits = resite(edits, s, city, said)
  // The city keeps what it uses and what it had.
  const uses = modelUses(edits), models = Object.fromEntries(Object.entries(offered).filter(([id]) => uses.has(id) || (now.edits.models && Object.hasOwn(now.edits.models, id))))
  for (const [id, m] of Object.entries(c.models ?? {})) { const was = now.edits.models?.[id]; if (was && JSON.stringify(was) !== JSON.stringify(m)) said.push(`своя модель «${m.title}» обновлена везде, где стоит`) }
  if (Object.keys(models).length > MOST_MODELS) throw new RestyleError(`Больше ${MOST_MODELS} своих моделей в одном городе не бывает.`)
  const { models: _m, swaps: _s, halls: _h, ...rest } = edits
  edits = { ...rest, ...(Object.keys(models).length ? { models } : {}), ...(Object.keys(edits.swaps ?? {}).length ? { swaps: edits.swaps! } : {}), ...(Object.keys(edits.halls ?? {}).length ? { halls: edits.halls! } : {}) }
  if (!said.length) throw new RestyleError('Не сказано, что менять.')
  return { options, edits, said }
}

/** Outlines of the buildings that the user put on free land. */
export const builtIn = (e: Edits, except?: Thing): Pt[][] => Object.values(e.places).flat().filter(t => t !== except && thing(t.kind).model?.sort === 'building').map(outlineOf)

/** Houses come back only where no other house was moved to meanwhile. */
function vacant(land: Terrain, now: Terrain, next: Edits): void {
  const then = standing(land, next.streets, next.site).houses, moved = Object.keys(next.site?.moved ?? {}).map(Number).filter(id => then[id] && !then[id].gone)
  then.forEach((h, id) => {
    if (h.gone || (!now.houses[id]!.gone && now.houses[id]!.ring === h.ring)) return
    const other = moved.find(k => k !== id && overlap(then[k]!.ring, h.ring) && !overlap(land.houses[k]!.ring, land.houses[id]!.ring))
    if (other !== undefined) throw new RestyleError(`Место дома #${id} занял передвинутый дом #${other}. Сначала передвиньте его.`)
  })
}

const HOW: Record<LandHow, string> = { smooth: 'разглажен', level: 'выровнен', raise: 'поднят', lower: 'опущен' }
/** One change of the place itself: a house, a tower or the land. */
function resite(edits: Edits, c: SiteChange, city: Scope, said: string[]): Edits {
  const map = city.terrain?.(), was = edits.site ?? noSite()
  if (!map) throw new RestyleError('Место этого города менять нельзя.')
  const next = (s: Partial<typeof was>, more: Partial<Edits> = {}): Edits => { const site = { ...was, ...s }, { site: _, ...rest } = { ...edits, ...more }; return siteCount(site) ? { ...rest, site } : rest }
  const now = standing(map, edits.streets, was)
  /** What the user put at the house goes with it. */
  const carry = (id: number, a: { at: Pt; turn: number }, b: { at: Pt; turn: number }): Partial<Edits> => {
    const list = edits.places[`h${id}`], t = ((b.turn - a.turn) * Math.PI) / 180, k = Math.cos(t), s = Math.sin(t), r = (v: number) => Math.round(v * 1000) / 1000
    return list ? { places: { ...edits.places, [`h${id}`]: list.map(o => ({ ...o, x: r(b.at[0] + (o.x - a.at[0]) * k - (o.y - a.at[1]) * s), y: r(b.at[1] + (o.x - a.at[0]) * s + (o.y - a.at[1]) * k), turn: r(o.turn + t) })) } } : {}
  }
  if (c.do === 'move' || c.do === 'unmove') {
    const id = c.house, h = now.houses[id], own = map.houses[id]
    if (!h || !own) throw new RestyleError(`Дома ${id} нет. Номера даёт find_buildings.`)
    const old: Moved = was.moved[id] ?? { at: centroid(own.ring), turn: 0 }
    if (c.do === 'unmove') {
      if (!was.moved[id]) throw new RestyleError(`Дом ${id} и так стоит на своём месте.`)
      const { [id]: _, ...moved } = was.moved, out = next({ moved }, carry(id, old, { at: centroid(own.ring), turn: 0 }))
      vacant(map, now, out)
      said.push(`дом #${id} вернулся на своё место`)
      return out
    }
    if (h.role === 'castle') throw new RestyleError(`Здание ${id}: замок передвинуть нельзя.`)
    if (edits.streets?.razed.includes(id)) throw new RestyleError(`Дом ${id} снесён. Сначала верните его: streets rebuild.`)
    if (!c.to && !c.by && !c.turn) throw new RestyleError(`Дом ${id}: не сказано, куда. Нужны to, by или turn.`)
    const from = centroid(h.ring), to: Pt = c.to ? [c.to[0], c.to[1]] : c.by ? [from[0] + c.by[0], from[1] + c.by[1]] : from
    // A turn alone keeps the place, and a place alone finds the turn.
    const put = settle(now, id, old, to, c.turn ?? (c.to || c.by ? undefined : 0), builtIn(edits))
    if ('why' in put) throw new RestyleError(`Дом ${id} в точку ${place(to)} не встаёт: ${put.why}, и рядом нет свободного места.`)
    const far = dist(from, put.move.at), turn = Math.round((((put.move.turn - old.turn) % 360) + 540) % 360 - 180)
    said.push(`дом #${id} ${far < 0.05 ? 'остался на месте' : `передвинут на ${far.toFixed(1)} м, теперь ${place(put.move.at)}`}${turn ? `, повёрнут на ${Math.abs(turn)}° ${turn > 0 ? 'против часовой' : 'по часовой'}` : ''}${put.off > 0.5 ? `; точно в ${place(to)} не встал, это на ${put.off.toFixed(1)} м в стороне` : ''}`)
    return next({ moved: { ...was.moved, [id]: put.move } }, carry(id, old, put.move))
  }
  if (c.do === 'raze_tower') {
    const n = nearestTower(c.at, now.towers ?? [])
    if (!n) throw new RestyleError('В этом городе нет отдельных башен: ни стен, ни ворот.')
    if (n.away > 5) throw new RestyleError(`Рядом с ${place(c.at)} нет башни. Ближайшая: ${towerName(n.tower)} ${place(n.tower.at)}, до неё ${Math.round(n.away)} м. Башня самого замка или церкви это часть здания.`)
    said.push(`убрана ${towerName(n.tower)} ${place(n.tower.at)}, стена осталась целой`)
    return next({ towers: [...was.towers, [...n.tower.at]] })
  }
  if (c.do === 'rebuild_tower') {
    const n = nearestTower(c.at, (map.towers ?? []).filter(t => was.towers.some(p => dist(p, t.at) < 0.6)))
    if (!n || n.away > 12) throw new RestyleError(`Рядом с ${place(c.at)} нет убранной башни.${n ? ` Ближайшая: ${place(n.tower.at)}.` : ''}`)
    const there = now.houses.findIndex(h => !h.gone && (pointInRing(n.tower.at, h.ring) || lineDistance(n.tower.at, h.ring, true) < n.tower.r))
    if (there >= 0 && was.moved[there]) throw new RestyleError(`Место башни занял передвинутый дом #${there}. Сначала передвиньте его.`)
    said.push(`${towerName(n.tower)} ${place(n.tower.at)} вернулась`)
    return next({ towers: was.towers.filter(p => dist(p, n.tower.at) >= 0.6) })
  }
  if (c.do === 'unland') {
    const i = was.land.findLastIndex(p => pointInRing(c.at, p.ring))
    if (i < 0) throw new RestyleError(`В ${place(c.at)} земля как в городе.`)
    said.push(`участок земли у ${place(centroid(was.land[i]!.ring))} как был`)
    return next({ land: was.land.filter((_, k) => k !== i) })
  }
  if (was.land.length >= MOST_PATCHES) throw new RestyleError(`Больше ${MOST_PATCHES} правок земли в одном городе не бывает.`)
  const lift = c.how === 'raise' || c.how === 'lower', by = c.by ?? 3
  if (lift && (by < LIFT[0] || by > LIFT[1])) throw new RestyleError(`Поднять или опустить можно на ${LIFT[0]}–${LIFT[1]} м.`)
  if (!c.ring && !c.at) throw new RestyleError('Не сказано, где земля: нужны ring или at с radius.')
  const radius = c.radius ?? 12, two = (v: number) => Math.round(v * 100) / 100 + 0
  if (!c.ring && (radius < PATCH[0] || radius > PATCH[1])) throw new RestyleError(`Радиус участка: от ${PATCH[0]} до ${PATCH[1]} м.`)
  let ring: Pt[] = c.ring ? c.ring.map((p): Pt => [two(p[0]), two(p[1])]) : Array.from({ length: 20 }, (_, i): Pt => [two(c.at![0] + Math.cos((i * Math.PI) / 10) * radius), two(c.at![1] + Math.sin((i * Math.PI) / 10) * radius)])
  if (signedArea(ring) < 0) ring = ring.reverse()
  const b = bounds([ring]), wide = b.maxX - b.minX, deep = b.maxY - b.minY
  if (ring.length < 3 || signedArea(ring) < 20 || Math.max(wide, deep) > PATCH[1] * 2) throw new RestyleError(`Участок земли: от 20 м² до ${PATCH[1] * 2} м в поперечнике.`)
  const patch: LandPatch = { ring, how: c.how, ...(lift ? { by } : {}), ...(c.how === 'level' && c.to !== undefined ? { to: c.to } : {}) }, high = city.height ? [centroid(ring), ...ring].map(p => city.height!(...p)) : []
  said.push(`участок земли ${Math.round(wide)} × ${Math.round(deep)} м у ${place(centroid(ring))} ${HOW[c.how]}${lift ? ` на ${by} м` : patch.to !== undefined ? ` до ${patch.to} м` : ''}${high.length ? `; высота была ${Math.min(...high).toFixed(1)}–${Math.max(...high).toFixed(1)} м над водой` : ''}`)
  return next({ land: [...was.land, patch] })
}

const place = (p: Spot) => `[${p.map(Math.round).join(', ')}]`
/** One change of the streets of a finished map. */
function relay(edits: Edits, c: StreetChange, city: Scope, said: string[]): Edits {
  const land = city.terrain?.(), was = edits.streets ?? noStreets()
  if (!land) throw new RestyleError('Улицы этого города менять нельзя.')
  const now = standing(land, was, edits.site), gone = new Set(now.houses.flatMap((h, id) => (h.gone ? [id] : [])))
  const next = (s: Partial<typeof was>): Edits => { const streets = { ...was, ...s }, { streets: _, ...rest } = edits, out = isUsual(streets) ? rest : { ...rest, streets }; vacant(land, now, out); return out }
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
