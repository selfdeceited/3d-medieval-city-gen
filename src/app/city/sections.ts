import { tr } from '../../core/lang.ts'
import { planHills } from '../../core/land.ts'
import { BRIDGE_WISHES, CHOICES, landRange, type LandShape } from '../../core/options.ts'
import { NO_STAIRS } from '../../core/stairs.ts'
import type { Stop } from '../ui/Rail.tsx'
import { factor, metres, percent, share, type Control } from '../ui/rows.tsx'
import { GROUPS } from './controls.ts'
import type { Shown } from './settings.ts'

type PartId = 'style' | 'fantasy' | 'ruins' | 'walls' | 'roofs' | 'facades' | 'trades' | 'landmarks' | 'ramparts' | 'roads' | 'bridges' | 'fences' | 'things' | 'own' | 'land' | 'water' | 'green' | 'weather' | 'night'
export type { PartId }
export interface Page extends Stop { parts: readonly (readonly [id: PartId, title: string])[] }
/** The settings of the city by subject. */
export const PAGES: readonly Page[] = [
  { id: 'style', name: tr('Style'), icon: 'style', parts: [['style', tr('Style')], ['fantasy', tr('Fantasy')], ['ruins', tr('Ruins')]] },
  { id: 'houses', name: tr('Houses'), icon: 'house', parts: [['walls', tr('Floors and walls')], ['roofs', tr('Roofs')], ['facades', tr('Windows and beams')], ['trades', tr('Shops and workshops')]] },
  { id: 'keep', name: tr('Fortress'), icon: 'keep', parts: [['landmarks', tr('Castle and temples')], ['ramparts', tr('City walls')]] },
  { id: 'streets', name: tr('Streets'), icon: 'street', parts: [['roads', tr('Roads and squares')], ['bridges', tr('Bridges')], ['fences', tr('Fences')]] },
  { id: 'things', name: tr('Objects'), icon: 'barrel', parts: [['things', tr('On the streets')], ['own', tr('Own models')]] },
  { id: 'nature', name: tr('Nature'), icon: 'tree', parts: [['land', tr('Terrain##section')], ['water', tr('Water')], ['green', tr('Greenery')]] },
  { id: 'sky', name: tr('Weather'), icon: 'sky', parts: [['weather', tr('Weather')], ['night', tr('Light at night')]] },
]

const STATIC: Partial<Record<PartId, string>> = { fantasy: 'Fantasy', ruins: 'Ruins', walls: 'Walls', roofs: 'Roofs', facades: 'Facades', trades: 'Trades', landmarks: 'Castle and temples', ramparts: 'Walls and towers', fences: 'Fences', roads: 'Roads', green: 'Greenery', weather: 'Weather', night: 'Night' }
const signed = (v: number) => `${v > 0 ? '+' : ''}${metres(v)}`

function landControls({ city: { citadel, planned, peak }, options: { land: { shape } } }: Shown): Control[] {
  const has = (...s: LandShape[]) => s.includes(shape)
  return [
    // The plan has drawn the hills of its town, so here only mountains around it are left to choose. A shape from an older file stays in sight.
    planned && !has('hill', 'mesa', 'slope') ? { kind: 'few', path: 'land.shape', label: tr('Mountains beyond the city'), items: [['plain', tr('None'), 'flat'], ['foothill', tr('On one side'), 'peak'], ['valley', tr('On two sides'), 'valley']] } : { kind: 'choice', path: 'land.shape', label: tr('Terrain'), items: CHOICES.land },
    ...(has('plain') ? [] : [{ kind: 'slider', path: 'land.height', label: tr('Height difference'), step: 5, show: metres, range: landRange(shape) } as const]),
    ...(has('slope', 'foothill') ? [{ kind: 'side', path: 'land.side', label: tr('Which side is higher'), free: ['auto', tr('Auto'), tr('Chosen for you')] } as const] : []),
    ...(has('foothill', 'valley') || peak ? [share('land.snow', tr('Snow on the peaks'))] : []),
    ...(citadel ? [{ kind: 'slider', path: 'land.castle', label: tr('Castle hill'), step: 1, show: metres } as const, share('land.steep', tr('Steepness of the castle hill'))] : []),
    planned ? { kind: 'slider', path: 'environment.relief', label: tr('Height of the plan’s hills'), step: 0.01, show: v => percent(planHills(v)) } : share('environment.relief', tr('Small hills')),
  ]
}

/** The settings of a part that fit the open city. */
export function controlsOf(part: PartId, now: Shown): Control[] {
  const { watch, lanes, grounds, surfaces, flow, wet, sea } = now.city, all = [...(GROUPS[STATIC[part] ?? ''] ?? [])]
  switch (part) {
    case 'land': return landControls(now)
    case 'water': return [
      ...(flow ? [factor('water.flow', tr('Current speed'))] : []),
      ...(wet ? [factor('water.waves', tr('Waves')), { kind: 'slider', path: 'water.level', label: tr('Water level'), step: 0.05, show: signed } as const] : []),
      ...(sea ? [{ kind: 'slider', path: 'water.tide', label: tr('Tidal range'), step: 0.05, show: (v: number) => metres(Math.round(v * 200) / 100) } as const] : []),
    ]
    case 'ramparts': return [...all, ...(watch.bridges ? [{ kind: 'check', path: 'watch.bridges', label: tr('Drawbridges raised') } as const] : []), ...(watch.chains ? [{ kind: 'check', path: 'watch.chains', label: tr('Harbour chain raised') } as const] : [])]
    case 'bridges': return [{ kind: 'choice', path: 'bridges.main', label: tr('Bridges for carts'), items: BRIDGE_WISHES }, ...(now.city.bridges.some(b => b.kind === 'foot') ? [{ kind: 'choice', path: 'bridges.foot', label: tr('Footbridges'), items: BRIDGE_WISHES } as const] : [])]
    case 'roads': return [...all, ...(grounds || surfaces ? [{ kind: 'check', path: 'roads.drawn', label: tr('Roads and squares paved as on the map') } as const] : []), ...(lanes ? [{ kind: 'slider', path: 'roads.stairs', label: tr('Stairs on lanes steeper than'), step: 0.02, show: (v: number) => (v >= NO_STAIRS ? tr('none') : percent(v)) } as const] : [])]
    case 'things': return [factor('things.amount', tr('How many objects')), { kind: 'choice', path: 'environment.goods', label: tr('Local objects'), items: CHOICES.goods }]
    default: return all
  }
}

/** Parts with many settings show these first. The rest is folded under “All settings”. */
const MAIN: Partial<Record<PartId, ReadonlySet<string>>> = {
  walls: new Set(['buildings.minFloors', 'buildings.maxFloors', 'buildings.stone', 'buildings.brick', 'buildings.wallColours']),
  roofs: new Set(['buildings.roofPitch', 'buildings.roofCover', 'buildings.gables', 'buildings.roofs.flat', 'buildings.roofColours']),
  facades: new Set(['buildings.openings', 'buildings.timber', 'buildings.timberColour', 'buildings.balconies', 'buildings.chimneys']),
  ramparts: new Set(['walls.height', 'walls.towerHeight', 'walls.towerRoof', 'walls.towerPlan', 'walls.stoneColour', 'watch.bridges', 'watch.chains']),
  roads: new Set(['roads.main', 'roads.street', 'roads.square', 'roads.width', 'roads.drawn']),
}
export const isMain = (part: PartId, path: string): boolean => MAIN[part]?.has(path) ?? true

const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
/** How well words fit what was asked for: 4 by the name, 3 by the name with other endings, 2 by what it holds or where it lies, 1 by that with other endings, 0 not at all. */
export type Fit = (name: string, about?: string) => number
/** Every word has to be there, in any order. The last two letters of a long word may differ, as languages with cases need it. */
export function fitter(asked: string): Fit {
  const words = plain(asked).split(/\s+/).filter(Boolean), stems = words.map(w => (/^\p{L}{5,}$/u.test(w) ? w.slice(0, -2) : null))
  const exact = (text: string) => words.every(w => text.includes(w)), near = (text: string) => { const own = text.split(/[^\p{L}\p{N}]+/u); return words.every((w, i) => text.includes(w) || (stems[i] !== null && own.some(o => o.startsWith(stems[i]!) && Math.abs(o.length - w.length) < 3))) }
  return (name, about = '') => { const n = plain(name), all = `${n} ${plain(about)}`; return !words.length ? 0 : exact(n) ? 4 : near(n) ? 3 : exact(all) ? 2 : near(all) ? 1 : 0 }
}
/** The words of the choices that a setting offers. */
export const choicesOf = (c: Control): string => ('items' in c ? c.items.map(i => i[1]).join(' ') : '')
