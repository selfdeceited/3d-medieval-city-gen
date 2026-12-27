import { PRESETS } from '../core/options.ts'
import { KINDS } from '../core/trades.ts'
import { NUCLEI } from '../plan/brief.ts'

/** What each command is for, in the words of the user. */
const TITLES: Record<string, string> = {
  make_towns: 'Строю варианты', look_at_towns: 'Смотрю план', change_town: 'Меняю план', undo_town: 'Отменяю правку плана', list_towns: 'Смотрю список городов', open_in_editor: 'Открываю город в 3D',
  look_at_screen: 'Смотрю на экран и пометки', editor_state: 'Смотрю, что открыто', find_buildings: 'Ищу здания', change_editor: 'Меняю вид города', show_in_editor: 'Навожу камеру', undo_in_editor: 'Отменяю изменение вида',
  make_model: 'Делаю модель', change_model: 'Поправляю модель', look_at_models: 'Смотрю модели', list_models: 'Смотрю список моделей', remove_model: 'Удаляю модель',
  add_sources: 'Добавляю источники', look_at_sources: 'Изучаю источники', note_findings: 'Записываю выводы', fit_map: 'Привязываю карту к масштабу', compare_with_map: 'Сравниваю план с картой', dress_town: 'Задаю вид города',
}
export const titleOf = (name: string): string => TITLES[name] ?? name

type Json = Record<string, unknown>
const PLACES: Record<string, string> = { ...Object.fromEntries(NUCLEI), quay: 'гавань', keep: 'замок', entry: 'въезд', hill: 'холм', river: 'река', canal: 'канал', isle: 'остров', bridge: 'мост', street: 'улица', avenue: 'главная улица', outline: 'граница', square: 'площадь', hall: 'здание', green: 'зелень', pond: 'пруд', marsh: 'болото', wharf: 'причалы', mole: 'волнолом', ferry: 'паром', embankment: 'набережная', dock: 'верфь', mill: 'мельница', quarry: 'каменоломня', fort: 'форт', chain: 'цепь' }
const STREETS: Record<string, string> = { lay: 'новая улица', close: 'убрать свою улицу', level: 'убрать лестницу', steps: 'вернуть лестницу' }
const LANDS: Record<string, string> = { smooth: 'разгладить', level: 'выровнять', raise: 'поднять', lower: 'опустить' }
// The input comes from the model and may be anything until the command has checked it.
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : [])
const word = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const pairs = (v: unknown): string => (isObject(v) ? Object.entries(v).map(([k, x]) => `${k} = ${x === null ? 'обычное' : word(x)}`).join(', ') : 'как было')
const kind = (v: unknown): string => (KINDS as Record<string, { title: string }>)[word(v)]?.title.toLowerCase() ?? word(v)
const spot = (v: unknown): string => (!isObject(v) ? '' : 'building' in v ? `дом #${word(v.building)}` : 'district' in v ? `район ${word(v.district)}` : 'place' in v ? word(v.place) : 'at' in v ? word(v.at) : '')
const some = (all: readonly string[]): string => { const l = all.filter(Boolean); return l.length > 4 ? `${l.slice(0, 3).join('; ')} и ещё ${l.length - 3}` : l.join('; ') }

/** What exactly a command was asked for, in one line. */
export function briefOf(name: string, input: unknown): string {
  const a = isObject(input) ? input : {}
  const said = ((): string => {
    switch (name) {
      case 'make_towns': return some([word(a.name) && `«${word(a.name)}»`, word(a.variants) && `вариантов: ${word(a.variants)}`])
      case 'look_at_towns': return Array.isArray(a.towns) ? a.towns.map(word).join(', ') : ''
      case 'change_town': return some(list(a.edits).map(e => (e.do === 'add' ? `добавить: ${PLACES[word(e.kind)]?.toLowerCase() ?? word(e.kind)}` : e.do === 'move' ? `передвинуть: ${word(e.key)}` : e.do === 'remove' ? `убрать: ${word(e.key)}` : `${e.do === 'set' ? word(e.key) : 'город'}: ${pairs(e.to)}`)))
      case 'make_model': return some([`«${word(a.title)}»`, Array.isArray(a.parts) ? `деталей: ${a.parts.length}` : ''])
      case 'change_model': return some([word(a.model), a.back === true ? 'прошлая версия' : '', word(a.title) && `«${word(a.title)}»`, ...list(a.parts).map(p => { const what = isObject(p.part) ? word(p.part.name ?? p.part.shape) : `деталь ${word(p.number)}`; return `${{ add: 'добавить', set: 'изменить', replace: 'заменить', remove: 'убрать' }[word(p.do)] ?? ''} ${what}` })])
      case 'look_at_sources': return some([word(a.collection), Array.isArray(a.items) ? `источники ${a.items.map(word).join(', ')}` : ''])
      case 'note_findings': return some([`выводов: ${list(a.findings).length}`, ((k: number) => (k ? `источники спорят: ${k}` : ''))(list(a.findings).filter(f => f.sure === 'conflict').length)])
      case 'fit_map': return some([`источник ${word(a.item)}`, isObject(a.fit) ? `${word(a.fit.across)} м в ширину` : ''])
      case 'compare_with_map': return some([word(a.town), `источник ${word(a.item)}`])
      case 'dress_town': return some([word(a.town), isObject(a.look) && a.look.preset ? `стиль: ${PRESETS.find(p => p.id === (a.look as Json).preset)?.title ?? word(a.look.preset)}` : ''])
      case 'look_at_models': return Array.isArray(a.models) ? a.models.map(word).join(', ') : ''
      case 'remove_model': return word(a.model)
      case 'undo_town': case 'open_in_editor': return word(a.town)
      case 'find_buildings': return some([kind(a.kind ?? a.group), a.district === undefined ? '' : `район ${word(a.district)}`])
      case 'show_in_editor': return some([a.overview === true ? 'весь город' : spot(a.spot), a.hour === undefined ? '' : `${word(a.hour)} ч`])
      case 'change_editor': return some([
        word(a.preset) && `стиль: ${PRESETS.find(p => p.id === a.preset)?.title ?? word(a.preset)}`, ...(isObject(a.options) ? [pairs(a.options)] : []),
        ...list(a.streets).map(s => (s.do === 'raze' ? `снести дом #${word(s.house)}` : s.do === 'rebuild' ? `вернуть дом #${word(s.house)}` : STREETS[word(s.do)] ?? '')),
        ...list(a.site).map(s => (s.do === 'move' ? `${s.to || s.by ? 'передвинуть' : 'повернуть'} дом #${word(s.house)}` : s.do === 'unmove' ? `вернуть дом #${word(s.house)} на место` : s.do === 'land' ? `${LANDS[word(s.how)] ?? word(s.how)} землю${s.by === undefined ? '' : ` на ${word(s.by)} м`}` : s.do === 'unland' ? 'вернуть землю' : s.do === 'raze_tower' ? 'убрать башню' : s.do === 'rebuild_tower' ? 'вернуть башню' : '')),
        ...list(a.districts).map(d => `район ${word(d.district)}: ${pairs(d.set)}`), ...list(a.houses).map(h => `дом #${word(h.house)}: ${pairs(h.set)}`), ...list(a.halls).map(h => `большое здание ${word(h.hall)}: ${word(h.form) || 'как на плане'}`),
        ...list(a.swaps).map(s => (s.model ? `${word(s.kind)} → ${word(s.model)}` : `обычный предмет: ${word(s.kind)}`)), ...(Array.isArray(a.drop) ? a.drop.map(id => `убрать модель ${word(id)}`) : []),
        ...list(a.things).map(t => (t.do === 'add' ? `поставить: ${word(t.kind).replace(/^own:/, '')}` : `предметы в ${word(t.place)}`)), a.hour === undefined ? '' : `${word(a.hour)} ч`,
      ])
      default: return ''
    }
  })()
  return said.length > 160 ? `${said.slice(0, 159)}…` : said
}
