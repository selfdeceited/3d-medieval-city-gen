import { low, tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GREENS, type GreenKind } from '../../core/city.ts'
import { formOf, HALL_FORMS, type HallForm } from '../../core/halls.ts'
import { footOf, type Model } from '../../core/models.ts'
import { WARDS, WARD_TITLES, type Ward } from '../../core/wards.ts'
import { AVENUE, BACKWATER, BANKS, BRIDGE, CANAL, FABRIC, HALL, HILL, ISLE, MOLE, OXBOW, RAVINE, RIDGE, STREAM, STREET, TOPS, VILLAGE, type HillTop, type CastleWish } from '../../plan/brief.ts'
import type { Change, PlaceKind } from '../../plan/edit.ts'
import { library } from '../home.ts'
import type { Shown } from '../plans.worker.ts'
import { Button, Note, Segments, Select, Slider, TextField, Tick, type Segment } from '../ui/controls.tsx'
import { useStore } from '../ui/store.ts'
import { districtOf, isWay, type Editor } from './editor.ts'
import { wordsOf } from './tools.ts'

type Place = Shown['places'][number]
type Range = readonly [number, number]
const STAGES: readonly Segment[] = [['1', tr('First era'), 'one'], ['2', tr('Second era'), 'two'], ['3', tr('Third era'), 'three']]
/** What is worth knowing about a kind of place. */
const GROUNDS: Partial<Record<GreenKind, string>> = {
  wood: tr('Trees stand close together here. Roads go through the wood, fields and houses keep out of it.'),
  orchard: tr('Fruit trees in even rows. Every orchard grows a fruit of its own; which fruits there are depends on the kind of trees in the city.'),
  tourney: tr('The lists with stands take the best place near the road, tents of the knights stand around, the rest is a meadow. A road comes to it. The lists need at least 60 by 45 m.'),
  barrows: tr('Graves of old lords under round hills of turf, with doors of stone. From 34 m across they stand in two rows with a path between, a narrower place has one row that looks at the nearest road.'),
  camp: tr('Rows of tents behind a palisade, the commander in the middle. A road comes to the gate. Smaller than 40 by 40 m, it has only tents.'),
}
const NOTES: Partial<Record<PlaceKind, string>> = {
  gate: tr('A gate stands where a main road meets the wall and moves with them. Its name goes on the signposts in the streets.'),
  label: tr('The name shows on the plan and over the scene in 3D. Nothing is built here.'),
  outline: tr('While there is a border, the city fills the land inside it, and the population does not change its area.'),
  square: tr('Drag the label to move the whole square, with the buildings and the market on it.'),
  green: tr('Drag the label to move all of it, with the ponds and buildings inside.'),
  pond: tr('Drag the label to move the whole pond.'),
  marsh: tr('Drag the label to move the whole marsh. The town, squares and parks stay dry, main roads cross the marsh on a causeway.'),
  wharf: tr('Jetties stand along the shore where there is room. They keep clear of the harbour, bridges and ferry landings.'),
  embankment: tr('The quay follows the shore. It breaks off at the town wall, the shipyard and the breakwater.'),
  dock: tr('Needs a level shore 46 by 40 m and open water before it.'),
  mill: tr('Needs a gentle bank 16 m long on a river or canal wider than 7 m.'),
  quarry: tr('Needs dry free land 78 by 62 m. The way out looks downhill or towards the city.'),
  suburb: tr('Drag the label to move the whole suburb. The city, water and other buildings are cut out of it. Its density is set by a click on its houses.'),
  village: tr('Drag the label along a road or into the fields: a road comes to it. It stands at least 60 m away from the city.'),
  chain: tr('An end by a fort or by the head of a breakwater holds on to it, elsewhere a tower is built.'),
  ravine: tr('In every bend the outer side is steep and the inner one gentle. The town keeps off both. Water is level everywhere, so with a stream the ravine is cut down to the water.'),
  oxbow: tr('Drag the label to move the whole lake. The town goes around it.'),
  backwater: tr('It opens into the nearest river and moves with it.'),
  mole: tr('The lighthouse stands on the end farther from the shore.'),
  isle: tr('Everything on the island moves with it.'),
  keep: tr('The city chooses the walls of this castle. With an outline of its own it can have any shape, several yards and bastions.'),
  citadel: tr('Drag the label to move the whole castle. Buildings and parks from the list below the plan can be put inside, and the “Fortress” building becomes the keep. A moat is dug only around the main castle.'),
  bailey: tr('The ends of the wall join the walls nearby. A gate and a way through it come by themselves.'),
  bridge: tr('The bridge goes to the nearest river or strait by an island. After the first change of bridges, roads cross water only on them.'),
}
const WIDTHS: Partial<Record<PlaceKind, Range>> = { street: STREET, avenue: AVENUE, bridge: BRIDGE, canal: CANAL, mole: MOLE, ridge: RIDGE, ravine: RAVINE.width, oxbow: OXBOW.width }
const RADII: Partial<Record<PlaceKind, Range>> = { isle: [ISLE[0], HILL.radius[1]], backwater: BACKWATER }

/** Own models that are buildings, from the library of this computer. */
let buildings: Promise<Model[]> | null = null
const ownBuildings = () => (buildings ??= library().then(l => l.filter(m => m.sort === 'building' && !m.floats)).catch(() => { buildings = null; return [] }))

/** A slider that moves by times and not by metres. */
function Measure({ label, value, range: [min, max], say, onSettle }: { label: string; value: number; range: Range; say: (v: number) => string; onSettle: (v: number) => unknown }) {
  const read = (at: number) => { const v = Math.exp(at); return v < 1 ? Math.round(v * 100) / 100 : v < 5 ? Math.round(v * 10) / 10 : Math.round(v) }
  return <Slider label={label} range={[Math.log(min), Math.log(max)]} step={0.01} value={Math.log(value)} say={(at, moved) => say(moved ? read(at) : value)} onSettle={at => onSettle(Math.max(min, Math.min(max, read(at))))} />
}

/** A building: its model, or a size of its own, and the way it looks. */
function HallFields({ place: p, turned, set }: { place: Place; /** It was turned by hand. */ turned: boolean; set: (to: Change) => unknown }) {
  const [own, setOwn] = useState<Model[] | null>(null), [deep, wide] = p.size!
  useEffect(() => { let here = true; void ownBuildings().then(l => { if (here) setOwn(l) }); return () => { here = false } }, [])
  const guess = low(HALL_FORMS.find(([k]) => k === formOf({ name: p.name, size: p.size! }, Number(p.key.split(':')[1])))![1]), missing = p.model && own && !own.some(m => m.id === p.model)
  const size = (label: string, value: number, to: (v: number) => Change) => <Slider label={label} range={HALL} step={1} value={Math.round(value)} say={v => tr('{0} m', v)} onSettle={v => set(to(v))} />
  return (
    <>
      <TextField label={tr('Name')} value={p.name} maxLength={60} needed onSettle={name => set({ name })} />
      <Select label={tr('Kind')} id="hall-model" value={p.model ?? `form:${p.form ?? ''}`} items={p.model && (!own || missing) ? [[p.model, missing ? tr('{0}, not in the library', p.model) : p.model]] : []}
        groups={[{ title: tr('Ready look'), items: [['form:', tr('By the name: {0}', guess)], ...HALL_FORMS.map(([k, t]) => [`form:${k}`, t] as const)] }, ...(own?.length ? [{ title: tr('Own models'), items: own.map(m => [m.id, m.title] as const) }] : [])]}
        onPick={v => { const m = own?.find(o => o.id === v); return set(m ? { model: m.id, size: footOf(m), name: m.title } : { model: null, form: (v.slice(5) || null) as HallForm | null }) }} />
      {!p.model && <>{size(tr('Depth'), deep, v => ({ size: [v, wide] }))}{size(tr('Width'), wide, v => ({ size: [deep, v] }))}</>}
      <Slider label={tr('Rotation')} range={[0, 359]} step={1} value={Math.round(p.turn!)} say={v => `${v}°`} onSettle={turn => set({ turn })} />
      {turned ? <Button id="hall-front" className="justify-self-start" onClick={() => set({ turn: null })}>{tr('Turn by itself')}</Button> : <Note>{tr('The building faces the square or the nearest main street by itself.')}</Note>}
    </>
  )
}

/** The form of a hill or a ridge. */
function LandForm({ place: p, set }: { place: Place; set: (to: Change) => unknown }) {
  const share = (v: number) => `${Math.round(v * 100)}%`
  return (
    <>
      <Select label={tr('Top')} id="hill-top" items={TOPS} value={p.top!} onPick={v => set({ top: v as HillTop })} />
      <Slider label={tr('Steepness of the sides')} id="hill-steep" range={HILL.steep} step={0.1} value={p.steep!} say={share} onSettle={steep => set({ steep })} />
      <Slider label={tr('Crags and spurs')} id="hill-rough" range={HILL.rough} step={0.05} value={p.rough!} say={share} onSettle={rough => set({ rough })} />
      {p.long !== undefined && <Slider label={tr('Stretched')} id="hill-long" range={HILL.long} step={0.1} value={p.long} say={v => (v > 1 ? tr('{0} times', v) : tr('no##hill, stretched'))} onSettle={long => set({ long })} />}
      {p.long !== undefined && p.long > 1 && <Slider label={tr('Rotation')} id="hill-turn" range={[0, 179]} step={1} value={Math.round(p.turn!) % 180} say={v => `${v}°`} onSettle={turn => set({ turn })} />}
    </>
  )
}

/** A castle with an outline: its name, its yards and its corners. */
function CastleFields({ place: p, wish, set }: { place: Place; wish: CastleWish; set: (to: Change) => unknown }) {
  return (
    <>
      <TextField label={tr('Name')} id="castle-name" value={wish.name ?? ''} maxLength={60} placeholder={p.name} onSettle={name => set({ name })} />
      {!wish.walls && <Select label={tr('Yards')} id="castle-yards" items={[['', wish.yards ? tr('By size##yards') : tr('By size: {0}##yards', p.yards!)], ...[1, 2, 3, 4].map(n => [String(n), String(n)] as const)]} value={wish.yards ? String(wish.yards) : ''} onPick={v => set({ yards: v ? Number(v) : null })} />}
      {!wish.bastions && <Select label={tr('Towers')} id="castle-towers" value={Array.isArray(wish.towers) ? 'own' : wish.towers ?? ''} items={[['', tr('Corners and along the walls')], ['corners', tr('Only at the corners')], ...(Array.isArray(wish.towers) ? [['own', tr('Where the map shows them')] as const] : [])]} onPick={v => (v === 'own' ? undefined : set({ towers: v ? 'corners' : null }))} />}
      <Tick label={tr('Only my own buildings and gardens inside')} value={!!wish.bare} onPick={bare => set({ bare })} />
      <Tick label={tr('Bastions at the corners instead of towers')} value={!!wish.bastions} onPick={bastions => set({ bastions })} />
    </>
  )
}

/** A district has its name, its inhabitants and its density to change. */
function DistrictFields({ editor, id }: { editor: Editor; id: string }) {
  const { districts, settled } = editor.shown, d = districts.find(o => o.id === id)
  if (!d) return null
  const key = `district:${id}`, set = (to: Change) => editor.run({ do: 'set', key, to }, key)
  return (
    <>
      <h3 className="font-semibold">{tr('District##plan')} {id}</h3>
      <TextField label={tr('Name')} id="district-name" value={d.name} maxLength={40} title={tr('An empty field brings back the name that the city gave')} onSettle={name => set({ name })} />
      <Select label={tr('Character')} id="district-ward" items={[['', d.chosen ? tr('By place') : tr('By place: {0}', low(WARD_TITLES[d.ward]))], ...WARDS]} value={d.chosen ? d.ward : ''} onPick={v => set({ ward: v ? (v as Ward) : null })} />
      <Slider label={tr('District density')} id="district-density" range={[FABRIC.density[0] * 100, FABRIC.density[1] * 100]} step={5} value={Math.round((d.density ?? settled.density ?? 1) * 100)} say={(v, moved) => (moved || d.density !== null ? `${v}%` : tr('{0}%, same as the city', v))} onSettle={v => set({ density: v / 100 })} />
      <Note>{tr('An own density does not change with the general one.')}</Note>
      {d.kind === 'suburb' && !settled.suburbs && <Button id="suburb-outline" className="justify-self-start" title={tr('All suburbs of the city get outlines, and then each can be moved, changed or removed')} onClick={() => editor.run({ do: 'add', kind: 'suburb' }, 'suburb:0')}>{tr('Give suburbs their own outlines')}</Button>}
      {d.density !== null && <Button id="as-town" className="justify-self-start" onClick={() => set({ density: null })}>{tr('Same as the city')}</Button>}
    </>
  )
}

/** A street that the town laid itself has only its name to change. */
function StreetFields({ editor, id }: { editor: Editor; id: string }) {
  const s = editor.shown.streets.find(o => o.key === id)
  if (!s) return null
  return (
    <>
      <h3 className="font-semibold">{s.main ? tr('Main street') : tr('Street')}</h3>
      <TextField label={tr('Name')} id="street-name" value={s.name} maxLength={40} title={tr('An empty field brings back the name that the city gave')} onSettle={name => editor.run({ do: 'set', key: id, to: { name } }, id)} />
      <Note>{tr('The name is written on the plan, and in 3D over the scene and in the compass.')}</Note>
    </>
  )
}

function PlaceFields({ editor, place: p }: { editor: Editor; place: Place }) {
  const { settled, view } = editor.shown, set = (to: Change) => editor.run({ do: 'set', key: p.key, to }, p.key), index = Number(p.key.split(':')[1]), { kind } = p, metres = (v: number) => tr('{0} m', v), notes: ReactNode[] = []
  const note = (text: string | undefined) => { if (text) notes.push(<Note key={text}>{text}</Note>) }
  if (kind === 'ferry') note(tr('Drag the ends of the ferry along the banks. Roads will come to both landings.{0}', p.removable ? '' : tr(' There is no other way across the water, so it can only be moved.')))
  else if (p.line) note(tr('Drag the points {0}. The small points between them add a new bend.', kind === 'river' ? tr('of the river##bed') : wordsOf(kind, p.green)!.of))
  note(p.green && p.green in GROUNDS ? GROUNDS[p.green] : NOTES[kind])
  if (p.key === 'market') note(tr('The main market can be moved but not removed.'))
  return (
    <>
      <h3 className="font-semibold">{p.name}</h3>
      {p.green && <TextField label={tr('Name')} value={settled.greens?.[index]?.name ?? ''} maxLength={40} placeholder={p.name} onSettle={name => set({ name })} />}
      {p.green && <Segments label={tr('What is here')} id="green-kind" items={GREENS.map(([k, t]) => [k, t, ({ park: 'park', meadow: 'meadow', cemetery: 'grave', wood: 'wood', orchard: 'fruit', tourney: 'lance', camp: 'tents', barrows: 'mounds' } as const)[k]])} value={p.green} onPick={v => set({ green: v as GreenKind })} />}
      {p.called !== undefined && <TextField label={tr('Name')} id="place-name" value={p.called} maxLength={40} placeholder={p.name} needed={kind === 'label'} onSettle={name => set({ name })} />}
      {kind === 'bridge' && <TextField label={tr('Name')} id="bridge-name" value={settled.bridges?.[index]?.name ?? ''} maxLength={60} placeholder={p.name} onSettle={name => set({ name })} />}
      {(kind === 'market' || p.key.startsWith('nucleus')) && <TextField label={tr('Name')} value={p.name} maxLength={40} needed onSettle={name => set({ name })} />}
      {p.stage !== undefined && settled.epochs > 1 && <Segments label={tr('When it appeared')} id="stage" items={STAGES.slice(0, settled.epochs)} value={String(p.stage)} onPick={v => set({ stage: Number(v) })} />}
      {p.share !== undefined && <Measure label={tr('Weight next to the main market')} value={p.share} range={[0.05, 3]} say={v => `${Math.round(v * 100)}%`} onSettle={share => set({ share })} />}
      {p.open !== undefined && settled.walls !== 'none' && <Tick label={tr('No wall of its own when it stands apart')} value={p.open} onPick={open => set({ open })} />}
      {p.height !== undefined && <Measure label={tr('Height')} value={p.height} range={HILL.height} say={metres} onSettle={height => set({ height })} />}
      {p.radius !== undefined && <Measure label={tr('Radius')} value={p.radius} range={[(RADII[kind] ?? HILL.radius)[0], Math.max(p.radius, Math.min((RADII[kind] ?? HILL.radius)[1], Math.round(view)))]} say={metres} onSettle={radius => set({ radius })} />}
      {p.width !== undefined && <Measure label={tr('Width')} value={p.width} range={WIDTHS[kind] ?? [STREAM[0], Math.max(p.width, Math.min(STREAM[1], Math.round(view * 0.5)))]} say={metres} onSettle={width => set({ width })} />}
      {p.top !== undefined && <LandForm place={p} set={set} />}
      {p.depth !== undefined && <Measure label={tr('Depth')} value={p.depth} range={RAVINE.depth} say={metres} onSettle={depth => set({ depth })} />}
      {p.wind !== undefined && <Slider label={tr('Bends##ravine')} id="ravine-wind" range={RAVINE.wind} step={0.05} value={p.wind} say={v => (v ? `${Math.round(v * 100)}%` : tr('as drawn##ravine'))} onSettle={wind => set({ wind })} />}
      {p.brook !== undefined && <Tick label={tr('A stream at the bottom')} value={p.brook} onPick={brook => set({ brook })} />}
      {p.banks !== undefined && <Slider label={tr('Height of the banks')} id="river-banks" range={BANKS} step={1} value={p.banks} say={v => (v ? metres(v) : tr('gentle##banks'))} onSettle={banks => set({ banks })} />}
      {(kind === 'suburb' || kind === 'village') && <TextField label={tr('Name')} id="outer-name" value={(kind === 'suburb' ? settled.suburbs : settled.villages)?.[index]?.name ?? ''} maxLength={40} placeholder={p.name} onSettle={name => set({ name })} />}
      {p.houses !== undefined && <Slider label={tr('Houses##village')} id="village-houses" range={VILLAGE.houses} step={1} value={p.houses} say={v => tr('about {0}', v)} onSettle={houses => set({ houses })} />}
      {kind === 'citadel' && <CastleFields place={p} wish={settled.castles![index]!} set={set} />}
      {kind === 'keep' && <Button id="castle-outline" className="justify-self-start" onClick={() => editor.run({ do: 'add', kind: 'citadel' }, 'citadel:0')}>{tr('Draw its own outline')}</Button>}
      {kind === 'hall' && <HallFields place={p} turned={settled.halls?.[index]?.turn !== undefined} set={set} />}
      {notes}
      {p.removable && <Button id="remove" className="justify-self-start" onClick={() => editor.remove(p.key)}>{tr('Remove##plan')}</Button>}
    </>
  )
}

/** Controls of the selected place or district. */
export function PlacePanel({ editor }: { editor: Editor }) {
  const { selected } = useStore(editor.state), root = useRef<HTMLElement>(null), id = districtOf(selected), place = editor.shown.places.find(p => p.key === selected), street = isWay(selected) ? selected : null
  // After an edit the focus goes on where it was; the handles of places take care of themselves.
  useEffect(() => { const now = editor.state.now.selected; if (editor.focus && (districtOf(now) || isWay(now))) root.current!.querySelector('input')?.focus({ preventScroll: true }) }, [editor])
  return (
    <section ref={root} className="place grid w-full gap-2.5 border-b border-line pb-3.5">
      {id ? <DistrictFields key={id} editor={editor} id={id} /> : street ? <StreetFields key={street} editor={editor} id={street} /> : place ? <PlaceFields key={place.key} editor={editor} place={place} /> : <Note>{tr('Labels on the plan can be dragged. Click a label to change or remove it. Click a district to see its character and density. Zoom in and click a street to name it.')}</Note>}
    </section>
  )
}
