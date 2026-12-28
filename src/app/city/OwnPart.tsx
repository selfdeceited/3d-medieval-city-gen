import { useState } from 'react'
import { ownKind, thing, THING_KINDS, THINGS, type UsualKind } from '../../core/things.ts'
import { Button, Note, Select } from '../ui/controls.tsx'
import { useStore } from '../ui/store.ts'
import { useCity } from './host.ts'
import { ThingSelect } from './Things.tsx'

/** Models made by description: how many stand in the city, and what they stand instead of. */
export function OwnPart() {
  const { own } = useCity(), { all, library, counts, edits, round } = useStore(own.state), [from, setFrom] = useState<UsualKind>('lamp'), [asked, setTo] = useState('')
  const kept = new Set(library.map(m => m.id)), small = all.filter(m => m.sort === 'thing' && !m.floats && Math.max(...thing(ownKind(m.id)).half) <= 4), to = small.find(m => m.id === asked)?.id ?? small[0]?.id
  const swapped = THING_KINDS.filter(k => edits.swaps?.[k])
  return (
    <>
      <Note>Опишите новый предмет или здание в поле внизу страницы, например «сделай ветряную мельницу и поставь у реки». Модель останется здесь для всех городов.</Note>
      {all.map(m => {
        const n = counts.get(m.id) ?? 0, here = kept.has(m.id), box = 'size-14 rounded-md bg-[#d9d6cc]'
        return (
          <div key={m.id} className="own-model grid grid-cols-[56px_minmax(0,1fr)_auto_40px] items-center gap-2">
            {here ? <img src={`/api/models/picture?id=${m.id}&v=${round}`} alt="" width={56} height={56} loading="lazy" className={box} /> : <span className={box} />}
            <div className="grid justify-items-start gap-0.5 wrap-anywhere"><span>{m.title}</span><small className="text-xs text-muted">{m.sort === 'building' ? 'здание' : 'предмет'}</small>{!here && <Button size="small" onClick={() => void own.keep(m)}>В библиотеку</Button>}</div>
            <Button size="small" onClick={() => own.host.put(ownKind(m.id))}>Поставить</Button>
            <Button size="small" className="px-1.5! tabular-nums" disabled={!n} title={n ? 'Перейти к следующей' : 'В городе её нет'} aria-label={`${m.title}: ${n}, перейти к следующей`} onClick={() => own.host.find(m.id)}>{n.toLocaleString('ru')}</Button>
          </div>
        )
      })}
      {to && (
        <div className="own-trade grid grid-cols-2 gap-2">
          <ThingSelect label="Вместо предмета" value={from} own={false} onPick={k => setFrom(k as UsualKind)} />
          <Select data-tool="" label="ставить везде" value={to} items={small.map(m => [m.id, m.title] as const)} onPick={setTo} />
          <Button className="col-span-full" onClick={() => own.swap(from, to)}>Заменить</Button>
        </div>
      )}
      {swapped.length > 0 && <div className="thing-places grid gap-1">{swapped.map(k => <Button key={k} size="small" className="flex justify-between text-left" title="Вернуть обычный предмет" onClick={() => own.unswap(k)}>{THINGS[k].title} → {edits.models?.[edits.swaps![k]!]?.title ?? ''}<span className="text-muted">Вернуть</span></Button>)}</div>}
    </>
  )
}
