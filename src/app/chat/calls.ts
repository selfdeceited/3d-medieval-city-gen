import { low, tr } from '../../core/lang.ts'
import { CHOICES, PRESETS } from '../../core/options.ts'
import { KINDS } from '../../core/trades.ts'
import { NUCLEI } from '../../plan/brief.ts'

/** What each command is for, in the words of the user. */
const TITLES: Record<string, string> = {
  make_towns: tr('Building variants'), look_at_towns: tr('Looking at the plan'), change_town: tr('Changing the plan'), undo_town: tr('Undoing a plan edit'), list_towns: tr('Looking at the list of cities'), open_in_editor: tr('Opening the city in 3D'),
  look_at_screen: tr('Looking at the screen and marks'), editor_state: tr('Checking what is open'), find_buildings: tr('Searching for buildings'), change_editor: tr('Changing the look of the city'), show_in_editor: tr('Pointing the camera'), undo_in_editor: tr('Undoing a change of the look'),
  make_model: tr('Making a model'), change_model: tr('Improving the model'), look_at_models: tr('Looking at models'), list_models: tr('Looking at the list of models'), remove_model: tr('Deleting a model'),
  add_sources: tr('Adding sources'), look_at_sources: tr('Studying the sources'), note_findings: tr('Writing down findings'), fit_map: tr('Fitting the map to scale'), compare_with_map: tr('Comparing the plan with the map'), dress_town: tr('Setting the look of the city'),
}
export const titleOf = (name: string): string => TITLES[name] ?? name

type Json = Record<string, unknown>
const PLACES: Record<string, string> = { ...Object.fromEntries(NUCLEI.map(([k, t]) => [k, low(t)])), quay: tr('harbour'), keep: tr('castle'), entry: tr('road in'), hill: tr('hill'), ridge: tr('ridge'), ravine: tr('ravine'), oxbow: tr('oxbow lake'), backwater: tr('backwater'), river: tr('river'), canal: tr('canal'), isle: tr('island'), bridge: tr('bridge'), street: tr('street'), avenue: tr('main street'), outline: tr('border'), square: tr('square'), hall: tr('building'), green: tr('greenery'), pond: tr('pond'), marsh: tr('marsh'), wharf: tr('jetties'), mole: tr('breakwater'), ferry: tr('ferry'), embankment: tr('quay'), dock: tr('shipyard'), mill: tr('mill'), quarry: tr('quarry'), fort: tr('fort'), chain: tr('chain'), citadel: tr('castle'), bailey: tr('castle wall'), suburb: tr('suburb'), village: tr('village'), label: tr('name on the map') }
const STREETS: Record<string, string> = { lay: tr('new street'), close: tr('remove own street'), level: tr('remove stairs'), steps: tr('bring stairs back') }
const LANDS: Record<string, string> = { smooth: tr('smooth'), level: tr('level'), raise: tr('raise'), lower: tr('lower') }
// The input comes from the model and may be anything until the command has checked it.
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : [])
const word = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const pairs = (v: unknown): string => (isObject(v) ? Object.entries(v).map(([k, x]) => `${k} = ${x === null ? tr('usual##value') : word(x)}`).join(', ') : tr('as it was'))
const kind = (v: unknown): string => low((KINDS as Record<string, { title: string }>)[word(v)]?.title ?? word(v))
const spot = (v: unknown): string => (!isObject(v) ? '' : 'building' in v ? tr('house #{0}', word(v.building)) : 'district' in v ? tr('district {0}', word(v.district)) : 'place' in v ? word(v.place) : 'at' in v ? word(v.at) : '')
const some = (all: readonly string[]): string => { const l = all.filter(Boolean); return l.length > 4 ? tr('{0} and {1} more', l.slice(0, 3).join('; '), l.length - 3) : l.join('; ') }

/** What exactly a command was asked for, in one line. */
export function briefOf(name: string, input: unknown): string {
  const a = isObject(input) ? input : {}
  const said = ((): string => {
    switch (name) {
      case 'make_towns': return some([word(a.name) && tr('“{0}”', word(a.name)), word(a.variants) && tr('variants: {0}', word(a.variants))])
      case 'look_at_towns': return Array.isArray(a.towns) ? a.towns.map(word).join(', ') : ''
      case 'change_town': return some(list(a.edits).map(e => (e.do === 'add' ? tr('add: {0}', PLACES[word(e.kind)] ?? word(e.kind)) : e.do === 'move' ? tr('move: {0}', word(e.key)) : e.do === 'remove' ? tr('remove: {0}', word(e.key)) : `${e.do === 'set' ? word(e.key) : tr('city')}: ${pairs(e.to)}`)))
      case 'make_model': return some([tr('“{0}”', word(a.title)), Array.isArray(a.parts) ? tr('parts: {0}', a.parts.length) : ''])
      case 'change_model': return some([word(a.model), a.back === true ? tr('previous version') : '', word(a.title) && tr('“{0}”', word(a.title)), ...list(a.parts).map(p => { const what = isObject(p.part) ? word(p.part.name ?? p.part.shape) : tr('part {0}', word(p.number)); return `${{ add: tr('add'), set: tr('change'), replace: tr('replace'), remove: tr('remove') }[word(p.do)] ?? ''} ${what}` })])
      case 'look_at_sources': return some([word(a.collection), Array.isArray(a.items) ? tr('sources {0}', a.items.map(word).join(', ')) : ''])
      case 'note_findings': return some([tr('findings: {0}', list(a.findings).length), ((k: number) => (k ? tr('sources disagree: {0}', k) : ''))(list(a.findings).filter(f => f.sure === 'conflict').length)])
      case 'fit_map': return some([tr('source {0}', word(a.item)), isObject(a.fit) ? tr('{0} m across', word(a.fit.across)) : ''])
      case 'compare_with_map': return some([word(a.town), tr('source {0}', word(a.item))])
      case 'dress_town': return some([word(a.town), isObject(a.look) && a.look.preset ? tr('style: {0}', PRESETS.find(p => p.id === (a.look as Json).preset)?.title ?? word(a.look.preset)) : ''])
      case 'look_at_models': return Array.isArray(a.models) ? a.models.map(word).join(', ') : ''
      case 'remove_model': return word(a.model)
      case 'undo_town': case 'open_in_editor': return word(a.town)
      case 'find_buildings': return some([kind(a.kind ?? a.group), a.district === undefined ? '' : tr('district {0}', word(a.district))])
      case 'show_in_editor': return some([a.overview === true ? tr('whole city') : spot(a.spot), a.hour === undefined ? '' : tr('{0} h', word(a.hour))])
      case 'change_editor': return some([
        word(a.preset) && tr('style: {0}', PRESETS.find(p => p.id === a.preset)?.title ?? word(a.preset)), ...(isObject(a.options) ? [pairs(a.options)] : []),
        ...list(a.streets).map(s => (s.do === 'raze' ? tr('raze house #{0}', word(s.house)) : s.do === 'rebuild' ? tr('bring back house #{0}', word(s.house)) : STREETS[word(s.do)] ?? '')),
        ...list(a.site).map(s => (s.do === 'move' ? tr('{0} house #{1}', s.to || s.by ? tr('move') : tr('turn'), word(s.house)) : s.do === 'unmove' ? tr('put house #{0} back', word(s.house)) : s.do === 'land' ? tr('{0} the ground{1}', LANDS[word(s.how)] ?? word(s.how), s.by === undefined ? '' : tr(' by {0} m', word(s.by))) : s.do === 'unland' ? tr('bring the ground back') : s.do === 'raze_tower' ? tr('remove a tower') : s.do === 'rebuild_tower' ? tr('bring a tower back') : s.do === 'tower' || s.do === 'usual_tower' ? tr('change a tower') : s.do === 'build' ? (s.sort === 'fence' ? tr('new fence') : tr('new wall')) : s.do === 'raze_wall' ? tr('remove {0}', word(s.key)) : s.do === 'rebuild_wall' || s.do === 'usual_wall' || s.do === 'wall' ? tr('change {0}', word(s.key)) : '')),
        ...list(a.districts).map(d => tr('district {0}: {1}', word(d.district), pairs(d.set))), ...list(a.houses).map(h => tr('house #{0}: {1}', word(h.house), pairs(h.set))), ...list(a.squares).map(s => tr('square {0}: {1}', word(s.square), pairs(s.set))), ...list(a.roads).map(r => tr('road at {0}: {1}', word(r.at), pairs(r.set))), ...list(a.bridges).map(b => tr('bridge {0}: {1}', word(b.bridge), CHOICES.bridge.find(([k]) => k === b.kind)?.[1] ?? tr('same as the city'))), ...list(a.trees).map(t => (t.do === 'restore' ? tr('bring trees back') : t.radius === undefined ? tr('remove a tree') : tr('remove trees'))), ...list(a.halls).map(h => tr('great building {0}: {1}', word(h.hall), word(h.form) || tr('as on the plan'))),
        ...list(a.swaps).map(s => (s.model ? `${word(s.kind)} → ${word(s.model)}` : tr('usual object: {0}', word(s.kind)))), ...(Array.isArray(a.drop) ? a.drop.map(id => tr('remove model {0}', word(id))) : []),
        ...list(a.things).map(t => (t.do === 'add' ? tr('place: {0}', word(t.kind).replace(/^own:/, '')) : tr('objects at {0}', word(t.place)))), a.hour === undefined ? '' : tr('{0} h', word(a.hour)),
      ])
      default: return ''
    }
  })()
  return said.length > 160 ? `${said.slice(0, 159)}…` : said
}
