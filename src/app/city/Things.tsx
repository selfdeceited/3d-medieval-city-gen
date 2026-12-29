import { many, tr } from '../../core/lang.ts'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { CHOICES } from '../../core/options.ts'
import { modelOf, MOST_THINGS, thing, type ThingKind } from '../../core/things.ts'
import { Button, Icon, Note } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { factor } from '../ui/rows.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { Catalogue } from './Catalogue.tsx'
import { useCity } from './host.ts'
import { Option } from './Option.tsx'
import { ThingPicture } from './pictures.tsx'

const MOST_PLACES = 40
const Pair = ({ children }: { children: ReactNode }) => <div className="thing-all grid grid-cols-2 gap-1.5">{children}</div>

/** What can be done with one kind of things: how many there are, one more, and where they stand. */
export function KindTools({ kind, pictured = false }: { kind: ThingKind; pictured?: boolean }) {
  const { settings, act, own } = useCity(), id = modelOf(kind), usual = usePart(settings.state, s => s.placed.get(kind) ?? 0), made = usePart(own.state, s => (id === null ? 0 : s.counts.get(id) ?? 0)), n = id === null ? usual : made, { title } = thing(kind)
  return (
    <div className="thing-kind grid gap-2 rounded-md bg-well p-2.5">
      <div className="flex items-center gap-2.5">
        {pictured && <ThingPicture kind={kind} className="size-14" />}
        <div className="min-w-0 flex-1">{id === null ? <Option c={factor(`things.kinds.${kind}`, title)} /> : <b className="font-semibold">{title}</b>}</div>
      </div>
      <div className="flex flex-wrap gap-1.5"><Button size="small" onClick={() => act.putThing(kind)}>{tr('Place')}</Button><Button size="small" disabled={!n} title={n ? tr('Go to the next one##object') : tr('None right now')} aria-label={tr('{0}: {1}, go to the next one##object', title, n)} onClick={() => (id === null ? act.findThing(kind) : own.host.find(id))}>{tr('Show in the city')}</Button></div>
    </div>
  )
}

/** Settings of all things: how many in the whole city, by group and by kind. */
export function ThingsPart() {
  const { settings, act } = useCity(), placed = usePart(settings.state, s => s.placed), { places } = usePart(settings.state, s => s.edits), [kind, setKind] = useState<ThingKind | null>(null), changed = Object.keys(places)
  return (
    <>
      <Note>{tr('Now in the city:')} {many([...placed.values()].reduce((a, b) => a + b, 0), '{0} object|{0} objects')}</Note>
      <Option c={factor('things.amount', tr('How many objects'))} />
      <Pair><Button size="small" onClick={() => settings.noThings()}>{tr('Remove all')}</Button><Button size="small" onClick={() => settings.usualThings()}>{tr('Usual number')}</Button></Pair>
      <Option c={{ kind: 'choice', path: 'environment.goods', label: tr('Local objects'), items: CHOICES.goods }} />
      <Catalogue label={tr('Kinds of objects')} counts={placed} picked={kind} onPick={k => setKind(k === kind ? null : k)} more={k => <KindTools kind={k} />}
        head={kinds => <Pair><Button size="small" onClick={() => settings.amount(kinds, 0)}>{tr('Remove group')}</Button><Button size="small" onClick={() => settings.amount(kinds, 1)}>{tr('Usual number')}</Button></Pair>} />
      {changed.length > 0 && <div className="thing-places grid gap-1"><Note>{tr('Places changed by hand')}</Note>{changed.slice(0, MOST_PLACES).map(k => <Button key={k} size="small" className="flex justify-between text-left" onClick={() => act.openPlace(k)}>{act.placeName(k)}<span className="text-muted tabular-nums">{places[k]!.length}</span></Button>)}</div>}
    </>
  )
}

/** A button that unfolds the catalogue below it. A picked thing folds it again. */
export function PickThing({ label, face, own = true, picked, primary = false, disabled = false, onPick }: { label: string; face?: ReactNode; own?: boolean; picked?: ThingKind; primary?: boolean; disabled?: boolean; onPick: (k: ThingKind) => void }) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) root.current!.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [open])
  return (
    <div ref={root} className="pick-thing grid gap-2">
      <Button look={primary && !open ? 'primary' : 'plain'} aria-expanded={open} disabled={disabled} className="flex items-center justify-center gap-2" onClick={() => setOpen(!open)}>{face ?? label}<Icon d={ICONS.down} size={14} className={open ? 'rotate-180' : undefined} /></Button>
      {open && !disabled && <Catalogue label={label} own={own} picked={picked} onPick={k => { setOpen(false); onPick(k) }} />}
    </div>
  )
}

/** What can be done with the selected thing. It stands right below its row. */
function ThingTools({ kind }: { kind: ThingKind }) {
  const { things } = useCity(), root = useRef<HTMLDivElement>(null)
  useEffect(() => { void root.current!.scrollIntoView({ block: 'nearest' }) }, [])
  const act = (text: string, run: () => void) => <Button size="small" onClick={run}>{text}</Button>
  return (
    <div ref={root} className="thing-tools grid grid-cols-2 gap-1.25 pt-1 pb-2.5">
      {act(tr('Left'), () => things.turn(Math.PI / 8))}{act(tr('Right'), () => things.turn(-Math.PI / 8))}{act(tr('Move'), () => things.move())}{act(tr('Remove'), () => things.remove())}
      <div className="col-span-full"><PickThing label={tr('Replace with')} picked={kind} onPick={k => things.alter(t => ({ ...t, kind: k }))} /></div>
    </div>
  )
}
/** The things of one place. */
export function PlacePage() {
  const { things } = useCity(), { place, items, selected, edited } = useStore(things.state), at = selected ? items.indexOf(selected) : -1
  return (
    <>
      <Note>{edited ? tr('This place was changed by hand: the general object settings leave it alone.') : items.length ? tr('Click an object in the list or in the city.') : tr('Nothing stands here.')}</Note>
      <div role="group" aria-label={tr('Objects at this place')} className="thing-list grid gap-1">
        {items.map((t, i) => (
          <Fragment key={i}>
            <button type="button" aria-pressed={i === at} onClick={() => things.select(i === at ? null : t, true)} className="flex items-center gap-2.5 rounded-md border border-line bg-raised p-1 pr-2.5 text-left hover:border-muted aria-pressed:border-accent aria-pressed:text-accent"><ThingPicture kind={t.kind} variant={t.v} className="size-9" />{thing(t.kind).title}</button>
            {i === at && <ThingTools key={`${place} ${i}`} kind={t.kind} />}
          </Fragment>
        ))}
      </div>
      <PickThing label={tr('Add an object')} primary disabled={items.length >= MOST_THINGS} onPick={k => things.put(k)} />
      <Pair><Button size="small" disabled={!items.length} onClick={() => things.clear()}>{tr('Remove all')}</Button><Button size="small" title={tr('Restore the original arrangement')} disabled={!edited} onClick={() => things.restore()}>{tr('Bring back')}</Button></Pair>
    </>
  )
}
