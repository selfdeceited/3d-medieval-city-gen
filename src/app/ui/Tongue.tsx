import { language, LANGS, tr, type Lang } from '../../core/lang.ts'
import { choose } from '../words.ts'
import { cx } from './controls.tsx'

/** The language of the page. Each one is called by its own name, so that anybody finds theirs. */
export function Tongue({ className }: { className?: string }) {
  const name = tr('Language of the page')
  return (
    <select id="language" aria-label={name} title={name} value={language()} onChange={e => choose(e.target.value as Lang)} className={cx('min-h-9 min-w-0 cursor-pointer rounded-md border border-line bg-raised px-2 text-chalk hover:border-muted', className)}>
      {Object.entries(LANGS).map(([id, title]) => <option key={id} value={id} lang={id}>{title}</option>)}
    </select>
  )
}
