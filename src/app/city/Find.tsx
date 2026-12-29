import { many, tr } from '../../core/lang.ts'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { PRESETS } from '../../core/options.ts'
import { ownKind, THING_GROUPS, THING_KINDS, THINGS } from '../../core/things.ts'
import { KINDS, type Kind } from '../../core/trades.ts'
import { drawn, type Graphics } from '../graphics.ts'
import { Button, ButtonLink, cx, Icon, Note } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { Row, type Control } from '../ui/rows.tsx'
import { usePart, useStore } from '../ui/store.ts'
import { GRAPHICS, PEN } from './controls.ts'
import { useCity, type City } from './host.ts'
import { Option } from './Option.tsx'
import { choicesOf, controlsOf, fitter, isMain, PAGES, type Fit, type PartId } from './sections.ts'
import type { Shown } from './settings.ts'
import { KindTools } from './Things.tsx'

const MOST = 30
interface Hit { fit: number; key: string; body: ReactNode; /** Lies folded in its part. */ rare?: boolean }
interface Found { part: PartId | null; page: string; title: string; hits: Hit[] }

function Drawn({ c }: { c: Control }) {
  const { settings } = useCity(), graphics = usePart(settings.state, s => s.graphics)
  return <Row c={c} value={graphics[c.path as keyof Graphics]} onSet={(path, v) => settings.draw({ [path]: v })} />
}

/** What stands in a part besides plain settings. */
function others(part: PartId, now: Shown, { settings, act, hand, own }: City): { name: string; about?: string; body: ReactNode }[] {
  const button = (name: string, run: () => void, about = '', more?: ReactNode) => ({ name, about, body: <Button className={cx('w-full text-left', !!more && 'flex justify-between')} onClick={run}>{name}{more}</Button> }), sum = (n: number) => <span className="text-muted tabular-nums">{n}</span>
  switch (part) {
    case 'style': return PRESETS.map(p => button(p.title, () => settings.preset(p), p.hint))
    case 'trades': return (Object.keys(KINDS) as Kind[]).filter(k => now.kinds.get(k)).map(k => button(KINDS[k].title, () => act.find(k), tr('Click to go to a building'), sum(now.kinds.get(k)!)))
    case 'things': return THING_KINDS.map(k => ({ name: THINGS[k].title, about: THING_GROUPS[THINGS[k].group], body: <KindTools kind={k} pictured /> }))
    case 'own': return own.state.now.all.map(m => ({ name: m.title, body: <KindTools kind={ownKind(m.id)} pictured /> }))
    case 'ramparts': return [button(tr('Draw a wall'), () => hand.draw('wall'))]
    case 'fences': return [button(tr('Draw a fence'), () => hand.draw('fence'))]
    case 'land': return [button(tr('Shape the ground'), () => hand.land(), tr('Smooth, level, raise or lower the ground in one place'))]
    default: return []
  }
}

function search(fit: Fit, now: Shown, city: City): Found[] {
  const all: Found[] = PAGES.flatMap(page => page.parts.map(([part, title]) => {
    const where = `${page.name} ${title}${part === 'water' ? ` ${tr('River')} ${tr('Sea')}` : ''}`, hits: Hit[] = []
    for (const c of controlsOf(part, now)) { const f = fit(c.label, `${where} ${choicesOf(c)}`); if (f) hits.push({ fit: f, key: `${c.path} ${c.label}`, body: <Option c={c} />, rare: !isMain(part, c.path) }) }
    // Styles, buildings and objects are many, so the name of their part alone does not bring them all.
    for (const o of others(part, now, city)) { const f = fit(o.name, o.about); if (f) hits.push({ fit: f, key: `+${o.name}`, body: o.body }) }
    return { part, page: page.name, title, hits }
  }))
  const lines = [...GRAPHICS, ...(drawn(now.graphics.grade) ? PEN : [])]
  all.push({ part: null, page: '', title: tr('Graphics'), hits: lines.flatMap(c => { const f = fit(c.label, `${tr('Graphics')} ${choicesOf(c)}`); return f ? [{ fit: f, key: c.path, body: <Drawn c={c} /> }] : [] }) })
  const best = (f: Found) => Math.max(...f.hits.map(h => h.fit))
  // The weakest likeness is shown only when there is nothing better.
  if (all.some(f => f.hits.some(h => h.fit > 1))) for (const f of all) f.hits = f.hits.filter(h => h.fit > 1)
  return all.filter(f => f.hits.length).map(f => ({ ...f, hits: f.hits.sort((a, b) => b.fit - a.fit) })).sort((a, b) => best(b) - best(a))
}

/** The field that finds a setting by its words. */
export function FindField({ value, onFind }: { value: string; onFind: (s: string) => void }) {
  const field = useRef<HTMLInputElement>(null), { page } = useCity()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || page.now.mode !== 'city' || !field.current?.offsetParent || document.querySelector('dialog[open]') || (e.target instanceof HTMLElement && e.target.matches('input:not([type=range],[type=checkbox],[type=radio],[type=color]), textarea, select'))) return
      e.preventDefault()
      field.current.select()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [page])
  return (
    <div className="relative mx-4 flex-none">
      <Icon d={ICONS.find} size={17} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
      <input ref={field} id="find" type="text" role="searchbox" autoComplete="off" spellCheck={false} maxLength={60} value={value} aria-label={tr('Find a setting')} placeholder={tr('Find a setting')} onChange={e => onFind(e.target.value)}
        onKeyDown={e => { if (e.key !== 'Escape') return; e.stopPropagation(); if (value) onFind(''); else e.currentTarget.blur() }} className="w-full rounded-md border border-line bg-well py-1.75 pr-8.5 pl-8.5 text-chalk placeholder:text-muted" />
      {value && <button type="button" id="find-clear" aria-label={tr('Clear the search')} title={tr('Clear the search')} onClick={() => { onFind(''); field.current!.focus() }} className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-content-center rounded-md text-muted hover:text-chalk"><Icon d={ICONS.cross} size={14} /></button>}
    </div>
  )
}

/** The settings that were found, right there to be changed. */
export function FoundList({ asked, onOpen }: { asked: string; /** Opens the part where a setting lies. */ onOpen: (part: PartId, rare: boolean) => void }) {
  const city = useCity(), now = useStore(city.settings.state), plan = usePart(city.page, s => s.plan)
  const all = useMemo(() => search(fitter(asked), now, city), [asked, now, city]), total = all.reduce((n, f) => n + f.hits.length, 0)
  let left = MOST
  return (
    <div id="found" className="page-body grid min-h-0 flex-1 content-start gap-4.5 overflow-y-auto px-4 pt-0.5 pb-4 [scrollbar-width:thin]">
      <p role="status" className="sr-only">{many(total, '{0} setting found|{0} settings found')}</p>
      {all.map(f => {
        const hits = f.hits.slice(0, left), { part } = f
        left -= hits.length
        return hits.length > 0 && (
          <section key={part ?? 'graphics'} className="grid gap-3">
            <h3 className="font-semibold">{part ? <button type="button" title={tr('Open this section')} onClick={() => onOpen(part, hits.some(h => h.rare))} className="found-in text-left hover:text-accent">{f.page === f.title ? f.title : `${f.page} › ${f.title}`}</button> : f.title}</h3>
            {hits.map(h => <div key={h.key} className="hit">{h.body}</div>)}
          </section>
        )
      })}
      {total > MOST && <Note>{tr('There are more. Add another word.')}</Note>}
      {!total && <div className="grid justify-items-start gap-2.25"><Note>{plan ? tr('Nothing found here. Streets, rivers, districts and the line of the walls are changed on the plan.') : tr('Nothing found. Try another word.')}</Note>{plan && <ButtonLink href={plan}>{tr('Change on the plan')}</ButtonLink>}</div>}
    </div>
  )
}
