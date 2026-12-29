import { many, tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { countEdits } from '../../core/edits.ts'
import { planHills } from '../../core/land.ts'
import { CHOICES, landRange, PRESETS, type LandShape, type StyleOptions } from '../../core/options.ts'
import { NO_STAIRS } from '../../core/stairs.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../../core/trades.ts'
import { drawn, LEVELS, levelOf, type Graphics } from '../graphics.ts'
import { Button, ButtonLink, cx, Note } from '../ui/controls.tsx'
import type { ICONS } from '../ui/icons.ts'
import { Rail, useKept } from '../ui/Rail.tsx'
import { Tongue } from '../ui/Tongue.tsx'
import { factor, metres, percent, Row, share } from '../ui/rows.tsx'
import { usePart } from '../ui/store.ts'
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
      <div role="group" aria-label={tr('Presets')} className="presets grid grid-cols-3 gap-1.5">
        {PRESETS.map(p => <button key={p.id} type="button" aria-pressed={p === preset} onClick={() => settings.preset(p)} className="grid content-start justify-items-center gap-1.25 rounded-md border border-line bg-raised px-0.75 pt-2 pb-1.75 text-[12.5px]/[1.15] hover:border-muted aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:inset-ring aria-pressed:inset-ring-accent"><Home {...p.options} />{p.title}</button>)}
      </div>
      <Note>{preset.hint}</Note>
      <div className="tools flex gap-1.5">
        <Button className="flex-1" title={tr('The same streets, other houses')} onClick={() => settings.shuffle()}>{tr('Shuffle')}</Button>
        <Button className="flex-1" title={tr('Back to the values of the preset')} onClick={() => settings.reset()}>{tr('Reset')}</Button>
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
      <Options of={GROUPS['Trades']!} />
      <div id="kinds" className="grid gap-3">
        <Note>{groups.length ? tr('Click to go to a building') : tr('The city has only dwellings')}</Note>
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
  const { settings, hand } = useCity(), { watch } = usePart(settings.state, s => s.city)
  return (
    <>
      <Options of={GROUPS['Walls and towers']!} />
      {watch.bridges && <Option c={{ kind: 'check', path: 'watch.bridges', label: tr('Drawbridges raised') }} />}
      {watch.chains && <Option c={{ kind: 'check', path: 'watch.chains', label: tr('Harbour chain raised') }} />}
      <Note>{tr('Click a wall in the city to move, change or remove it.')}</Note>
      <Button id="draw-wall" onClick={() => hand.draw('wall')}>{tr('Draw a wall')}</Button>
    </>
  )
}

function FencesPart() {
  const { hand } = useCity()
  return <><Options of={GROUPS['Fences']!} /><Note>{tr('Click a fence in the city to move, change or remove it.')}</Note><Button id="draw-fence" onClick={() => hand.draw('fence')}>{tr('Draw a fence')}</Button></>
}

function RoadsPart() {
  const { settings } = useCity(), { lanes, grounds, surfaces } = usePart(settings.state, s => s.city)
  return <><Options of={GROUPS['Roads']!} />{(grounds || surfaces) && <Option c={{ kind: 'check', path: 'roads.drawn', label: tr('Roads and squares paved as on the map') }} />}<Note>{tr('Click a road, a street or a square in the city to pave it on its own.')}</Note>{lanes && <Option c={{ kind: 'slider', path: 'roads.stairs', label: tr('Stairs on lanes steeper than'), step: 0.02, show: v => (v >= NO_STAIRS ? tr('none') : percent(v)) }} />}</>
}

function LandPart() {
  const { settings, page, hand } = useCity(), { citadel, planned } = usePart(settings.state, s => s.city), shape = usePart(settings.state, s => s.options.land.shape), plan = usePart(page, s => s.plan)
  const has = (...s: LandShape[]) => s.includes(shape)
  return (
    <>
      {planned && <div className="by-plan grid justify-items-start gap-2.25"><Note>{tr('The hills, rivers and coast of this city come from its plan.')}</Note>{plan && <ButtonLink href={plan}>{tr('Change on the plan')}</ButtonLink>}</div>}
      {/* The plan has drawn the hills of its town, so here only mountains around it are left to choose. A shape from an older file stays in sight. */}
      {planned && !has('hill', 'mesa', 'slope') ? <Option c={{ kind: 'few', path: 'land.shape', label: tr('Mountains beyond the city'), items: [['plain', tr('None'), 'flat'], ['foothill', tr('On one side'), 'peak'], ['valley', tr('On two sides'), 'valley']] }} /> : <Option c={{ kind: 'choice', path: 'land.shape', label: tr('Terrain'), items: CHOICES.land }} />}
      {!has('plain') && <Option c={{ kind: 'slider', path: 'land.height', label: tr('Height difference'), step: 5, show: metres, range: landRange(shape) }} />}
      {has('slope', 'foothill') && <Option c={{ kind: 'side', path: 'land.side', label: tr('Which side is higher'), free: ['auto', tr('Auto'), tr('Chosen for you')] }} />}
      {has('foothill', 'valley') && <Option c={share('land.snow', tr('Snow on the peaks'))} />}
      {citadel && <><Option c={{ kind: 'slider', path: 'land.castle', label: tr('Castle hill'), step: 1, show: metres }} /><Option c={share('land.steep', tr('Steepness of the castle hill'))} /></>}
      <Option c={planned ? { kind: 'slider', path: 'environment.relief', label: tr('Height of the plan’s hills'), step: 0.01, show: v => percent(planHills(v)) } : share('environment.relief', tr('Small hills'))} />
      {!citadel && <Note>{tr('This city has no citadel, so there is no castle hill either.')}</Note>}
      <Button id="mend-land" title={tr('Smooth, level, raise or lower the ground in one place')} onClick={() => hand.land()}>{tr('Shape the ground')}</Button>
    </>
  )
}

const signed = (v: number) => `${v > 0 ? '+' : ''}${metres(v)}`
function WaterPart() {
  const { settings } = useCity(), { sea, wet, flow } = usePart(settings.state, s => s.city)
  return (
    <>
      {flow && <Option c={factor('water.flow', tr('Current speed'))} />}
      {wet && <><Option c={factor('water.waves', tr('Waves'))} /><Option c={{ kind: 'slider', path: 'water.level', label: tr('Water level'), step: 0.05, show: signed }} /></>}
      {sea && <Option c={{ kind: 'slider', path: 'water.tide', label: tr('Tidal range'), step: 0.05, show: v => metres(Math.round(v * 200) / 100) }} />}
      <Note>{sea ? tr('High tide is at 4:00 and 16:00, low tide at 10:00 and 22:00.') : wet ? tr('Only cities by the sea have tides.') : tr('This city has neither a river nor a sea.')}</Note>
    </>
  )
}

function GraphicsPart() {
  const { settings } = useCity(), graphics = usePart(settings.state, s => s.graphics), level = levelOf(graphics)
  const rows = [...GRAPHICS, ...(drawn(graphics.grade) ? PEN : [])]
  return (
    <>
      <div role="group" aria-label={tr('Graphics quality')} className="presets grid grid-cols-3 gap-1.5">{LEVELS.map(l => <Button key={l.id} look="choice" className="px-0.5!" aria-pressed={l === level} onClick={() => settings.draw(l.graphics)}>{l.title}</Button>)}</div>
      <Note>{level?.hint ?? tr('Custom set of effects')}</Note>
      {rows.map(c => <Row key={c.path} c={c} value={graphics[c.path as keyof Graphics]} onSet={(path, v) => settings.draw({ [path]: v })} />)}
      <Note>{tr('Kept on this computer, not in the city file.')}</Note>
    </>
  )
}

interface Page { id: string; name: string; icon: keyof typeof ICONS; parts: readonly (readonly [title: string, body: ReactNode, id?: string])[] }
const plain = (group: string, title: string) => [title, <Options of={GROUPS[group]!} />] as const
const PAGES: readonly Page[] = [
  { id: 'style', name: tr('Style'), icon: 'style', parts: [[tr('Style'), <StylePart />], [tr('Fantasy'), <><Options of={GROUPS['Fantasy']!} /><Note>{tr('Goes over any style. Up to 30% mostly the colours change, up to 60% the houses and towers, and beyond that wonders appear. More fairy-tale objects turn up in the streets too.')}</Note></>]] },
  { id: 'houses', name: tr('Houses'), icon: 'house', parts: [plain('Walls', tr('Walls')), plain('Roofs', tr('Roofs')), plain('Facades', tr('Facades')), [tr('Trades'), <TradesPart />]] },
  { id: 'keep', name: tr('Fortress'), icon: 'keep', parts: [plain('Castle and temples', tr('Castle and temples')), [tr('Walls and towers'), <WallsPart />], [tr('Fences'), <FencesPart />]] },
  { id: 'streets', name: tr('Streets'), icon: 'street', parts: [[tr('Roads'), <RoadsPart />], [tr('Objects'), <ThingsPart />], [tr('Own models'), <OwnPart />, 'own']] },
  { id: 'nature', name: tr('Nature'), icon: 'tree', parts: [[tr('Terrain##section'), <LandPart />], [tr('Water'), <WaterPart />], plain('Greenery', tr('Greenery'))] },
  { id: 'sky', name: tr('Sky'), icon: 'sky', parts: [plain('Weather', tr('Weather')), plain('Night', tr('Night'))] },
  { id: 'graphics', name: tr('Graphics'), icon: 'screen', parts: [[tr('Graphics'), <GraphicsPart />, 'graphics']] },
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
  const { settings, act } = useCity(), { houses, districts, places, streets, site, swaps, halls, squares, ways } = countEdits(usePart(settings.state, s => s.edits)), fixes = (n: number) => many(n, '{0} edit|{0} edits')
  const all = [
    houses + halls ? many(houses + halls, '{0} building|{0} buildings') : '', districts ? many(districts, '{0} district|{0} districts') : '', squares ? many(squares, '{0} square|{0} squares') : '', ways ? many(ways, '{0} road|{0} roads') : '', places ? many(places, 'objects in {0} place|objects in {0} places') : '',
    streets ? tr('streets: {0}', fixes(streets)) : '', site ? tr('site: {0}', fixes(site)) : '', swaps ? tr('replaced objects: {0}', swaps) : '',
  ].filter(Boolean)
  return <div hidden={!all.length} className="edit-line flex items-center justify-between gap-2.5 border-t border-line px-4 py-2.5"><span>{tr('Changed:')} {all.join(', ')}</span><Button id="drop-edits" className="flex-none" onClick={act.dropEdits}>{tr('Reset edits')}</Button></div>
}

export const useSettingsPage = () => useKept('panel', PAGES, innerWidth < 720 ? null : 'style')

/** The settings of the city, one page at a time, with a strip of icons beside them and the language over them. */
export function Panel({ at, go, className }: { at: string | null; go: (id: string | null) => void; className?: string }) {
  const { act } = useCity(), root = useRef<HTMLElement>(null)
  useEffect(() => { const size = new ResizeObserver(() => act.resized(root.current!.offsetWidth)); size.observe(root.current!); return () => size.disconnect() }, [act])
  return (
    <aside ref={root} id="panel" aria-label={tr('Look of the city')} className={cx('flex min-h-0 rounded-xl border border-line bg-ink/94 max-md:max-h-[46vh] max-md:w-full md:flex-col', at ? 'w-full flex-col' : 'closed max-md:items-center', className)}>
      <div className={cx('flex-none', at ? 'border-b border-line p-2' : 'p-1.5 max-md:pr-0 md:pb-0')}><Tongue short={!at} className="max-md:min-h-11.5" /></div>
      <div className="flex min-h-0 min-w-0 flex-auto max-md:flex-col">
        <div id="panel-body" hidden={!at} className="flex min-h-0 min-w-0 flex-1 flex-col pt-3.5">{PAGES.map(p => <PageView key={p.id} page={p} hidden={p.id !== at} />)}<EditLine /></div>
        <div className={cx('rail max-md:flex-none md:overflow-y-auto border-line [scrollbar-width:none]', at && 'max-md:border-t md:border-l')}><Rail label={tr('Sections')} stops={PAGES} open={at} onOpen={go} /></div>
      </div>
    </aside>
  )
}
