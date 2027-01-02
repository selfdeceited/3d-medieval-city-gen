import { many, tr } from '../../core/lang.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { alike } from '../../core/alike.ts'
import { countEdits } from '../../core/edits.ts'
import { PRESETS, type StyleOptions } from '../../core/options.ts'
import { readOption } from '../../core/restyle.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../../core/trades.ts'
import { drawn, LEVELS, levelOf, type Graphics } from '../graphics.ts'
import { Button, ButtonLink, cx, Note } from '../ui/controls.tsx'
import { Rail, useKept } from '../ui/Rail.tsx'
import { Row } from '../ui/rows.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { GRAPHICS, PEN } from './controls.ts'
import { FindField, FoundList } from './Find.tsx'
import { useCity } from './host.ts'
import { Options } from './Option.tsx'
import { OwnPart } from './OwnPart.tsx'
import { controlsOf, isMain, PAGES, type Page, type PartId } from './sections.ts'
import { ThingsPart } from './Things.tsx'

/** A small house in the colours and with the roof of a style. */
function Home({ buildings: b, landmarks }: StyleOptions) {
  const wall = b.brick > 0.5 ? b.brickColours[0]! : b.wallColours[0]!, roof = b.roofColours[0]!, flat = b.roofs.flat > 0.5
  const top = flat ? <><path d="M6 10h24v2.500H6z" fill={wall} />{b.domes > 0.15 && <path d="M12 10a6 6 0 0 1 12 0z" fill={roof} />}</>
    : b.corners > 0.3 ? <path d="M1 13q9-1.500 13-9h8q4 7.500 13 9l-2 1.500H3z" fill={roof} />
    : b.gables === 'stepped' ? <><path d="M7 13V10h3V7h3V4h3V2h4v2h3v3h3v3h3v3z" fill={wall} /><path d="M27 7l6 6h-4v-3h-2z" fill={roof} /></>
    : <path d={`M3 14L18 ${b.roofPitch > 45 ? 1 : b.roofPitch > 30 ? 4 : 7}L33 14z`} fill={roof} />
  if (landmarks.temple === 'pyramid') return <svg viewBox="0 0 36 26" aria-hidden="true" className="h-7.25 w-10"><path d="M3 25v-4h3.500v-4H10v-4h3V7h10v6h3v4h3.500v4H33v4z" fill={wall} /><path d="M12.500 4.500h11V7h-11zM6.500 17h6v1.500h-6zM23.500 17h6v1.500h-6z" fill={landmarks.roofColour} /><path d="M15.500 13h5V25h-5z" fill="#c9bb98" /><path d="M16.500 9h3v4h-3z" fill="#3b332c" /></svg>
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

/** The settings of a part: the main ones, and the rest folded below them. */
const UNFOLDED = new Set<PartId>()
function Settings({ of }: { of: PartId }) {
  const { settings } = useCity(), now = useStore(settings.state), all = controlsOf(of, now), rare = all.filter(c => !isMain(of, c.path)), [open, setOpen] = useState(UNFOLDED.has(of))
  const own = rare.filter(c => JSON.stringify(readOption(now.options, c.path)) !== JSON.stringify(readOption(now.preset.options, c.path))).length
  return (
    <>
      <Options of={all.filter(c => isMain(of, c.path))} />
      {rare.length > 0 && (
        <details open={open} className="more order-last border-t border-line" onToggle={e => { const on = e.currentTarget.open; setOpen(on); if (on) UNFOLDED.add(of); else UNFOLDED.delete(of) }}>
          <summary className="py-2.5 font-semibold">{tr('All settings')}<span className="float-right font-normal text-muted">{own ? <span className="text-accent">{tr('{0} changed', own)}</span> : tr('{0} more', rare.length)}</span></summary>
          <div className="grid gap-3 pt-0.5 pb-1"><Options of={rare} /></div>
        </details>
      )}
    </>
  )
}

/** Trades with the list of all special buildings, which leads to them. */
function TradesPart() {
  const { settings, act } = useCity(), kinds = usePart(settings.state, s => s.kinds)
  const groups = (['workshop', 'shop', 'civic', 'landmark'] as KindGroup[]).map(g => ({ g, list: (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].group === g && kinds.get(k)) })).filter(x => x.list.length)
  return (
    <>
      <Settings of="trades" />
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
  const { hand } = useCity()
  return <><Settings of="ramparts" /><Note>{tr('Click a wall in the city to move, change or remove it.')}</Note><Button id="draw-wall" onClick={() => hand.draw('wall')}>{tr('Draw a wall')}</Button></>
}

function BridgesPart() {
  const { settings } = useCity(), some = usePart(settings.state, s => s.city.bridges.some(b => b.kind !== 'draw'))
  return some ? <><Settings of="bridges" /><Note>{tr('Click a bridge in the city to choose what this one is.')}</Note></> : <Note>{tr('This city has no bridges.')}</Note>
}

function FencesPart() {
  const { hand } = useCity()
  return <><Settings of="fences" /><Note>{tr('Click a fence in the city to move, change or remove it.')}</Note><Button id="draw-fence" onClick={() => hand.draw('fence')}>{tr('Draw a fence')}</Button></>
}

const RoadsPart = () => <><Settings of="roads" /><Note>{tr('Click a road, a street or a square in the city to pave it on its own.')}</Note></>

function LandPart() {
  const { settings, page, hand } = useCity(), { citadel, planned } = usePart(settings.state, s => s.city), plan = usePart(page, s => s.plan)
  return (
    <>
      {planned && <div className="by-plan grid justify-items-start gap-2.25"><Note>{tr('The hills, rivers and coast of this city come from its plan.')}</Note>{plan && <ButtonLink href={plan}>{tr('Change on the plan')}</ButtonLink>}</div>}
      <Settings of="land" />
      {!citadel && <Note>{tr('This city has no citadel, so there is no castle hill either.')}</Note>}
      <Button id="mend-land" title={tr('Smooth, level, raise or lower the ground in one place')} onClick={() => hand.land()}>{tr('Shape the ground')}</Button>
    </>
  )
}

function WaterPart() {
  const { settings } = useCity(), { sea, wet } = usePart(settings.state, s => s.city)
  return <><Settings of="water" /><Note>{sea ? tr('High tide is at 4:00 and 16:00, low tide at 10:00 and 22:00.') : wet ? tr('Only cities by the sea have tides.') : tr('This city has neither a river nor a sea.')}</Note></>
}

export function GraphicsPart() {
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

const BODIES: Partial<Record<PartId, ReactNode>> = {
  style: <StylePart />, trades: <TradesPart />, ramparts: <WallsPart />, fences: <FencesPart />, bridges: <BridgesPart />, roads: <RoadsPart />, things: <ThingsPart />, own: <OwnPart />, land: <LandPart />, water: <WaterPart />,
  ruins: <><Settings of="ruins" /><Note>{tr('Ruins lie together, churches and the castle fall last. One building or one district can be set on its own: click it in the city.')}</Note></>,
  fantasy: <><Settings of="fantasy" /><Note>{tr('Goes over any style. Up to 30% mostly the colours change, up to 60% the houses and towers, and beyond that wonders appear. More fairy-tale objects turn up in the streets too.')}</Note></>,
}

/** The open tab of every page. It stays when the user comes back from the plan or from a search. */
const TABS = new Map<string, PartId>()
/** A page with a tab for each of its parts. */
function PageView({ page: { id: page, name, parts }, hidden }: { page: Page; hidden: boolean }) {
  const [at, setAt] = useState(TABS.get(page) ?? parts[0]![0]), body = useRef<HTMLDivElement>(null)
  return (
    <section hidden={hidden} className="page flex min-h-0 flex-1 flex-col gap-3">
      <h2 className="px-4 font-display text-xl/[1.2]">{name}</h2>
      <div role="group" aria-label={name} className="chips flex flex-wrap gap-1.25 px-4">{parts.map(([id, title]) => <Button key={id} data-tab={id} look="chip" size="pill" aria-pressed={id === at} onClick={() => { setAt(id); TABS.set(page, id); body.current!.scrollTop = 0 }}>{title}</Button>)}</div>
      <div ref={body} className="page-body min-h-0 flex-1 overflow-y-auto px-4 pt-0.5 pb-4 [scrollbar-width:thin]">
        {parts.map(([id]) => <div key={id} id={id === 'own' ? id : undefined} data-part={id} hidden={id !== at} className="part grid grid-cols-[minmax(0,1fr)] gap-3">{BODIES[id] ?? <Settings of={id} />}</div>)}
      </div>
    </section>
  )
}

/** Tells what was changed by hand, and takes it all back. */
function EditLine() {
  const { settings, act } = useCity(), changed = usePart(settings.state, s => s.base && !(alike(s.edits, s.base.edits) && alike(s.options, s.base.options))), { houses, districts, places, streets, site, swaps, halls, squares, ways, bridges, trees } = countEdits(usePart(settings.state, s => s.edits)), fixes = (n: number) => many(n, '{0} edit|{0} edits')
  const all = [
    houses + halls ? many(houses + halls, '{0} building|{0} buildings') : '', districts ? many(districts, '{0} district|{0} districts') : '', squares ? many(squares, '{0} square|{0} squares') : '', ways ? many(ways, '{0} road|{0} roads') : '', bridges ? many(bridges, '{0} bridge|{0} bridges') : '', trees ? many(trees, '{0} tree|{0} trees') : '', places ? many(places, 'objects in {0} place|objects in {0} places') : '',
    streets ? tr('streets: {0}', fixes(streets)) : '', site ? tr('site: {0}', fixes(site)) : '', swaps ? tr('replaced objects: {0}', swaps) : '',
  ].filter(Boolean)
  // A famous city comes with edits of its own, so only what differs from them is a change.
  return <div hidden={!(changed ?? all.length)} className="edit-line flex items-center justify-between gap-2.5 border-t border-line px-4 py-2.5"><span>{changed === null ? `${tr('Changed:')} ${all.join(', ')}` : tr('The city differs from its original')}</span><Button id="drop-edits" className="flex-none" onClick={act.dropEdits}>{changed === null ? tr('Reset edits') : tr('Original look')}</Button></div>
}

export const useSettingsPage = () => useKept('panel', PAGES, innerWidth < 720 ? null : 'style')

/** The settings of the city, one page at a time, with a strip of icons before them, as on the plan. */
export function Panel({ at, go, className }: { at: string | null; go: (id: string | null) => void; className?: string }) {
  const { act } = useCity(), root = useRef<HTMLElement>(null), [asked, find] = useState('')
  const show = (part: PartId, rare: boolean) => { const page = PAGES.find(p => p.parts.some(([id]) => id === part))!; TABS.set(page.id, part); if (rare) UNFOLDED.add(part); find(''); go(page.id) }
  useEffect(() => { const size = new ResizeObserver(() => act.resized(root.current!.offsetWidth)); size.observe(root.current!); return () => size.disconnect() }, [act])
  return (
    <aside ref={root} id="panel" aria-label={tr('Look of the city')} className={cx('flex min-h-0 rounded-xl border border-line bg-ink/94 max-md:max-h-[46vh] max-md:w-full max-md:flex-col', at ? 'w-full' : 'closed', className)}>
      <div id="panel-body" hidden={!at} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 pt-3.5"><FindField value={asked} onFind={find} />{asked.trim() ? <FoundList asked={asked} onOpen={show} /> : PAGES.map(p => <PageView key={p.id} page={p} hidden={p.id !== at} />)}<EditLine /></div>
      <div className={cx('rail flex-none border-line [scrollbar-width:none] md:order-first md:overflow-y-auto', at && 'max-md:border-t md:border-r')}><Rail label={tr('Sections')} stops={PAGES} open={at} onOpen={id => { if (asked) { find(''); go(id ?? at) } else go(id) }} /></div>
    </aside>
  )
}
