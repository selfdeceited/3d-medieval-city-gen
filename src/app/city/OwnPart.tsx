import { count, tr } from '../../core/lang.ts'
import { useState } from 'react'
import { ownKind, thing, THING_KINDS, THINGS, type UsualKind } from '../../core/things.ts'
import { Button, Note, Select } from '../ui/controls.tsx'
import { SITE } from '../home.ts'
import { useStore } from '../ui/store.ts'
import { useCity } from './host.ts'
import { ThingPicture } from './pictures.tsx'
import { PickThing } from './Things.tsx'

/** Models made by description: how many stand in the city, and what they stand instead of. */
export function OwnPart() {
  const { own } = useCity(), { all, library, counts, edits } = useStore(own.state), [from, setFrom] = useState<UsualKind>('lamp'), [asked, setTo] = useState('')
  const kept = new Set(library.map(m => m.id)), small = all.filter(m => m.sort === 'thing' && !m.floats && Math.max(...thing(ownKind(m.id)).half) <= 4), to = small.find(m => m.id === asked)?.id ?? small[0]?.id
  const swapped = THING_KINDS.filter(k => edits.swaps?.[k])
  return (
    <>
      <Note>{SITE ? tr('Claude can change the city by your words too, in the app on your own computer.') : tr('Describe a new object or building in the field below, for example “make a windmill and put it by the river”. The model stays here for all cities.')}</Note>
      {all.map(m => {
        const n = counts.get(m.id) ?? 0, here = kept.has(m.id)
        return (
          <div key={m.id} className="own-model grid grid-cols-[56px_minmax(0,1fr)_auto_40px] items-center gap-2">
            <ThingPicture kind={ownKind(m.id)} className="size-14" />
            <div className="grid justify-items-start gap-0.5 wrap-anywhere"><span>{m.title}</span><small className="text-xs text-muted">{m.sort === 'building' ? tr('building') : tr('object')}</small>{!here && <Button size="small" onClick={() => void own.keep(m)}>{tr('To library')}</Button>}</div>
            <Button size="small" onClick={() => own.host.put(ownKind(m.id))}>{tr('Place')}</Button>
            <Button size="small" className="px-1.5! tabular-nums" disabled={!n} title={n ? tr('Go to the next one') : tr('Not in this city')} aria-label={tr('{0}: {1}, go to the next one', m.title, n)} onClick={() => own.host.find(m.id)}>{count(n)}</Button>
          </div>
        )
      })}
      {to && (
        <div className="own-trade grid grid-cols-2 gap-2">
          <Note className="col-span-full">{tr('Instead of an object')}</Note>
          <div className="col-span-full"><PickThing label={tr('Instead of an object')} face={<><ThingPicture kind={from} className="size-8" />{THINGS[from].title}</>} own={false} picked={from} onPick={k => setFrom(k as UsualKind)} /></div>
          <Select data-tool="" label={tr('use everywhere')} value={to} items={small.map(m => [m.id, m.title] as const)} onPick={setTo} />
          <Button className="self-end" onClick={() => own.swap(from, to)}>{tr('Replace')}</Button>
        </div>
      )}
      {swapped.length > 0 && <div className="thing-places grid gap-1">{swapped.map(k => <Button key={k} size="small" className="flex justify-between text-left" title={tr('Bring the usual object back')} onClick={() => own.unswap(k)}>{THINGS[k].title} → {edits.models?.[edits.swaps![k]!]?.title ?? ''}<span className="text-muted">{tr('Bring back')}</span></Button>)}</div>}
    </>
  )
}
