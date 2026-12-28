import { language, LANGS, tr, type Lang } from '../../core/lang.ts'
import { choose } from '../words.ts'
import { cx, Icon } from './controls.tsx'
import { Flag } from './Flag.tsx'
import { ICONS } from './icons.ts'

/** The language of the page. Each one is called by its own name, so that anybody finds theirs. The list of the browser lies unseen over a flag and a name; `short` leaves the flag alone. */
export function Tongue({ short = false, className }: { short?: boolean; className?: string }) {
  const title = tr('Language of the page'), now = language()
  return (
    <span title={title} className={cx('tongue relative flex min-h-9 min-w-0 items-center gap-2 rounded-md border border-line bg-raised px-2.5 text-chalk hover:border-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent', short && 'justify-center', className)}>
      <Flag lang={now} />{!short && <><span className="min-w-0 flex-1 truncate">{LANGS[now]}</span><Icon d={ICONS.down} size={14} className="text-muted" /></>}
      <select id="language" aria-label={title} value={now} onChange={e => choose(e.target.value as Lang)} className="absolute inset-0 size-full opacity-0">
        {(Object.entries(LANGS) as [Lang, string][]).map(([id, name]) => <option key={id} value={id} lang={id}><Flag lang={id} />{name}</option>)}
      </select>
    </span>
  )
}
