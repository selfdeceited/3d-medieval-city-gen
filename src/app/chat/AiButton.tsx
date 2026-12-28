import { tr } from '../../core/lang.ts'
import { flushSync } from 'react-dom'
import { cx, Icon } from '../ui/controls.tsx'
import { ICONS } from '../ui/icons.ts'
import { useStore } from '../ui/store.ts'
import type { Talk } from './talk.ts'

/** The assistant folded into the corner of the page. It moves while Claude works, so that a folded talk is not forgotten. */
export function AiButton({ talk, className }: { talk: Talk; className?: string }) {
  const { shown, busy } = useStore(talk.state)
  const turn = () => { flushSync(() => talk.show(!shown)); if (!shown) document.querySelector<HTMLElement>('#chat textarea')?.focus() }
  return (
    <button id="ai" type="button" aria-expanded={shown} aria-controls="chat" aria-label={tr('AI assistant')} title={tr('AI assistant')} onClick={turn}
      className={cx('grid flex-none content-center justify-items-center gap-0.5 rounded-xl border border-accent text-xs font-semibold', shown ? 'bg-accent text-on-accent' : 'bg-ink/94 text-accent hover:bg-raised', className)}>
      <Icon d={ICONS.spark} solid weight={0.6} size={20} className={busy ? 'animate-pulse motion-reduce:animate-none' : undefined} />AI
    </button>
  )
}
