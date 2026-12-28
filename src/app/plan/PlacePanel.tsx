import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GREENS, type GreenKind } from '../../core/city.ts'
import { formOf, HALL_FORMS, type HallForm } from '../../core/halls.ts'
import { footOf, type Model } from '../../core/models.ts'
import { WARDS, WARD_TITLES, type Ward } from '../../core/wards.ts'
import { AVENUE, BRIDGE, CANAL, FABRIC, HALL, HILL, ISLE, MOLE, STREAM, STREET } from '../../plan/brief.ts'
import type { Change, PlaceKind } from '../../plan/edit.ts'
import type { Shown } from '../plans.worker.ts'
import { Button, Note, Segments, Select, Slider, TextField, Tick, type Segment } from '../ui/controls.tsx'
import { useStore } from '../ui/store.ts'
import { districtOf, type Editor } from './editor.ts'
import { DRAWN } from './tools.ts'

type Place = Shown['places'][number]
type Range = readonly [number, number]
const STAGES: readonly Segment[] = [['1', 'Первая эпоха', 'one'], ['2', 'Вторая эпоха', 'two'], ['3', 'Третья эпоха', 'three']]
/** What is worth knowing about a kind of place. */
const NOTES: Partial<Record<PlaceKind, string>> = {
  outline: 'Пока граница есть, город занимает землю внутри неё, а население на площадь не влияет.',
  square: 'За метку площадь двигается целиком, вместе со зданиями на ней и рынком.',
  green: 'За метку двигается целиком, вместе с прудами и зданиями внутри.',
  pond: 'За метку пруд двигается целиком.',
  marsh: 'За метку болото двигается целиком. Город, площади и парки остаются сухими, главные дороги идут через болото по дамбе.',
  wharf: 'Причалы стоят вдоль берега, где есть место. Гавань, мосты и пристани парома они обходят.',
  embankment: 'Стенка идёт по самому берегу. Она прерывается у городской стены, верфи и волнолома.',
  dock: 'Нужен ровный берег 46 на 40 м и открытая вода перед ним.',
  mill: 'Нужен пологий берег 16 м у реки или канала шире 7 м.',
  quarry: 'Нужна сухая свободная земля 78 на 62 м. Выезд смотрит вниз по склону или к городу.',
  chain: 'Конец у форта или у головы волнолома держится за них, в других местах встаёт башня.',
  mole: 'Маяк стоит на конце, который дальше от берега.',
  isle: 'Всё, что стоит на острове, двигается вместе с ним.',
  bridge: 'Мост встаёт на ближайшую реку или пролив у острова. После первой правки мостов дороги переходят воду только по ним.',
}
const WIDTHS: Partial<Record<PlaceKind, Range>> = { street: STREET, avenue: AVENUE, bridge: BRIDGE, canal: CANAL, mole: MOLE }

/** Own models that are buildings, from the library of this computer. */
let buildings: Promise<Model[]> | null = null
const ownBuildings = () => (buildings ??= fetch('/api/models').then(async r => ((await r.json()) as { models: Model[] }).models.filter(m => m.sort === 'building' && !m.floats)).catch(() => { buildings = null; return [] }))

/** A slider that moves by times and not by metres. */
function Measure({ label, value, range: [min, max], say, onSettle }: { label: string; value: number; range: Range; say: (v: number) => string; onSettle: (v: number) => unknown }) {
  const read = (at: number) => { const v = Math.exp(at); return v < 1 ? Math.round(v * 100) / 100 : v < 5 ? Math.round(v * 10) / 10 : Math.round(v) }
  return <Slider label={label} range={[Math.log(min), Math.log(max)]} step={0.01} value={Math.log(value)} say={(at, moved) => say(moved ? read(at) : value)} onSettle={at => onSettle(Math.max(min, Math.min(max, read(at))))} />
}

/** A building: its model, or a size of its own, and the way it looks. */
function HallFields({ place: p, turned, set }: { place: Place; /** It was turned by hand. */ turned: boolean; set: (to: Change) => unknown }) {
  const [own, setOwn] = useState<Model[] | null>(null), [deep, wide] = p.size!
  useEffect(() => { let here = true; void ownBuildings().then(l => { if (here) setOwn(l) }); return () => { here = false } }, [])
  const guess = HALL_FORMS.find(([k]) => k === formOf({ name: p.name, size: p.size! }, Number(p.key.split(':')[1])))![1].toLowerCase(), missing = p.model && own && !own.some(m => m.id === p.model)
  const size = (label: string, value: number, to: (v: number) => Change) => <Slider label={label} range={HALL} step={1} value={Math.round(value)} say={v => `${v} м`} onSettle={v => set(to(v))} />
  return (
    <>
      <TextField label="Название" value={p.name} maxLength={60} needed onSettle={name => set({ name })} />
      <Select label="Вид" id="hall-model" value={p.model ?? `form:${p.form ?? ''}`} items={p.model && (!own || missing) ? [[p.model, missing ? `${p.model}, нет в библиотеке` : p.model]] : []}
        groups={[{ title: 'Готовый вид', items: [['form:', `Само по названию: ${guess}`], ...HALL_FORMS.map(([k, t]) => [`form:${k}`, t] as const)] }, ...(own?.length ? [{ title: 'Свои модели', items: own.map(m => [m.id, m.title] as const) }] : [])]}
        onPick={v => { const m = own?.find(o => o.id === v); return set(m ? { model: m.id, size: footOf(m), name: m.title } : { model: null, form: (v.slice(5) || null) as HallForm | null }) }} />
      {!p.model && <>{size('Глубина', deep, v => ({ size: [v, wide] }))}{size('Ширина', wide, v => ({ size: [deep, v] }))}</>}
      <Slider label="Поворот" range={[0, 359]} step={1} value={Math.round(p.turn!)} say={v => `${v}°`} onSettle={turn => set({ turn })} />
      {turned ? <Button id="hall-front" className="justify-self-start" onClick={() => set({ turn: null })}>Повернуть само</Button> : <Note>Здание само смотрит на площадь или на ближайшую главную улицу.</Note>}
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
      <h3 className="font-semibold">Район {id}</h3>
      <TextField label="Название" id="district-name" value={d.name} maxLength={40} title="Пустое поле вернёт имя, которое дал город" onSettle={name => set({ name })} />
      <Select label="Характер" id="district-ward" items={[['', d.chosen ? 'По месту' : `По месту: ${WARD_TITLES[d.ward].toLowerCase()}`], ...WARDS]} value={d.chosen ? d.ward : ''} onPick={v => set({ ward: v ? (v as Ward) : null })} />
      <Slider label="Плотность района" id="district-density" range={[FABRIC.density[0] * 100, FABRIC.density[1] * 100]} step={5} value={Math.round((d.density ?? settled.density ?? 1) * 100)} say={(v, moved) => (moved || d.density !== null ? `${v}%` : `${v}%, как в городе`)} onSettle={v => set({ density: v / 100 })} />
      <Note>Своя плотность не меняется вместе с общей.</Note>
      {d.density !== null && <Button id="as-town" className="justify-self-start" onClick={() => set({ density: null })}>Как в городе</Button>}
    </>
  )
}

function PlaceFields({ editor, place: p }: { editor: Editor; place: Place }) {
  const { settled, view } = editor.shown, set = (to: Change) => editor.run({ do: 'set', key: p.key, to }, p.key), index = Number(p.key.split(':')[1]), { kind } = p, metres = (v: number) => `${v} м`, notes: ReactNode[] = []
  const note = (text: string | undefined) => { if (text) notes.push(<Note key={text}>{text}</Note>) }
  if (kind === 'ferry') note(`Тяните концы парома вдоль берегов. К обеим пристаням придут дороги.${p.removable ? '' : ' Другого пути за воду нет, поэтому его можно только передвинуть.'}`)
  else if (p.line) note(`Тяните точки ${kind === 'river' ? 'русла' : DRAWN[kind]!.of}. Малые точки между ними добавляют новый изгиб.`)
  note(NOTES[kind])
  if (p.key === 'market') note('Главный рынок можно передвинуть, но не удалить.')
  return (
    <>
      <h3 className="font-semibold">{p.name}</h3>
      {p.green && <TextField label="Название" value={settled.greens?.[index]?.name ?? ''} maxLength={40} placeholder={p.name} onSettle={name => set({ name })} />}
      {p.green && <Segments label="Что здесь" id="green-kind" items={GREENS.map(([k, t]) => [k, t, ({ park: 'park', meadow: 'meadow', cemetery: 'grave' } as const)[k]])} value={p.green} onPick={v => set({ green: v as GreenKind })} />}
      {kind === 'bridge' && <TextField label="Название" id="bridge-name" value={settled.bridges?.[index]?.name ?? ''} maxLength={60} placeholder={p.name} onSettle={name => set({ name })} />}
      {(kind === 'market' || p.key.startsWith('nucleus')) && <TextField label="Название" value={p.name} maxLength={40} needed onSettle={name => set({ name })} />}
      {p.stage !== undefined && settled.epochs > 1 && <Segments label="Когда появилось" id="stage" items={STAGES.slice(0, settled.epochs)} value={String(p.stage)} onPick={v => set({ stage: Number(v) })} />}
      {p.share !== undefined && <Measure label="Вес рядом с главным рынком" value={p.share} range={[0.05, 3]} say={v => `${Math.round(v * 100)}%`} onSettle={share => set({ share })} />}
      {p.open !== undefined && settled.walls !== 'none' && <Tick label="Без своей стены, если стоит отдельно" value={p.open} onPick={open => set({ open })} />}
      {p.height !== undefined && <Measure label="Высота" value={p.height} range={HILL.height} say={metres} onSettle={height => set({ height })} />}
      {p.radius !== undefined && <Measure label="Радиус" value={p.radius} range={[kind === 'isle' ? ISLE[0] : HILL.radius[0], Math.max(p.radius, Math.min(HILL.radius[1], Math.round(view)))]} say={metres} onSettle={radius => set({ radius })} />}
      {p.width !== undefined && <Measure label="Ширина" value={p.width} range={WIDTHS[kind] ?? [STREAM[0], Math.max(p.width, Math.min(STREAM[1], Math.round(view * 0.5)))]} say={metres} onSettle={width => set({ width })} />}
      {kind === 'hall' && <HallFields place={p} turned={settled.halls?.[index]?.turn !== undefined} set={set} />}
      {notes}
      {p.removable && <Button id="remove" className="justify-self-start" onClick={() => editor.remove(p.key)}>Удалить</Button>}
    </>
  )
}

/** Controls of the selected place or district. */
export function PlacePanel({ editor }: { editor: Editor }) {
  const { selected } = useStore(editor.state), root = useRef<HTMLElement>(null), id = districtOf(selected), place = editor.shown.places.find(p => p.key === selected)
  // After an edit the focus goes on where it was; the handles of places take care of themselves.
  useEffect(() => { if (editor.focus && districtOf(editor.state.now.selected)) root.current!.querySelector('input')?.focus({ preventScroll: true }) }, [editor])
  return (
    <section ref={root} className="place grid w-full gap-2.5 border-b border-line pb-3.5">
      {id ? <DistrictFields key={id} editor={editor} id={id} /> : place ? <PlaceFields key={place.key} editor={editor} place={place} /> : <Note>Метки на плане можно перетаскивать. Нажмите на метку, чтобы изменить её или удалить. Щелчок по району открывает его характер и плотность.</Note>}
    </section>
  )
}
