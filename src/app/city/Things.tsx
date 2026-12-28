import { many, tr } from '../../core/lang.ts'
import { Fragment, useEffect, useRef, useState } from 'react'
import { CHOICES } from '../../core/options.ts'
import { MOST_THINGS, ownKind, thing, THING_GROUPS, THING_KINDS, THINGS, type ThingGroup, type ThingKind } from '../../core/things.ts'
import { Button, Note, Select } from '../ui/controls.tsx'
import { factor } from '../ui/rows.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { useCity } from './host.ts'
import { Option } from './Option.tsx'

const MOST_PLACES = 40
const GROUPS = (Object.keys(THING_GROUPS) as ThingGroup[]).map(id => ({ id, title: THING_GROUPS[id], kinds: THING_KINDS.filter(k => THINGS[k].group === id) }))
const CHOICE = GROUPS.map(g => ({ title: g.title, items: g.kinds.map(k => [k, THINGS[k].title] as const) }))

/** All kinds of things sorted into groups, the own ones first. */
export function ThingSelect({ label, value, own = true, onPick }: { label: string; value: ThingKind; own?: boolean; onPick: (k: ThingKind) => void }) {
  const mine = usePart(useCity().own.state, s => s.all)
  // It chooses what a button does and is no option of the city.
  return <Select data-tool="" label={label} value={value} items={[]} groups={own && mine.length ? [{ title: tr('Own models'), items: mine.map(m => [ownKind(m.id), m.title] as const) }, ...CHOICE] : CHOICE} onPick={k => onPick(k as ThingKind)} />
}
const Pair = ({ children }: { children: React.ReactNode }) => <div className="thing-all grid grid-cols-2 gap-1.5">{children}</div>
const ADD = 'thing-add grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2'

/** Settings of all things: how many in the whole city, by group and by kind. */
export function ThingsPart() {
  const { settings, act } = useCity(), placed = usePart(settings.state, s => s.placed), { places } = usePart(settings.state, s => s.edits), [kind, setKind] = useState<ThingKind>('barrel'), changed = Object.keys(places)
  const total = (kinds: Iterable<ThingKind>) => { let n = 0; for (const k of kinds) n += placed.get(k) ?? 0; return n }
  return (
    <>
      <Note>{tr('Now in the city:')} {many(total(placed.keys()), '{0} object|{0} objects')}</Note>
      <Option c={factor('things.amount', tr('How many objects'))} />
      <Pair><Button size="small" onClick={() => settings.noThings()}>{tr('Remove all')}</Button><Button size="small" onClick={() => settings.usualThings()}>{tr('Usual number')}</Button></Pair>
      <div className={ADD}><ThingSelect label={tr('Place one object')} value={kind} onPick={setKind} /><Button onClick={() => act.putThing(kind)}>{tr('Place')}</Button></div>
      <Option c={{ kind: 'choice', path: 'environment.goods', label: tr('Local objects'), items: CHOICES.goods }} />
      <div>
        {GROUPS.map(g => (
          <details key={g.id} className="thing-group border-t border-line">
            <summary className="py-2">{g.title}<span className="float-right text-muted tabular-nums">{total(g.kinds)}</span></summary>
            <div className="grid gap-3 pt-0.5 pb-4">
              <Pair><Button size="small" onClick={() => settings.amount(g.kinds, 0)}>{tr('Remove group')}</Button><Button size="small" onClick={() => settings.amount(g.kinds, 1)}>{tr('Usual number')}</Button></Pair>
              {g.kinds.map(k => {
                const n = placed.get(k) ?? 0, { title } = THINGS[k]
                return <div key={k} className="thing-kind grid grid-cols-[1fr_52px] items-end gap-2.5"><Option c={factor(`things.kinds.${k}`, title)} /><Button size="small" className="px-1.5! tabular-nums" disabled={!n} title={n ? tr('Go to the next one##object') : tr('None right now')} aria-label={tr('{0}: {1}, go to the next one##object', title, n)} onClick={() => act.findThing(k)}>{n}</Button></div>
              })}
            </div>
          </details>
        ))}
      </div>
      {changed.length > 0 && <div className="thing-places grid gap-1"><Note>{tr('Places changed by hand')}</Note>{changed.slice(0, MOST_PLACES).map(k => <Button key={k} size="small" className="flex justify-between text-left" onClick={() => act.openPlace(k)}>{act.placeName(k)}<span className="text-muted tabular-nums">{places[k]!.length}</span></Button>)}</div>}
    </>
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
      <div className="col-span-full"><ThingSelect label={tr('Replace with')} value={kind} onPick={k => things.alter(t => ({ ...t, kind: k }))} /></div>
    </div>
  )
}
/** The things of one place. */
export function PlacePage() {
  const { things } = useCity(), { place, items, selected, edited } = useStore(things.state), [kind, setKind] = useState<ThingKind>('barrel'), at = selected ? items.indexOf(selected) : -1
  return (
    <>
      <Note>{edited ? tr('This place was changed by hand: the general object settings leave it alone.') : items.length ? tr('Click an object in the list or in the city.') : tr('Nothing stands here.')}</Note>
      <div role="group" aria-label={tr('Objects at this place')} className="thing-list grid gap-1">
        {items.map((t, i) => (
          <Fragment key={i}>
            <button type="button" aria-pressed={i === at} onClick={() => things.select(i === at ? null : t, true)} className="rounded-md border border-line bg-raised px-2.5 py-1.25 text-left hover:border-muted aria-pressed:border-accent aria-pressed:text-accent">{thing(t.kind).title}</button>
            {i === at && <ThingTools key={`${place} ${i}`} kind={t.kind} />}
          </Fragment>
        ))}
      </div>
      <div className={ADD}><ThingSelect label={tr('What to place')} value={kind} onPick={setKind} /><Button look="primary" disabled={items.length >= MOST_THINGS} onClick={() => things.put(kind)}>{tr('Place')}</Button></div>
      <Pair><Button size="small" disabled={!items.length} onClick={() => things.clear()}>{tr('Remove all')}</Button><Button size="small" title={tr('Restore the original arrangement')} disabled={!edited} onClick={() => things.restore()}>{tr('Bring back')}</Button></Pair>
    </>
  )
}
