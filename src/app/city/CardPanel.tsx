import { low, many, tr } from '../../core/lang.ts'
import type { HouseFact } from '../../build/buildings/house.ts'
import type { TreeKind } from '../../build/result.ts'
import { formsFor, titleOf, type HallShape } from '../../core/halls.ts'
import { MOST_FELLED } from '../../core/felling.ts'
import { isOpen } from '../../core/crowns.ts'
import { CHOICES, type RoofType } from '../../core/options.ts'
import type { SquareEdit, WayEdit } from '../../core/paving.ts'
import { placeTitle } from '../../core/things.ts'
import { isLandmark, KINDS } from '../../core/trades.ts'
import type { CityInfo, Plot } from '../protocol.ts'
import { roomForShops, spanOf, type BridgeKind } from '../../core/bridges.ts'
import { Button, cx, Note, Select } from '../ui/controls.tsx'
import { Row } from '../ui/rows.tsx'
import { useStore } from '../ui/store.ts'
import type { Card, Growth } from './card.ts'
import { DISTRICT, GRAND, HOUSE, LONE, SQUARE, WAY } from './controls.ts'
import { useCity } from './host.ts'
import { PlacePage } from './Things.tsx'

const ROOFS = Object.fromEntries(CHOICES.roof) as Record<RoofType, string>

function HousePage({ card, plot, fact }: { card: Card; plot: Plot; fact: HouseFact }) {
  const { hand } = useCity(), edit = card.houseEdit, { model: built } = fact, kind = edit.kind ?? fact.kind, grand = isLandmark(kind), models = card.source.models(), castle = plot.role === 'castle'
  const shown = HOUSE.filter(({ path: p }) => p === 'kind' || (fact.ruin ? p === 'ruin' : !built && (p === 'temple' || p === 'style' ? fact.temple : p === 'castle' ? fact.castle : p === 'turretSize' ? fact.turret && fact.turret !== 'none' : p === 'turretPitch' ? fact.turret && fact.turret !== 'none' && fact.turret !== 'dome' && !isOpen(fact.turret) : fact.tower && (p === 'roof' || p === 'gables') ? false : !grand || GRAND.has(p))))
  const note = built ? (built.tight ? tr('The plot is too small for this model, it sticks out over the edges.') : tr('Scaled to fit the plot: {0}%.', Math.round(built.scale * 100)))
    : !grand && edit.roof && edit.roof !== fact.roof && fact.kind === kind ? tr('{0} roof does not fit this outline, so it was built {1}.', ROOFS[edit.roof], low(ROOFS[fact.roof])) : ''
  const [first, ...rest] = shown.map(c => (fact.tower && LONE[c.path] ? { ...c, label: LONE[c.path]! } : c)).map(c => <Row key={c.path} c={c} value={({ ...fact, ruin: fact.ruin ?? 'none', ...edit } as Record<string, unknown>)[c.path]} changed={c.path in edit} onSet={(k, v) => card.set('houses', k, v)} onClear={k => card.set('houses', k, undefined)} />)
  return (
    <>
      {!castle && <div className="tools flex flex-wrap gap-1.5"><Button id="house-move" size="small" className="grow" onClick={() => hand.move(card.id!)}>{tr('Move')}</Button><Button id="house-home" size="small" className="grow" disabled={!card.source.edits().site?.moved[card.id!]} onClick={() => hand.home(card.id!)}>{tr('Put back')}</Button>{plot.role === 'house' && <Button id="house-raze" size="small" className="grow" title={tr('Remove this house from the city, key Delete')} onClick={() => { const id = card.id!; card.close(); hand.razeHouse(id) }}>{tr('Remove')}</Button>}</div>}
      {first}
      {!castle && (models.length > 0 || edit.model) && <Select id="house-model" label={tr('Own model instead of the house')} value={edit.model ?? ''} items={[['', tr('None')], ...models.map(m => [m.id, m.title] as const)]} onPick={v => card.set('houses', 'model', v || undefined)} />}
      {rest}
      {note && <Note>{note}</Note>}
      <Button className="reset" disabled={!Object.keys(edit).length} onClick={() => card.drop('houses')}>{tr('Reset this building')}</Button>
    </>
  )
}
function DistrictPage({ card }: { card: Card }) {
  const edit = card.districtEdit, values = card.districtValues
  return (
    <>
      <Note>{tr('Applies to every building of the district except those changed on their own.')}</Note>
      {DISTRICT.map(c => <Row key={c.path} c={c} value={values[c.path]} changed={c.path in edit} onSet={(k, v) => card.set('districts', k, v === '' ? undefined : v)} onClear={k => card.set('districts', k, undefined)} />)}
      <Button className="reset" disabled={!Object.keys(edit).length} onClick={() => card.drop('districts')}>{tr('Reset this district')}</Button>
    </>
  )
}
function HallPage({ card, hall }: { card: Card; hall: CityInfo['halls'][number] }) {
  const form = card.source.edits().halls?.[card.hall!]
  return (
    <>
      <Select id="hall-form" label={tr('Look of the building')} value={form ?? hall.form} items={formsFor(hall.ring)} onPick={v => card.reform(v as HallShape['form'])} />
      <Note>{tr('The plot, name and place are set on the plan page. The list shows the looks this plot has room for.')}</Note>
      <Button className="reset" disabled={!form} onClick={() => card.reform()}>{tr('Back to the look from the plan')}</Button>
    </>
  )
}

/** The surface of a square, above its things. */
function SquarePage({ card }: { card: Card }) {
  const edit = card.squareEdit, look = card.squareLook
  return (
    <>
      {SQUARE.map(c => { const field = c.path as keyof SquareEdit; return <Row key={field} c={c} value={look[field]} changed={field in edit} onSet={(_, v) => card.pave(field, v)} onClear={() => card.pave(field)} /> })}
      <Button id="square-reset" className="reset" disabled={!Object.keys(edit).length} onClick={() => card.pave()}>{tr('Reset this square')}</Button>
      <hr className="border-line" />
      <PlacePage />
    </>
  )
}

const WAYS = { main: tr('Main road'), street: tr('Street'), country: tr('Road outside the town') }
/** The surface of a road or street. */
function WayPage({ card }: { card: Card }) {
  const edit = card.wayEdit, look = card.wayLook
  return (
    <>
      {WAY.map(c => { const field = c.path as keyof WayEdit; return <Row key={field} c={c} value={look[field]} changed={field in edit} onSet={(_, v) => card.surface(field, v)} onClear={() => card.surface(field)} /> })}
      <Note>{tr('Applies to the whole road, from one end to the other.')}</Note>
      <Button id="way-reset" className="reset" disabled={!Object.keys(edit).length} onClick={() => card.surface()}>{tr('Reset this road')}</Button>
    </>
  )
}

/** What one bridge is built of and how. */
function BridgePage({ card, room, long }: { card: Card; room: boolean; long: number }) {
  const kind = card.span
  return (
    <>
      <Select id="bridge-kind" label={tr('What it is')} value={kind} items={CHOICES.bridge.filter(([k]) => k !== 'shops' || room)} onPick={v => card.rebridge(v as BridgeKind)} />
      <Note>{tr('{0} m long. Other bridges keep their look; the settings of all of them are in the section Streets, Bridges.', Math.round(long))}</Note>
      <Button id="bridge-reset" className="reset" disabled={!card.ownSpan} onClick={() => card.rebridge()}>{tr('Same as the city')}</Button>
    </>
  )
}

const TREES: Partial<Record<TreeKind, string>> = {
  conifer: tr('Spruce'), bush: tr('Bush'), palm: tr('Palm'), cypress: tr('Cypress'), bare: tr('Dead tree'), giant: tr('Giant tree'), birch: tr('Birch'), cherry: tr('Flowering cherry'), bamboo: tr('Bamboo'), oak: tr('Oak'), rowan: tr('Rowan'), poplar: tr('Poplar'), willow: tr('Willow'),
  pine: tr('Pine'), apple: tr('Apple tree'), pear: tr('Pear tree'), plum: tr('Plum tree'), citrus: tr('Orange tree'), olive: tr('Olive tree'), berry: tr('Berry bush'), bloom: tr('Flowering bush'),
}
/** A single tree that can be taken away, or the place where one stood. */
function TreePage({ card, tree: { gone, tall } }: { card: Card; tree: Growth }) {
  const all = card.source.edits().felled?.length ?? 0
  return gone ? (
    <>
      <Note>{tr('Removed. Click its place later to bring it back')}</Note>
      <Button id="tree-back" onClick={() => card.fell(false)}>{tr('Bring it back')}</Button>
      {all > 1 && <Button id="trees-back" onClick={() => card.replant()}>{many(all, 'Bring back {0} removed tree|Bring back all {0} removed trees')}</Button>}
    </>
  ) : (
    <>
      <Note>{tr('{0} m tall', Math.round(tall))}</Note>
      <Button id="tree-fell" title={tr('Key Delete')} disabled={all >= MOST_FELLED} onClick={() => card.fell(true)}>{tr('Remove')}</Button>
    </>
  )
}

const TABS = [tr('Building'), tr('District'), tr('Objects')]
/** The card of what is selected in the city. */
export function CardPanel() {
  const { card } = useCity(), { tab, id, spot, hall: at, way, bridge, tree: root } = useStore(card.state), info = card.source.info(), road = card.road, span = bridge === null ? undefined : info?.bridges[bridge], tree = root && card.source.tree(root)
  const hall = at === null ? undefined : info?.halls[at], plot = id === null ? undefined : info?.plots[id], fact = id === null ? undefined : card.source.facts().get(id)
  if (!hall && !road && !span && !tree && (id === null ? spot === null : !plot || !fact)) return <aside id="card" hidden />
  const kind = hall && titleOf(card.source.edits().halls?.[at!] ?? hall.form), title = tree ? TREES[tree.kind] ?? tr('Tree') : span ? span.name ?? tr('Bridge') : road ? road.name ?? WAYS[road.part] : hall ? hall.name ?? kind : fact ? fact.model?.title ?? KINDS[card.houseEdit.kind ?? fact.kind].title : placeTitle(spot!)
  const place = tree ? '' : span ? (span.name ? tr('Bridge') : '') : road ? (road.name ? WAYS[road.part] : '') : hall ? kind : plot && fact ? [info!.districts[plot.district]?.name ?? tr('Outskirts'), fact.floors ? many(fact.floors, '{0} floor|{0} floors') : ''].filter(Boolean).join(', ') : ''
  return (
    <aside id="card" aria-label={tr('Selected place')} className="pointer-events-auto flex min-h-0 w-75 flex-col rounded-xl border border-line bg-ink/94 max-md:fixed max-md:inset-x-2.5 max-md:bottom-2.5 max-md:z-2 max-md:max-h-[60vh] max-md:w-auto">
      <div className="flex items-center justify-between py-2.5 pr-2.5 pl-4"><h2 className="font-display text-[19px]/[1.2]">{title}</h2><Button id="close-card" size="small" onClick={() => card.close()}>{tr('Close')}</Button></div>
      {place && <Note className="px-4 pb-2.5">{place}</Note>}
      {fact && <div role="group" aria-label={tr('What to change')} className="tabs flex px-4">{TABS.map((t, i) => <Button key={t} look="choice" aria-pressed={i === tab} onClick={() => card.state.set({ tab: i as 0 | 1 | 2 })} className={cx('grow px-1.5!', i > 0 && '-ml-px rounded-l-none', i < 2 && 'rounded-r-none')}>{t}</Button>)}</div>}
      <div key={`${id} ${spot} ${at} ${way} ${bridge} ${root} ${tab}`} className="page grid grid-cols-[minmax(0,1fr)] gap-3 overflow-x-hidden overflow-y-auto px-4 pt-3.5 pb-4 [scrollbar-width:thin]">
        {tree ? <TreePage card={card} tree={tree} /> : span ? <BridgePage card={card} room={roomForShops({ path: span.pts, width: span.width })} long={spanOf({ path: span.pts })} /> : road ? <WayPage card={card} /> : hall ? <HallPage card={card} hall={hall} /> : !plot || !fact || tab === 2 ? card.square === null ? <PlacePage /> : <SquarePage card={card} /> : tab === 0 ? <HousePage card={card} plot={plot} fact={fact} /> : <DistrictPage card={card} />}
      </div>
    </aside>
  )
}
