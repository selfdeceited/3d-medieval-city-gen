import { count, low, many, tr } from '../../core/lang.ts'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { WARD_TITLES, type Ward } from '../../core/wards.ts'
import type { DistrictKind } from '../../plan/districts.ts'
import { WARD_COLOURS } from '../../plan/draw.ts'
import { Origin } from '../chat/Sources.tsx'
import type { Shown } from '../plans.worker.ts'
import { Button, ButtonLink, cx } from '../ui/controls.tsx'
import { Shield } from '../ui/Shield.tsx'
import { useStore } from '../ui/store.ts'
import { back, calledIn3D, desk, dropDraft, lens, LONGEST, marks, origins, rename, titleOf, undo, type Draft } from './desk.ts'
import type { Editor } from './editor.ts'
import { districtOf, isWay } from './editor.ts'
import { PlacePanel } from './PlacePanel.tsx'

const KIND: Record<DistrictKind | 'village', string> = { old: tr('Old town'), new: tr('New town'), planned: tr('Planned city'), harbour: tr('Harbour'), suburb: tr('Suburb'), village: tr('Village') }
const AGES = [tr('First era'), tr('Second era'), tr('Third era')]
const tens = (v: number) => count(v, 1), round = (v: number) => count(Math.round(v))
const hectares = (v: number) => tr('{0} ha', v < 10 ? tens(v) : Math.round(v))
/** The numbers of a town in a line. */
export const facts = ({ facts: f }: Shown): string => [hectares(f.hectares), f.wall ? tr('wall {0} km', tens(f.wall / 1000)) : tr('no walls'), many(f.districts, '{0} district|{0} districts##plan')].join(', ')

function ZoomBar() {
  const { closer, further } = useStore(lens.state), look = 'rounded-md border border-line bg-raised leading-none text-chalk not-disabled:hover:border-muted disabled:cursor-default disabled:opacity-50'
  return (
    <div role="group" aria-label={tr('Plan zoom')} className="zoom absolute top-3 right-3 grid grid-cols-[38px_38px] gap-1.5">
      <button type="button" id="zoom-in" title={tr('Zoom in: wheel or the + key')} aria-label={tr('Zoom in')} disabled={!closer} onClick={() => lens.closer()} className={cx(look, 'h-9.5 text-xl/none')}>+</button>
      <button type="button" id="zoom-out" title={tr('Zoom out: wheel or the − key')} aria-label={tr('Zoom out')} disabled={!further} onClick={() => lens.further()} className={cx(look, 'h-9.5 text-xl/none')}>−</button>
      <button type="button" id="zoom-all" title={tr('Show the whole plan: the 0 key')} disabled={!further} onClick={() => lens.whole()} className={cx(look, 'col-span-full h-7.5 text-xs/none')}>{tr('Whole plan')}</button>
    </div>
  )
}
/** The drawing. The editor and the lens work on it by themselves, so every plan gets a picture of its own. */
function Picture({ plan, editor }: { plan: Shown; editor: Editor }) {
  const box = useRef<HTMLDivElement>(null), { busy } = useStore(editor.state)
  useLayoutEffect(() => {
    const b = box.current!
    b.insertAdjacentHTML('afterbegin', plan.large)
    const drawing = b.firstElementChild!
    // Close enough to see single houses and yards.
    lens.hold(b, Math.max(4, plan.view / 45))
    const leave = editor.mount(b)
    marks.draw()
    return () => { leave(); drawing.remove() }
  }, [plan, editor])
  return <div ref={box} aria-busy={busy || undefined} className="picture block aspect-square w-full overflow-hidden rounded-lg bg-paper"><ZoomBar /></div>
}
/** What is going on, over the map, which takes clicks through the words. */
function Status({ editor }: { editor: Editor }) {
  const { said, bad, adding } = useStore(editor.state)
  return (
    <div className="status pointer-events-none absolute top-3 left-3 z-1 flex max-w-[calc(100%-128px)] flex-wrap items-center gap-2 rounded-lg border border-line bg-ink/94 px-3 py-1.75" hidden={!said}>
      <p role="status" className={cx('edit-note', bad && 'bad text-bad')}>{said}</p>
      {adding && editor.drawn(adding.kind) && <Button id="finish" look="primary" size="small" className="pointer-events-auto" onClick={() => editor.finish()}>{editor.finishing}</Button>}
      {adding && <Button id="stop-adding" size="small" className="pointer-events-auto" onClick={() => editor.cancel()}>{tr('Cancel')}</Button>}
    </div>
  )
}

/** The name of the town, to be written over. */
function TownName({ name }: { name: string }) {
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => { box.current!.value = name }, [name])
  const settle = () => { const e = box.current!, to = e.value.trim(); if (to === name || !rename(to)) e.value = name }
  return (
    <label className="town-name grid min-w-0 flex-1 gap-1 text-sm text-muted"><span>{tr('Name of the city')}</span>
      <input ref={box} id="town-name" type="text" defaultValue={name} maxLength={LONGEST} autoComplete="off" spellCheck={false} title={tr('Type a name of your own and press Enter')} onBlur={settle}
        onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.value = name; if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
        className="-ml-2.25 w-full cursor-text rounded-md border border-line bg-white/5 px-2 py-1 font-display text-2xl/[1.2] text-ellipsis text-chalk hover:border-accent" />
    </label>
  )
}

function Story({ plan }: { plan: Shown }) {
  const f = plan.facts, row = (name: string, value: string | number | false | undefined) => value !== false && value !== undefined && <><dt className="text-muted">{name}</dt><dd className="tabular-nums">{value}</dd></>, head = 'font-semibold'
  return (
    <>
      {plan.issues.length > 0 && <div className="issues grid gap-1 text-bad"><h3 className={head}>{tr('Not met')}</h3>{plan.issues.map((o, i) => <p key={i}>{o.text}</p>)}</div>}
      <dl className="grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-1.25">
        {row(tr('Population'), count(f.population))}{row(tr('Area'), hectares(f.hectares))}{row(tr('People per hectare'), Math.round(f.population / f.hectares))}
        {row(tr('Length of walls'), f.wall ? tr('{0} m', round(f.wall)) : tr('none'))}{row(tr('Moats'), !!f.moat && tr('{0} m', round(f.moat)))}{row(tr('Causeways through the marsh'), !!f.causeway && tr('{0} m', round(f.causeway)))}{row(tr('Jetties'), f.jetties)}{row(tr('Gates'), f.gates)}
        {row(tr('Houses'), count(f.houses))}{row(tr('Back houses in yards'), !!f.backs && count(f.backs))}{row(tr('People per house'), tens(f.people))}{row(tr('Usual house'), tr('{0} m²', Math.round(f.size)))}{row(tr('Under houses'), tr('{0}% of block land', Math.round(f.built * 100)))}
      </dl>
      <h3 className={head}>{tr('Growth points')}</h3>
      <ul className="centres w-full">{plan.nuclei.map((n, i) => <li key={i} className="flex justify-between gap-3 py-0.75"><span>{n.name}</span><span className="text-muted">{AGES[n.stage - 1]}</span></li>)}</ul>
    </>
  )
}
const Swatch = ({ ward }: { ward: Ward }) => <i className="mr-1.5 inline-block size-2.5 rounded-[2px]" style={{ background: WARD_COLOURS[ward] }} />
function Districts({ plan, editor }: { plan: Shown; editor: Editor }) {
  const chosen = districtOf(useStore(editor.state).selected)
  return (
    <ul className="districts w-full">
      {plan.districts.map(d => (
        <li key={d.id} className="-mx-1.5" onMouseEnter={() => editor.mark(d.id, true)} onMouseLeave={() => editor.mark(d.id, false)}>
          <button type="button" data-id={d.id} aria-pressed={chosen === d.id} onClick={() => editor.choose(chosen === d.id ? null : `district:${d.id}`)} className="grid w-full grid-cols-[34px_1fr_auto] gap-2 rounded-md px-1.5 py-1 text-left hover:bg-raised aria-pressed:bg-accent aria-pressed:text-on-accent">
            <b>{d.id}</b><span><Swatch ward={d.ward} />{d.name}<small className="block text-xs opacity-75">{low(WARD_TITLES[d.ward])}, {low(KIND[d.kind])}{d.density !== null && tr(', density {0}%', Math.round(d.density * 100))}</small></span><span>{hectares(d.hectares)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Streets with names, the main ones first. */
function Streets({ plan, editor }: { plan: Shown; editor: Editor }) {
  const { selected } = useStore(editor.state)
  return (
    <ul className="streets w-full">
      {plan.streets.map(s => (
        <li key={s.key} className="-mx-1.5" onMouseEnter={() => editor.trace(s.key)} onMouseLeave={() => editor.trace(null)}>
          <button type="button" data-way={s.key} aria-pressed={selected === s.key} onClick={() => editor.choose(selected === s.key ? null : s.key)} className="flex w-full items-baseline justify-between gap-2 rounded-md px-1.5 py-1 text-left hover:bg-raised aria-pressed:bg-accent aria-pressed:text-on-accent">
            <span className={s.main ? 'font-semibold' : undefined}>{s.name}</span>{s.own && <small className="flex-none text-xs opacity-75">{tr('own name')}</small>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Steps({ open, name }: { open: Draft | null; name: string }) {
  const { past } = useStore(desk), drop = (d: Draft) => { if (confirm(tr('Delete “{0}”? It can only be brought back by a saved address.', name))) dropDraft(d) }
  return (
    <div className="flex flex-wrap gap-2">
      <Button id="back" onClick={back}>{open ? tr('To drafts') : tr('To variants')}</Button>
      {open && <><Button id="undo" title="Ctrl+Z" disabled={!past.length} onClick={undo}>{tr('Undo edit')}</Button><Button id="drop-draft" onClick={() => drop(open)}>{tr('Delete draft')}</Button></>}
    </div>
  )
}

/** The open town: its picture, what is told of it, and its districts. A chosen district opens their page. */
function Town({ plan, editor }: { plan: Shown; editor: Editor }) {
  const { open, chosen, page, ready } = useStore(desk), { selected } = useStore(editor.state), quarter = districtOf(selected) !== null, way = isWay(selected), name = open ? titleOf(open) : tr('Variant {0}', chosen), origin = open?.town ? origins.get(open.town) : undefined
  useLayoutEffect(() => { if (quarter) desk.set({ page: 'parts' }); else if (way) desk.set({ page: 'ways' }) }, [quarter, way, selected, editor])
  // The brief goes after the hash: the address may be long, and no server has to see it.
  const there = new URLSearchParams(open?.town ? { town: open.town } : { plan: JSON.stringify(plan.settled), name: calledIn3D() })
  const tab = (id: typeof page, text: ReactNode) => <Button look="chip" size="tab" data-tab={id} aria-pressed={page === id} onClick={() => desk.set({ page: id })}>{text}</Button>, story = 'story grid w-full justify-items-start gap-3.5', place = <PlacePanel editor={editor} />
  return (
    <>
      <div className="map relative w-full max-w-[max(400px,calc(100vh-56px-var(--chat,54px)))] justify-self-center max-lg:max-w-none lg:sticky lg:top-5.5"><Picture key={editor.serial} plan={plan} editor={editor} /><Status editor={editor} /></div>
      <div className="about grid justify-items-start gap-3.5">
        <Steps open={open} name={name} />
        <div className="flex w-full items-center justify-between gap-3"><TownName name={name} /><Shield arms={plan.arms} height={64} className="flex-none" /></div>
        <ButtonLink id="to-3d" look="primary" href={`/#${there}`}>{tr('Open in 3D')}</ButtonLink>
        {!quarter && !way && place}
        <div role="group" aria-label={tr('About the city')} className="flex flex-wrap gap-1.25">{tab('story', tr('Description'))}{tab('parts', tr('Districts, {0}', plan.districts.length))}{tab('ways', tr('Streets, {0}', plan.streets.length))}</div>
        <section className={story} hidden={page !== 'story'}>{origin && <Origin id={origin.sources} idea={origin.idea} news={ready} />}<Story plan={plan} /></section>
        <section className={story} hidden={page !== 'parts'}>{quarter && place}<Districts plan={plan} editor={editor} /></section>
        <section className={story} hidden={page !== 'ways'}>{way && place}<Streets plan={plan} editor={editor} /></section>
      </div>
    </>
  )
}
export function TownView() {
  const { shown, failed, open, chosen } = useStore(desk), root = useRef<HTMLElement>(null)
  useEffect(() => { const e = root.current!, size = new ResizeObserver(() => marks.draw()); marks.over(e); size.observe(e); return () => size.disconnect() }, [])
  const away = !open && chosen === null
  return (
    <section ref={root} id="one" aria-label={tr('Chosen plan')} hidden={away} className="grid grid-cols-[minmax(0,1fr)_270px] items-start gap-5.5 max-lg:grid-cols-[minmax(0,1fr)]">
      {!away && (shown ? <Town plan={shown.plan} editor={shown.editor} /> : <><Button id="back" className="justify-self-start" onClick={back}>{open ? tr('To drafts') : tr('To variants')}</Button><p>{failed || tr('Building…')}</p></>)}
    </section>
  )
}
