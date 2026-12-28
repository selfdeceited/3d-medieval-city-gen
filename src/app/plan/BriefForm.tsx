import { useState, type ReactNode } from 'react'
import { armsFor, armsInWords, CHARGES, DIVISIONS, TINCTURES, type Arms } from '../../core/arms.ts'
import { CORES, FABRIC, landOf, MOATS, OUTSKIRTS, RELIEFS, RIVERS, SEAS, SITES, SPANS, WALLS, type Brief, type Land, type Moats, type Outskirts, type Pinned, type Side } from '../../plan/brief.ts'
import { TOWNS } from '../../plan/towns.ts'
import { Button, Icon, Note, Rose, Segments, Select, Slider, Tick, type Segment } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import type { Stop } from '../ui/Rail.tsx'
import { Shield } from '../ui/Shield.tsx'
import { useStore } from '../ui/store.ts'
import { alone, alterTown, change, desk, replace, townOf, type Draft } from './desk.ts'

export interface Page extends Stop { fields: ReactNode }

const AGES: readonly Segment[] = [['1', 'Молодой', 'one', 'Молодой город'], ['2', 'С новой частью', 'two', 'Старое ядро и новая часть'], ['3', 'Три эпохи', 'three', 'Три эпохи роста']]
const RINGS: readonly Segment[] = WALLS.map(([k, t]) => [k, k === 'full' ? 'Вокруг' : t, ({ none: 'bare', land: 'shore', full: 'ring' } as const)[k], t])
const CENTRE: readonly Segment[] = CORES.map(([k, t]) => [k, k === 'grid' ? 'Прямая сетка' : t, k === 'grid' ? 'grid' : 'crooked', t])
const ANY = ['', 'Любая', 'Любая сторона'] as const, BY_SIZE = ['', 'По размеру города'] as const
const numbers = (...l: number[]) => l.map(n => [String(n), String(n)] as const)
function without<K extends keyof Brief>(b: Brief, ...keys: K[]): Brief { const left = { ...b }; for (const k of keys) delete left[k]; return left }

/** People differ by times, not by thousands, so the slider is logarithmic. */
function Population({ value, low, high, onMove, onSettle }: { value: number; low: number; high: number; onMove?: (v: number) => void; onSettle?: (v: number) => unknown }) {
  // Rounded numbers lie beside the steps of the slider, so it remembers which step the user meant.
  const [meant, setMeant] = useState<{ step: number; people: number } | null>(null), step = meant?.people === value ? meant.step : Math.round((100 * Math.log(value / low)) / Math.log(high / low))
  const read = (at: number) => { const v = low * (high / low) ** (at / 100), p = 10 ** Math.max(1, Math.floor(Math.log10(v)) - 1); return Math.max(Math.min(200, low), Math.min(high, Math.round(v / p) * p)) }
  return <Slider label="Население" id="population" range={[0, 100]} step={1} value={step} say={(at, moved) => (moved ? read(at) : value).toLocaleString('ru')} onMove={onMove && (at => { setMeant({ step: at, people: read(at) }); onMove(read(at)) })} onSettle={onSettle && (at => onSettle(read(at)))} />
}

type Weave = Partial<Pick<Brief, 'core' | 'density' | 'houses' | 'lanes' | 'spans'>>
/** What fills the blocks. The skeleton stays the same, except for the streets of the old centre. */
function WeaveFields({ brief: b, go }: { brief: Brief; go: (to: Weave) => unknown }) {
  const slider = (label: string, id: keyof typeof FABRIC) => <Slider label={label} id={id} range={[FABRIC[id][0] * 100, FABRIC[id][1] * 100]} step={5} value={Math.round((b[id] ?? 1) * 100)} say={v => (v === 100 ? 'обычная' : `${v}%`)} onSettle={v => go({ [id]: v / 100 })} />
  return (
    <>
      <Segments label="Старый центр" id="core" items={CENTRE} value={b.core ?? 'lanes'} onPick={v => go({ core: v as Brief['core'] & string })} />
      {slider('Плотность застройки', 'density')}{slider('Величина домов', 'houses')}{slider('Ширина улочек', 'lanes')}
      {/* Only canals that still get their bridges by themselves have a step to change. */}
      {b.canals?.some(o => !o.given) && <Slider label="Мосты через каналы" id="spans" range={SPANS} step={20} value={b.spans ?? (b.avenues?.length ? 400 : 160)} say={(v, moved) => (moved || b.spans !== undefined ? `через ${v} м` : b.avenues?.length ? 'по главным улицам' : 'обычно')} onSettle={spans => go({ spans })} />}
    </>
  )
}

/** Fields for the arms of a brief. A part that nobody chose follows from the number of the town. */
function ArmsFields({ own, go, invent }: { own: Partial<Arms>; go: (to: Partial<Arms>) => unknown; invent: (wish: string) => void }) {
  const d = useStore(desk), none = !alone(d), [wish, setWish] = useState('')
  const pick = <K extends keyof Arms>(k: K, label: string, items: readonly (readonly [Arms[K], string])[]) => <Select label={label} id={`arms-${k}`} items={[['', 'По номеру города'], ...items]} value={own[k] ?? ''} onPick={v => { const { [k]: _, ...rest } = own; return go((v ? { ...rest, [k]: v } : rest) as Partial<Arms>) }} />
  return (
    <>
      <div id="arms-preview" className="grid min-h-33 grid-cols-[auto_1fr] items-center gap-3.5">{d.arms && <><Shield arms={d.arms.arms} height={132} /><div><b>{d.arms.name}</b><Note>{armsInWords(d.arms.arms)}</Note></div></>}</div>
      <div className="grid justify-items-start gap-1.75">
        <input id="arms-wish" type="text" maxLength={200} placeholder="Например: рыбаки и старая башня" aria-label="Каким должен быть герб" value={wish} onChange={e => setWish(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !none) { e.preventDefault(); invent(wish.trim()) } }} className="w-full rounded-md border border-line bg-well px-2.25 py-1.75 text-chalk" />
        <Button id="arms-ai" look="spark" className="flex items-center gap-1.75" disabled={none} onClick={() => invent(wish.trim())}><Icon d={ICONS.spark} solid weight={0.6} />Придумать с AI</Button>
        {none && <Note id="arms-when">Откройте один из вариантов: AI рисует герб для открытого города.</Note>}
      </div>
      {pick('charge', 'Фигура', CHARGES)}{pick('ink', 'Цвет фигуры', TINCTURES)}{pick('field', 'Поле', TINCTURES)}{pick('division', 'Деление щита', DIVISIONS)}{pick('second', 'Второй цвет', TINCTURES)}
      <div className="flex flex-wrap gap-2">
        <Button id="arms-other" onClick={() => go(armsFor(Math.floor(Math.random() * 1e6), { sea: Math.random() < 0.3, river: Math.random() < 0.3, castle: Math.random() < 0.3, hills: Math.random() < 0.5 }))}>Другой герб</Button>
        <Button id="arms-own" onClick={() => go({})}>По номеру города</Button>
      </div>
      <Note>Герб висит на воротах, замке, ратуше и таможне. Его цвета носят флаги на башнях.</Note>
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
    { id: 'town', name: 'Город', icon: 'town', fields: <>
      <Select label="По образцу" id="town" note={town?.why} items={[['', 'Свой город'], ...TOWNS.map(t => [t.id, `${t.name}, ${t.when}`] as const)]} value={town?.id ?? ''} onPick={v => { const t = TOWNS.find(o => o.id === v); replace(t ? { ...t.brief, seed: brief.seed, ...(brief.works ? { works: true } : {}) } : { ...freed, pins: [] }) }} />
      <Population value={brief.population} low={300} high={200000} onMove={population => change({ population })} />
      <Segments label="Возраст" id="epochs" items={AGES} value={String(brief.epochs)} onPick={v => change({ epochs: Number(v) })} />
      <Select label="Точки роста" id="centres" items={[['', 'По месту'], ['1', 'Одна'], ...numbers(2, 3, 4, 5), ...(brief.nuclei ? [['own', 'Заданы поимённо'] as const] : [])]} value={brief.nuclei ? 'own' : String(brief.centres ?? '')} onPick={v => { if (v !== 'own') replace({ ...without(brief, 'nuclei', 'centres'), ...(v ? { centres: Number(v) } : {}) }) }} />
    </> },
    { id: 'land', name: 'Земля', icon: 'hill', fields: <>
      <Select label="Место" id="site" items={SITES} value={brief.site} onPick={v => replace({ ...freed, site: v as Brief['site'] })} />
      {dominant('sea', 'Море', SEAS)}{dominant('river', 'Река', RIVERS)}{dominant('relief', 'Рельеф', RELIEFS)}
      <Tick label="Горячие источники" value={land.springs} onPick={springs => replace({ ...without(brief, 'nuclei'), springs })} />
      <Rose label="Где море, куда течёт река" id="facing" value={brief.facing ?? ''} free={ANY} onPick={v => (v ? change({ facing: v as Side }) : replace(without(brief, 'facing')))} />
      <Note>Высоту холмов и горы за городом можно изменить потом, в 3D: «Природа», «Рельеф».</Note>
    </> },
    { id: 'streets', name: 'Улицы', icon: 'street', fields: <>
      <WeaveFields brief={brief} go={change} />
      <Select label="Въезды" items={[BY_SIZE, ...numbers(1, 2, 3, 4, 5, 6)]} value={String(brief.entries ?? '')} onPick={v => (v ? change({ entries: Number(v) }) : replace(without(brief, 'entries')))} />
    </> },
    { id: 'keep', name: 'Крепость', icon: 'keep', fields: <>
      <Segments label="Стены" id="walls" items={RINGS} value={brief.walls} onPick={v => change({ walls: v as Brief['walls'] })} />
      <Select label="Рвы" id="moats" items={[...bySize, ...MOATS]} value={brief.moats ?? usual} onPick={v => replace({ ...without(brief, 'moats'), ...(v ? { moats: v as Moats } : {}) })} />
      <Select label="За воротами" id="outskirts" items={[...bySize, ...OUTSKIRTS]} value={brief.outskirts ?? usual} onPick={v => replace({ ...without(brief, 'outskirts'), ...(v ? { outskirts: v as Outskirts } : {}) })} />
      <Tick label="Замок" value={brief.castle} onPick={castle => change({ castle })} />
      <Rose label="Замок с какой стороны" id="castle-side" value={pinned('castle')} free={ANY} onPick={v => pin('castle', v)} />
    </> },
    { id: 'arms', name: 'Герб', icon: 'arms', fields: <ArmsFields own={brief.arms ?? {}} go={to => replace({ ...without(brief, 'arms'), ...(Object.keys(to).length ? { arms: to } : {}) })} invent={invent} /> },
    { id: 'works', name: 'Постройки', icon: 'anchor', fields: <>
      <Tick label="Гавань" value={brief.harbour} onPick={harbour => change({ harbour })} />
      <Rose label="Гавань с какой стороны" id="harbour-side" value={pinned('harbour')} free={ANY} onPick={v => pin('harbour', v)} />
      <Tick label="Большие постройки" value={!!brief.works} onPick={v => replace({ ...without(brief, 'works'), ...(v ? { works: true } : {}) })} />
      <small className="text-xs text-muted">Монастырь появляется в городах от 5 000 жителей, а где есть монастырская слобода, от 3 000. В городах со стеной или замком от 4 000 жителей появляются казармы, от 9 000 арсенал, часто и рвы с мостами. У рыночной площади от 5 000 жителей стоит дом гильдии, от 6 000 крытый рынок, от 7 000 есть таможня, от 8 000 зернохранилище. На реке от 2 500 жителей работают мельницы. В приморских городах с гаванью от 6 000 жителей появляется набережная, от 10 000 верфь. За воротами от 3 000 жителей стоят постоялые дворы, от 4 500 лачуги бедняков, от 6 000 в стороне от города лепрозорий, от 7 000 каменоломня.</small>
    </> },
  ]
}

/** A draft keeps its land, so only the town on it can be changed here. */
export function draftPages({ brief: b }: Draft, invent: (wish: string) => void): Page[] {
  const high = Math.min(200000, Math.floor((((Math.PI * (1.4 * (b.ground ?? 300)) ** 2) / 1e4 / 0.119) ** (1 / 0.714)) / 100) * 100)
  return [
    { id: 'town', name: 'Город', icon: 'town', fields: <>
      <Population value={b.population} low={Math.min(300, b.population)} high={high} onSettle={population => alterTown({ population })} />
      <Segments label="Возраст" id="epochs" items={AGES} value={String(b.epochs)} onPick={v => alterTown({ epochs: Number(v) })} />
      <Note>Земля черновика закреплена. Рынки, гавани, холмы и реки меняются прямо на плане.</Note>
    </> },
    { id: 'streets', name: 'Улицы', icon: 'street', fields: <WeaveFields brief={b} go={alterTown} /> },
    { id: 'keep', name: 'Крепость', icon: 'keep', fields: <>
      <Segments label="Стены" id="walls" items={RINGS} value={b.walls} onPick={v => alterTown({ walls: v as Brief['walls'] })} />
      <Select label="Рвы" id="moats" items={MOATS} value={b.moats ?? 'none'} onPick={v => alterTown({ moats: v as Moats })} />
      <Select label="За воротами" id="outskirts" items={OUTSKIRTS} value={b.outskirts ?? 'none'} onPick={v => alterTown({ outskirts: v as Outskirts })} />
    </> },
    { id: 'arms', name: 'Герб', icon: 'arms', fields: <ArmsFields own={b.arms ?? {}} go={to => alterTown({ arms: to })} invent={invent} /> },
  ]
}
