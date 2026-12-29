import { tr } from '../../core/lang.ts'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { ownKind, thing, THING_GROUPS, THING_KINDS, THINGS, type ThingGroup, type ThingKind } from '../../core/things.ts'
import { Icon, Note } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { usePart } from '../ui/store.ts'
import { useCity } from './host.ts'
import { ThingPicture } from './pictures.tsx'
import { fitter } from './sections.ts'

interface Group { id: string; title: string; kinds: readonly ThingKind[] }
const GROUPS: readonly Group[] = (Object.keys(THING_GROUPS) as ThingGroup[]).map(id => ({ id, title: THING_GROUPS[id], kinds: THING_KINDS.filter(k => THINGS[k].group === id) }))

interface Props {
  label: string
  /** The own models too. */
  own?: boolean
  picked?: ThingKind | null
  onPick: (k: ThingKind) => void
  /** How many of each stand in the city. */
  counts?: ReadonlyMap<ThingKind, number>
  /** Opens below the row of the picked thing. */
  more?: (k: ThingKind) => ReactNode
  /** Stands above the things of a group. */
  head?: (kinds: readonly ThingKind[]) => ReactNode
}

/** All things with their pictures: by groups, or those that fit the words in the field. */
export function Catalogue({ label, own = false, picked = null, onPick, counts, more, head }: Props) {
  const mine = usePart(useCity().own.state, s => s.all), [asked, find] = useState(''), [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const groups = useMemo((): readonly Group[] => (own && mine.length ? [{ id: 'own', title: tr('Own models'), kinds: mine.map(m => ownKind(m.id)) }, ...GROUPS] : GROUPS), [own, mine])
  const found = useMemo(() => {
    const fit = fitter(asked), all = groups.flatMap(g => g.kinds.map(k => ({ k, fit: fit(thing(k).title, g.title) }))).filter(o => o.fit).sort((a, b) => b.fit - a.fit)
    return all.filter(o => o.fit > 1 || all[0]!.fit === 1).map(o => o.k)
  }, [asked, groups])
  const total = (kinds: readonly ThingKind[]) => kinds.reduce((n, k) => n + (counts?.get(k) ?? 0), 0)
  const tiles = (kinds: readonly ThingKind[]) => (
    // The gap that the opened part leaves in a row is filled by the next things.
    <div className="tiles grid grid-flow-dense grid-cols-3 gap-1.5">
      {kinds.map(k => {
        const n = counts?.get(k), on = k === picked
        return (
          <Fragment key={k}>
            <button type="button" data-thing={k} aria-pressed={on} onClick={() => onPick(k)} className="tile relative grid content-start justify-items-center gap-1 rounded-md border border-line bg-raised p-1 pb-1.5 text-center text-xs/[1.2] hyphens-auto wrap-anywhere hover:border-muted aria-pressed:border-accent aria-pressed:inset-ring aria-pressed:inset-ring-accent">
              <ThingPicture kind={k} className="aspect-square w-full max-w-22" />{thing(k).title}
              {!!n && <span className="absolute top-1.5 right-1.5 rounded bg-ink/80 px-1 text-[11px]/[1.35] tabular-nums">{n}</span>}
            </button>
            {on && more && <div className="col-span-full">{more(k)}</div>}
          </Fragment>
        )
      })}
    </div>
  )
  return (
    <div role="group" aria-label={label} className="catalogue grid gap-2">
      <div className="relative">
        <Icon d={ICONS.find} size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
        <input data-tool="" type="text" role="searchbox" autoComplete="off" spellCheck={false} maxLength={40} value={asked} aria-label={tr('Find an object')} placeholder={tr('Find an object')} onChange={e => find(e.target.value)} onKeyDown={e => { if (e.key === 'Escape' && asked) { e.stopPropagation(); find('') } }}
          className="w-full rounded-md border border-line bg-well py-1.5 pr-2 pl-8.5 text-chalk placeholder:text-muted" />
      </div>
      {asked.trim() ? found.length ? tiles(found) : <Note>{tr('Nothing found. Try another word.')}</Note> : (
        <div>
          {groups.map(g => {
            const n = total(g.kinds)
            return (
              <details key={g.id} data-group={g.id} open={open.has(g.id)} onToggle={e => { const on = e.currentTarget.open; setOpen(was => { if (was.has(g.id) === on) return was; const next = new Set(was); if (on) next.add(g.id); else next.delete(g.id); return next }) }} className="thing-group border-t border-line">
                <summary className="flex items-center gap-1 py-1.5">
                  <Icon d={ICONS.down} size={14} className="flex-none -rotate-90 text-muted in-open:rotate-0" />
                  <span className="mr-auto ml-0.5 min-w-0">{g.title}</span>
                  {g.kinds.slice(0, 3).map(k => <ThingPicture key={k} kind={k} className="size-7 in-open:hidden" />)}
                  {counts && <span className="w-9 flex-none text-right text-muted tabular-nums">{n}</span>}
                </summary>
                {/* Pictures of a closed group are not drawn. */}
                {open.has(g.id) && <div className="grid gap-2 pt-0.5 pb-3.5">{head?.(g.kinds)}{tiles(g.kinds)}</div>}
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
