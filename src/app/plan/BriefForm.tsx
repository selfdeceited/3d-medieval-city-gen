import { count, tr } from '../../core/lang.ts'
import { useState, type ReactNode } from 'react'
import { armsFor, armsInWords, CHARGES, DIVISIONS, TINCTURES, type Arms } from '../../core/arms.ts'
import { CORES, COURTS, FABRIC, INNER, landOf, MOATS, OUTSKIRTS, peopleFor, RELIEFS, RIVERS, ROOMY, SEAS, SITES, SPANS, TURRETED, WALLS, type Brief, type Inner, type Land, type Moats, type Outskirts, type Pinned, type Side, type Turreted } from '../../plan/brief.ts'
import { TOWNS } from '../../plan/towns.ts'
import { SITE } from '../home.ts'
import { Button, Icon, Note, Rose, Segments, Select, Slider, Tick, type Segment } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import type { Stop } from '../ui/Rail.tsx'
import { Shield } from '../ui/Shield.tsx'
import { useStore } from '../ui/store.ts'
import { alone, alterTown, change, desk, replace, townOf } from './desk.ts'

export interface Page extends Stop { fields: ReactNode }

const AGES: readonly Segment[] = [['1', tr('Young'), 'one', tr('A young town')], ['2', tr('With a new part'), 'two', tr('Old core and a new part')], ['3', tr('Three eras'), 'three', tr('Three eras of growth')]]
const RINGS: readonly Segment[] = WALLS.map(([k, t]) => [k, k === 'full' ? tr('All around') : t, ({ none: 'bare', land: 'shore', full: 'ring' } as const)[k], t])
const CENTRE: readonly Segment[] = CORES.map(([k, t]) => [k, k === 'grid' ? tr('Straight grid') : t, k === 'grid' ? 'grid' : 'crooked', t])
const ANY = ['', tr('Any##side'), tr('Any side')] as const, BY_SIZE = ['', tr('By size of the town')] as const
const numbers = (...l: number[]) => l.map(n => [String(n), String(n)] as const)
function without<K extends keyof Brief>(b: Brief, ...keys: K[]): Brief { const left = { ...b }; for (const k of keys) delete left[k]; return left }

/** People differ by times, not by thousands, so the slider is logarithmic. */
function Population({ value, low, high, onMove, onSettle }: { value: number; low: number; high: number; onMove?: (v: number) => void; onSettle?: (v: number) => unknown }) {
  // Rounded numbers lie beside the steps of the slider, so it remembers which step the user meant.
  const [meant, setMeant] = useState<{ step: number; people: number } | null>(null), step = meant?.people === value ? meant.step : Math.round((100 * Math.log(value / low)) / Math.log(high / low))
  const read = (at: number) => { const v = low * (high / low) ** (at / 100), p = 10 ** Math.max(1, Math.floor(Math.log10(v)) - 1); return Math.max(Math.min(200, low), Math.min(high, Math.round(v / p) * p)) }
  return <Slider label={tr('Population')} id="population" range={[0, 100]} step={1} value={step} say={(at, moved) => count(moved ? read(at) : value)} onMove={onMove && (at => { setMeant({ step: at, people: read(at) }); onMove(read(at)) })} onSettle={onSettle && (at => onSettle(read(at)))} />
}

type Weave = Partial<Pick<Brief, 'core' | 'density' | 'houses' | 'lanes' | 'courts' | 'spans'>>
/** What fills the blocks. The skeleton stays the same, except for the streets of the old centre. */
function WeaveFields({ brief: b, go }: { brief: Brief; go: (to: Weave) => unknown }) {
  const slider = (label: string, id: keyof typeof FABRIC) => <Slider label={label} id={id} range={[FABRIC[id][0] * 100, FABRIC[id][1] * 100]} step={5} value={Math.round((b[id] ?? 1) * 100)} say={v => (v === 100 ? tr('usual') : `${v}%`)} onSettle={v => go({ [id]: v / 100 })} />
  return (
    <>
      <Segments label={tr('Old centre')} id="core" items={CENTRE} value={b.core ?? 'lanes'} onPick={v => go({ core: v as Brief['core'] & string })} />
      {slider(tr('Building density'), 'density')}{slider(tr('House size'), 'houses')}{slider(tr('Lane width'), 'lanes')}
      <Slider label={tr('Long houses around yards')} id="courts" range={[COURTS[0] * 100, COURTS[1] * 100]} step={5} value={Math.round((b.courts ?? 0) * 100)} say={v => (v ? tr('{0}% of blocks', v) : tr('none##courts'))} onSettle={v => go({ courts: v / 100 })} />
      {/* Only canals that still get their bridges by themselves have a step to change. */}
      {b.canals?.some(o => !o.given) && <Slider label={tr('Bridges over canals')} id="spans" range={SPANS} step={20} value={b.spans ?? (b.avenues?.length ? 400 : 160)} say={(v, moved) => (moved || b.spans !== undefined ? tr('every {0} m', v) : b.avenues?.length ? tr('on main streets') : tr('usual##bridges'))} onSettle={spans => go({ spans })} />}
    </>
  )
}

/** Fields for the arms of a brief. A part that nobody chose follows from the number of the town. */
function ArmsFields({ own, go, invent }: { own: Partial<Arms>; go: (to: Partial<Arms>) => unknown; invent: (wish: string) => void }) {
  const d = useStore(desk), none = !alone(d), [wish, setWish] = useState('')
  const pick = <K extends keyof Arms>(k: K, label: string, items: readonly (readonly [Arms[K], string])[]) => <Select label={label} id={`arms-${k}`} items={[['', tr('By number of the city')], ...items]} value={own[k] ?? ''} onPick={v => { const { [k]: _, ...rest } = own; return go((v ? { ...rest, [k]: v } : rest) as Partial<Arms>) }} />
  return (
    <>
      <div id="arms-preview" className="grid min-h-33 grid-cols-[auto_1fr] items-center gap-3.5">{d.arms && <><Shield arms={d.arms.arms} height={132} /><div><b>{d.arms.name}</b><Note>{armsInWords(d.arms.arms)}</Note></div></>}</div>
      {!SITE && <div className="grid justify-items-start gap-1.75">
        <input id="arms-wish" type="text" maxLength={200} placeholder={tr('For example: fishermen and an old tower')} aria-label={tr('What the coat of arms should be like')} value={wish} onChange={e => setWish(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !none) { e.preventDefault(); invent(wish.trim()) } }} className="w-full rounded-md border border-line bg-well px-2.25 py-1.75 text-chalk" />
        <Button id="arms-ai" look="spark" className="flex items-center gap-1.75" disabled={none} onClick={() => invent(wish.trim())}><Icon d={ICONS.spark} solid weight={0.6} />{tr('Make one up with AI')}</Button>
        {none && <Note id="arms-when">{tr('Open one of the variants: AI draws the arms for an open city.')}</Note>}
      </div>}
      {pick('charge', tr('Charge'), CHARGES)}{pick('ink', tr('Colour of the charge'), TINCTURES)}{pick('field', tr('Field'), TINCTURES)}{pick('division', tr('Division of the shield'), DIVISIONS)}{pick('second', tr('Second colour'), TINCTURES)}
      <div className="flex flex-wrap gap-2">
        <Button id="arms-other" onClick={() => go(armsFor(Math.floor(Math.random() * 1e6), { sea: Math.random() < 0.3, river: Math.random() < 0.3, castle: Math.random() < 0.3, hills: Math.random() < 0.5 }))}>{tr('Another coat of arms')}</Button>
        <Button id="arms-own" onClick={() => go({})}>{tr('By number of the city')}</Button>
      </div>
      <Note>{tr('The arms hang on the gates, the castle, the town hall and the customs house. The flags on the towers carry their colours.')}</Note>
    </>
  )
}

/** Conditions of new towns, a page for each subject. */
export function townPages(brief: Brief, invent: (wish: string) => void): Page[] {
  const land = landOf(brief), town = townOf(brief), bySize = brief.works ? [BY_SIZE] : [], usual = brief.works ? '' : 'none'
  const pinned = (what: Pinned) => brief.pins.find(p => p.what === what && p.side)?.side ?? '', pin = (what: Pinned, side: string) => change({ pins: [...brief.pins.filter(p => p.what !== what), ...(side ? [{ what, side: side as Side, strength: 'must' as const }] : [])] })
  // The number of centres and the list of them answer the same question; new land needs new centres.
  const freed = without(brief, 'nuclei', 'sea', 'river', 'relief', 'springs'), dominant = <K extends 'sea' | 'river' | 'relief'>(k: K, label: string, items: readonly (readonly [Land[K], string])[]) => <Select label={label} id={k} items={items} value={land[k]} onPick={v => replace({ ...without(brief, 'nuclei'), [k]: v })} />
  return [
    { id: 'town', name: tr('City'), icon: 'town', fields: <>
      <Select label={tr('Like a real one')} id="town" note={town?.why} items={[['', tr('A city of my own')], ...TOWNS.map(t => [t.id, `${t.name}, ${t.when}`] as const)]} value={town?.id ?? ''} onPick={v => { const t = TOWNS.find(o => o.id === v); replace(t ? { ...t.brief, seed: brief.seed, ...(brief.works ? { works: true } : {}), ...(brief.churches === false ? { churches: false as const } : {}), ...(brief.compact ? { compact: true } : {}) } : { ...freed, pins: [] }) }} />
      <Population value={brief.population} low={300} high={200000} onMove={population => change({ population })} />
      {brief.population < ROOMY && <><Tick label={tr('Compact small town')} value={!!brief.compact} onPick={v => replace({ ...without(brief, 'compact'), ...(v ? { compact: true } : {}) })} /><Note>{tr('Less land, narrow lots, houses wall to wall and small yards around great buildings. Without it a small town is spread out like a village.')}</Note></>}
      <Segments label={tr('Age')} id="epochs" items={AGES} value={String(brief.epochs)} onPick={v => change({ epochs: Number(v) })} />
      <Select label={tr('Growth points')} id="centres" items={[['', tr('By site')], ['1', tr('One')], ...numbers(2, 3, 4, 5), ...(brief.nuclei ? [['own', tr('Named one by one')] as const] : [])]} value={brief.nuclei ? 'own' : String(brief.centres ?? '')} onPick={v => { if (v !== 'own') replace({ ...without(brief, 'nuclei', 'centres'), ...(v ? { centres: Number(v) } : {}) }) }} />
    </> },
    { id: 'land', name: tr('Land'), icon: 'hill', fields: <>
      <Select label={tr('Site')} id="site" items={SITES} value={brief.site} onPick={v => replace({ ...freed, site: v as Brief['site'] })} />
      {dominant('sea', tr('Sea'), SEAS)}{dominant('river', tr('River'), RIVERS)}{dominant('relief', tr('Terrain##section'), RELIEFS)}
      <Tick label={tr('Hot springs')} value={land.springs} onPick={springs => replace({ ...without(brief, 'nuclei'), springs })} />
      <Rose label={tr('Where the sea is, where the river flows')} id="facing" value={brief.facing ?? ''} free={ANY} onPick={v => (v ? change({ facing: v as Side }) : replace(without(brief, 'facing')))} />
      <Note>{tr('Height of hills and mountains around the city can be changed later, in 3D: “Nature”, “Terrain”.')}</Note>
    </> },
    { id: 'streets', name: tr('Streets'), icon: 'street', fields: <>
      <WeaveFields brief={brief} go={change} />
      <Select label={tr('Roads in')} items={[BY_SIZE, ...numbers(1, 2, 3, 4, 5, 6)]} value={String(brief.entries ?? '')} onPick={v => (v ? change({ entries: Number(v) }) : replace(without(brief, 'entries')))} />
    </> },
    { id: 'keep', name: tr('Fortress'), icon: 'keep', fields: <>
      <Segments label={tr('Walls')} id="walls" items={RINGS} value={brief.walls} onPick={v => change({ walls: v as Brief['walls'] })} />
      {brief.walls !== 'none' && <Select label={tr('Towers on the walls')} id="towers" items={TURRETED} value={brief.towers ?? 'usual'} onPick={v => replace({ ...without(brief, 'towers'), ...(v === 'usual' ? {} : { towers: v as Turreted }) })} />}
      {brief.walls !== 'none' && brief.epochs > 1 && <Select label={tr('Wall of the old town')} id="inner" items={INNER} value={brief.inner ?? 'none'} onPick={v => replace({ ...without(brief, 'inner'), ...(v === 'none' ? {} : { inner: v as Inner }) })} />}
      <Select label={tr('Moats')} id="moats" items={[...bySize, ...MOATS]} value={brief.moats ?? usual} onPick={v => replace({ ...without(brief, 'moats'), ...(v ? { moats: v as Moats } : {}) })} />
      <Select label={tr('Outside the gates')} id="outskirts" items={[...bySize, ...OUTSKIRTS]} value={brief.outskirts ?? usual} onPick={v => replace({ ...without(brief, 'outskirts'), ...(v ? { outskirts: v as Outskirts } : {}) })} />
      <Tick label={tr('Castle')} value={brief.castle} onPick={castle => (castle ? change({ castle }) : replace({ ...without(brief, 'castles'), castle }))} />
      <Rose label={tr('Side of the castle')} id="castle-side" value={pinned('castle')} free={ANY} onPick={v => pin('castle', v)} />
    </> },
    { id: 'arms', name: tr('Arms'), icon: 'arms', fields: <ArmsFields own={brief.arms ?? {}} go={to => replace({ ...without(brief, 'arms'), ...(Object.keys(to).length ? { arms: to } : {}) })} invent={invent} /> },
    { id: 'works', name: tr('Buildings'), icon: 'anchor', fields: <>
      <Tick label={tr('Harbour')} value={brief.harbour} onPick={harbour => change({ harbour })} />
      <Rose label={tr('Side of the harbour')} id="harbour-side" value={pinned('harbour')} free={ANY} onPick={v => pin('harbour', v)} />
      <Tick label={tr('Churches')} value={brief.churches !== false} onPick={v => replace({ ...without(brief, 'churches'), ...(v ? {} : { churches: false }) })} />
      <Tick label={tr('Great buildings')} value={!!brief.works} onPick={v => replace({ ...without(brief, 'works'), ...(v ? { works: true } : {}) })} />
      <small className="text-xs text-muted">{tr('A monastery appears in towns from 5,000 people, or from 3,000 where there is a monastery quarter. Towns with a wall or a castle get barracks from 4,000 people and an arsenal from 9,000, often moats with bridges too. By the market square stand a guild hall from 5,000 people and a covered market from 6,000; a customs house comes from 7,000 and a granary from 8,000. Mills work on the river from 2,500 people. Seaside towns with a harbour get a stone quay from 6,000 people and a shipyard from 10,000. Outside the gates there are inns from 3,000 people, shacks of the poor from 4,500, and away from the town a leper house from 6,000 and a quarry from 7,000.')} {tr('From 1,500 people there are villages at the roads around the city.')}</small>
    </> },
  ]
}

/** An open town keeps its land, so only the town on it can be changed here. */
export function openPages(b: Brief, invent: (wish: string) => void): Page[] {
  const high = Math.min(200000, Math.floor(peopleFor((Math.PI * (1.4 * (b.ground ?? 300)) ** 2) / 1e4, b.compact) / 100) * 100)
  return [
    { id: 'town', name: tr('City'), icon: 'town', fields: <>
      <Population value={b.population} low={Math.min(300, b.population)} high={high} onSettle={population => alterTown({ population })} />
      {b.population < ROOMY && !b.outline && <><Tick label={tr('Compact small town')} value={!!b.compact} onPick={compact => alterTown({ compact })} /><Note>{tr('The castle and the centres move nearer to the market or away from it. What stands on a hill, by the water or was put by hand stays.')}</Note></>}
      <Segments label={tr('Age')} id="epochs" items={AGES} value={String(b.epochs)} onPick={v => alterTown({ epochs: Number(v) })} />
      <Note>{tr('The land of an open city is fixed. Markets, harbours, hills and rivers are changed right on the plan.')}</Note>
    </> },
    { id: 'streets', name: tr('Streets'), icon: 'street', fields: <WeaveFields brief={b} go={alterTown} /> },
    { id: 'keep', name: tr('Fortress'), icon: 'keep', fields: <>
      <Segments label={tr('Walls')} id="walls" items={RINGS} value={b.walls} onPick={v => alterTown({ walls: v as Brief['walls'] })} />
      {b.walls !== 'none' && <Select label={tr('Towers on the walls')} id="towers" items={TURRETED} value={b.towers ?? 'usual'} onPick={v => alterTown({ towers: v as Turreted })} />}
      {b.walls !== 'none' && b.epochs > 1 && <Select label={tr('Wall of the old town')} id="inner" items={INNER} value={b.inner ?? 'none'} onPick={v => alterTown({ inner: v as Inner })} />}
      <Select label={tr('Moats')} id="moats" items={MOATS} value={b.moats ?? 'none'} onPick={v => alterTown({ moats: v as Moats })} />
      <Select label={tr('Outside the gates')} id="outskirts" items={OUTSKIRTS} value={b.outskirts ?? 'none'} onPick={v => alterTown({ outskirts: v as Outskirts })} />
    </> },
    { id: 'works', name: tr('Buildings'), icon: 'anchor', fields: <>
      <Tick label={tr('Churches')} value={b.churches !== false} onPick={churches => alterTown({ churches })} />
      <Note>{tr('Houses take the place of the cathedral and the parish churches. Monasteries and temples on the plan are removed one by one.')}</Note>
    </> },
    { id: 'arms', name: tr('Arms'), icon: 'arms', fields: <ArmsFields own={b.arms ?? {}} go={to => alterTown({ arms: to })} invent={invent} /> },
  ]
}
