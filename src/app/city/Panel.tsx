import { useEffect, useRef, useState, type ReactNode } from 'react'
import { countEdits } from '../../core/edits.ts'
import { planHills } from '../../core/land.ts'
import { CHOICES, landRange, PRESETS, type LandShape, type StyleOptions } from '../../core/options.ts'
import { NO_STAIRS } from '../../core/stairs.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../../core/trades.ts'
import { plural } from '../../core/words.ts'
import { drawn, LEVELS, levelOf, type Graphics } from '../graphics.ts'
import { Button, ButtonLink, cx, Note } from '../ui/controls.tsx'
import type { ICONS } from '../ui/icons.ts'
import { Rail, useKept } from '../ui/Rail.tsx'
import { factor, metres, percent, Row, share } from '../ui/rows.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { GRAPHICS, GROUPS, PEN } from './controls.ts'
import { useCity } from './host.ts'
import { Option, Options } from './Option.tsx'
import { OwnPart } from './OwnPart.tsx'
import { ThingsPart } from './Things.tsx'

/** A small house in the colours and with the roof of a style. */
function Home({ buildings: b }: StyleOptions) {
  const wall = b.brick > 0.5 ? b.brickColours[0]! : b.wallColours[0]!, roof = b.roofColours[0]!, flat = b.roofs.flat > 0.5
  const top = flat ? <><path d="M6 10h24v2.500H6z" fill={wall} />{b.domes > 0.15 && <path d="M12 10a6 6 0 0 1 12 0z" fill={roof} />}</>
    : b.corners > 0.3 ? <path d="M1 13q9-1.500 13-9h8q4 7.500 13 9l-2 1.500H3z" fill={roof} />
    : b.gables === 'stepped' ? <><path d="M7 13V10h3V7h3V4h3V2h4v2h3v3h3v3h3v3z" fill={wall} /><path d="M27 7l6 6h-4v-3h-2z" fill={roof} /></>
    : <path d={`M3 14L18 ${b.roofPitch > 45 ? 1 : b.roofPitch > 30 ? 4 : 7}L33 14z`} fill={roof} />
  return <svg viewBox="0 0 36 26" aria-hidden="true" className="h-7.25 w-10"><path d={`M7 ${flat ? 11 : 13}h22V25H7z`} fill={wall} />{top}<path d="M16 25v-6h4v6z" fill="#3b332c" /></svg>
}

function StylePart() {
  const { settings } = useCity(), preset = usePart(settings.state, s => s.preset)
  return (
    <>
      <div role="group" aria-label="Пресеты" className="presets grid grid-cols-3 gap-1.5">
        {PRESETS.map(p => <button key={p.id} type="button" aria-pressed={p === preset} onClick={() => settings.preset(p)} className="grid content-start justify-items-center gap-1.25 rounded-md border border-line bg-raised px-0.75 pt-2 pb-1.75 text-[12.5px]/[1.15] hover:border-muted aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:inset-ring aria-pressed:inset-ring-accent"><Home {...p.options} />{p.title}</button>)}
      </div>
      <Note>{preset.hint}</Note>
      <div className="tools flex gap-1.5">
        <Button className="flex-1" title="Те же улицы, другие дома" onClick={() => settings.shuffle()}>Перемешать</Button>
        <Button className="flex-1" title="Вернуть значения пресета" onClick={() => settings.reset()}>Сбросить</Button>
      </div>
    </>
  )
}

/** Trades with the list of all special buildings, which leads to them. */
function TradesPart() {
  const { settings, act } = useCity(), kinds = usePart(settings.state, s => s.kinds)
  const groups = (['workshop', 'shop', 'civic', 'landmark'] as KindGroup[]).map(g => ({ g, list: (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].group === g && kinds.get(k)) })).filter(x => x.list.length)
  return (
    <>
      <Options of={GROUPS['Заведения']!} />
      <div id="kinds" className="grid gap-3">
        <Note>{groups.length ? 'Нажмите, чтобы перейти к зданию' : 'В городе только жилые дома'}</Note>
        {groups.map(({ g, list }) => (
          <section key={g}>
            <h3 className="mb-1.5 font-semibold">{GROUP_TITLES[g]}</h3>
            <div className="flex flex-wrap gap-1.25">{list.map(k => <Button key={k} size="small" data-kind={k} onClick={() => act.find(k)}>{KINDS[k].title}<span className="ml-1.75 text-muted tabular-nums">{kinds.get(k)}</span></Button>)}</div>
          </section>
        ))}
      </div>
    </>
  )
}

function WallsPart() {
  const { settings } = useCity(), { watch } = usePart(settings.state, s => s.city)
  return (
    <>
      <Options of={GROUPS['Стены и башни']!} />
      {watch.bridges && <Option c={{ kind: 'check', path: 'watch.bridges', label: 'Подъёмные мосты подняты' }} />}
      {watch.chains && <Option c={{ kind: 'check', path: 'watch.chains', label: 'Цепь у входа в гавань поднята' }} />}
    </>
  )
}

function RoadsPart() {
  const { settings } = useCity(), { lanes } = usePart(settings.state, s => s.city)
  return <><Options of={GROUPS['Дороги']!} />{lanes && <Option c={{ kind: 'slider', path: 'roads.stairs', label: 'Лестницы на улочках круче', step: 0.02, show: v => (v >= NO_STAIRS ? 'нет' : percent(v)) }} />}</>
}

function LandPart() {
  const { settings, page, hand } = useCity(), { citadel, planned } = usePart(settings.state, s => s.city), shape = usePart(settings.state, s => s.options.land.shape), plan = usePart(page, s => s.plan)
  const has = (...s: LandShape[]) => s.includes(shape)
  return (
    <>
      {planned && <div className="by-plan grid justify-items-start gap-2.25"><Note>Холмы, реки и берег этого города заданы его планом.</Note>{plan && <ButtonLink href={plan}>Изменить на плане</ButtonLink>}</div>}
      {/* The plan has drawn the hills of its town, so here only mountains around it are left to choose. A shape from an older file stays in sight. */}
      {planned && !has('hill', 'mesa', 'slope') ? <Option c={{ kind: 'few', path: 'land.shape', label: 'Горы за городом', items: [['plain', 'Нет', 'flat'], ['foothill', 'С одной стороны', 'peak'], ['valley', 'С двух сторон', 'valley']] }} /> : <Option c={{ kind: 'choice', path: 'land.shape', label: 'Местность', items: CHOICES.land }} />}
      {!has('plain') && <Option c={{ kind: 'slider', path: 'land.height', label: 'Перепад высоты', step: 5, show: metres, range: landRange(shape) }} />}
      {has('slope', 'foothill') && <Option c={{ kind: 'side', path: 'land.side', label: 'С какой стороны выше', free: ['auto', 'Авто', 'Выберется сама'] }} />}
      {has('foothill', 'valley') && <Option c={share('land.snow', 'Снег на вершинах')} />}
      {citadel && <><Option c={{ kind: 'slider', path: 'land.castle', label: 'Холм под замком', step: 1, show: metres }} /><Option c={share('land.steep', 'Крутизна замкового холма')} /></>}
      <Option c={planned ? { kind: 'slider', path: 'environment.relief', label: 'Высота холмов плана', step: 0.01, show: v => percent(planHills(v)) } : share('environment.relief', 'Мелкие холмы')} />
      {!citadel && <Note>В этом городе нет цитадели, поэтому холма под замком тоже нет.</Note>}
      <Button id="mend-land" title="Разгладить, выровнять, поднять или опустить землю в одном месте" onClick={() => hand.land()}>Поправить участок</Button>
    </>
  )
}

const signed = (v: number) => `${v > 0 ? '+' : ''}${metres(v)}`
function WaterPart() {
  const { settings } = useCity(), { sea, wet, flow } = usePart(settings.state, s => s.city)
  return (
    <>
      {flow && <Option c={factor('water.flow', 'Скорость течения')} />}
      {wet && <><Option c={factor('water.waves', 'Волны')} /><Option c={{ kind: 'slider', path: 'water.level', label: 'Уровень воды', step: 0.05, show: signed }} /></>}
      {sea && <Option c={{ kind: 'slider', path: 'water.tide', label: 'Размах прилива', step: 0.05, show: v => metres(Math.round(v * 200) / 100) }} />}
      <Note>{sea ? 'Прилив самый высокий в 4 и 16 часов, отлив в 10 и 22.' : wet ? 'Приливы бывают только в городах у моря.' : 'В этом городе нет ни реки, ни моря.'}</Note>
    </>
  )
}

function GraphicsPart() {
  const { settings } = useCity(), graphics = usePart(settings.state, s => s.graphics), level = levelOf(graphics)
  const rows = [...GRAPHICS, ...(drawn(graphics.grade) ? PEN : [])]
  return (
    <>
      <div role="group" aria-label="Качество графики" className="presets grid grid-cols-3 gap-1.5">{LEVELS.map(l => <Button key={l.id} look="choice" className="px-0.5!" aria-pressed={l === level} onClick={() => settings.draw(l.graphics)}>{l.title}</Button>)}</div>
      <Note>{level?.hint ?? 'Свой набор эффектов'}</Note>
      {rows.map(c => <Row key={c.path} c={c} value={graphics[c.path as keyof Graphics]} onSet={(path, v) => settings.draw({ [path]: v })} />)}
      <Note>Хранится на этом компьютере, а не в файле города.</Note>
    </>
  )
}

interface Page { id: string; name: string; icon: keyof typeof ICONS; parts: readonly (readonly [title: string, body: ReactNode, id?: string])[] }
const plain = (title: string) => [title, <Options of={GROUPS[title]!} />] as const
const PAGES: readonly Page[] = [
  { id: 'style', name: 'Стиль', icon: 'style', parts: [['Стиль', <StylePart />], ['Фэнтези', <><Options of={GROUPS['Фэнтези']!} /><Note>Накладывается на любой стиль. До 30% меняются в основном цвета, до 60% дома и башни, дальше появляются чудеса. Сказочных предметов на улицах тоже становится больше.</Note></>]] },
  { id: 'houses', name: 'Дома', icon: 'house', parts: [plain('Стены'), plain('Крыши'), plain('Фасады'), ['Заведения', <TradesPart />]] },
  { id: 'keep', name: 'Крепость', icon: 'keep', parts: [plain('Замок и храмы'), ['Стены и башни', <WallsPart />]] },
  { id: 'streets', name: 'Улицы', icon: 'street', parts: [['Дороги', <RoadsPart />], ['Предметы', <ThingsPart />], ['Свои модели', <OwnPart />, 'own']] },
  { id: 'nature', name: 'Природа', icon: 'tree', parts: [['Рельеф', <LandPart />], ['Вода', <WaterPart />], plain('Зелень')] },
  { id: 'sky', name: 'Небо', icon: 'sky', parts: [plain('Погода'), plain('Ночь')] },
  { id: 'graphics', name: 'Графика', icon: 'screen', parts: [['Графика', <GraphicsPart />, 'graphics']] },
]

/** A page with a tab for each of its parts. */
function PageView({ page: { name, parts }, hidden }: { page: Page; hidden: boolean }) {
  const [at, setAt] = useState(0), body = useRef<HTMLDivElement>(null)
  return (
    <section hidden={hidden} className="page flex min-h-0 flex-1 flex-col gap-3">
      <h2 className="px-4 font-display text-xl/[1.2]">{name}</h2>
      {parts.length > 1 && <div role="group" aria-label={name} className="chips flex flex-wrap gap-1.25 px-4">{parts.map(([title], i) => <Button key={title} look="chip" size="pill" aria-pressed={i === at} onClick={() => { setAt(i); body.current!.scrollTop = 0 }}>{title}</Button>)}</div>}
      <div ref={body} className="page-body min-h-0 flex-1 overflow-y-auto px-4 pt-0.5 pb-4 [scrollbar-width:thin]">
        {parts.map(([title, content, id], i) => <div key={title} id={id} data-part={title} hidden={i !== at} className="part grid grid-cols-[minmax(0,1fr)] gap-3">{content}</div>)}
      </div>
    </section>
  )
}

/** Tells what was changed by hand, and takes it all back. */
function EditLine() {
  const { settings, act } = useCity(), { houses, districts, places, streets, site, swaps, halls } = countEdits(usePart(settings.state, s => s.edits)), fixes = (n: number) => plural(n, 'правка', 'правки', 'правок')
  const all = [
    houses + halls ? plural(houses + halls, 'здание', 'здания', 'зданий') : '', districts ? plural(districts, 'квартал', 'квартала', 'кварталов') : '', places ? `предметы в ${plural(places, 'месте', 'местах', 'местах')}` : '',
    streets ? `улицы: ${fixes(streets)}` : '', site ? `место: ${fixes(site)}` : '', swaps ? `замены предметов: ${swaps}` : '',
  ].filter(Boolean)
  return <div hidden={!all.length} className="edit-line flex items-center justify-between gap-2.5 border-t border-line px-4 py-2.5"><span>Изменено: {all.join(', ')}</span><Button id="drop-edits" className="flex-none" onClick={act.dropEdits}>Сбросить правки</Button></div>
}

/** The settings of the city, one page at a time, with a strip of icons beside them. `low` leaves room for the strip of Claude below. */
export function Panel({ low }: { low: boolean }) {
  const { page, act } = useCity(), { mode } = useStore(page), [at, go] = useKept('panel', PAGES, innerWidth < 720 ? null : 'style'), root = useRef<HTMLElement>(null)
  useEffect(() => { const size = new ResizeObserver(() => act.resized(root.current!.offsetWidth)); size.observe(root.current!); return () => size.disconnect() }, [act])
  return (
    <aside ref={root} id="panel" aria-label="Вид города" hidden={mode !== 'city'}
      className={cx('fixed top-4 right-4 flex rounded-xl border border-line bg-ink/94 max-md:inset-x-2.5 max-md:top-auto max-md:bottom-54 max-md:max-h-[46vh] max-md:w-auto max-md:flex-col', low ? 'max-h-[calc(100vh-104px)]' : 'max-h-[calc(100vh-32px)]', at ? 'w-96' : 'closed')}>
      <div id="panel-body" hidden={!at} className="flex min-h-0 min-w-0 flex-1 flex-col pt-3.5">{PAGES.map(p => <PageView key={p.id} page={p} hidden={p.id !== at} />)}<EditLine /></div>
      <div className={cx('rail max-md:flex-none md:overflow-y-auto border-line [scrollbar-width:none]', at && 'max-md:border-t md:border-l')}><Rail label="Разделы" stops={PAGES} open={at} onOpen={go} /></div>
    </aside>
  )
}
