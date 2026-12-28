import { tr } from '../../core/lang.ts'
import { speaking } from '../words.ts'
import type { Mark } from '../../core/marks.ts'
import type { Brief } from '../../plan/brief.ts'
import type { Edit } from '../../plan/edit.ts'
import type { Job, MarksAnswer, PlanAnswer } from '../plans.worker.ts'

/** Plans are counted beside the page, a few at a time. */
const done = new Map<string, PlanAnswer>(), waiting = new Map<string, ((a: PlanAnswer) => void)[]>(), queue: Job[] = []
const crew = Array.from({ length: Math.max(1, Math.min(3, navigator.hardwareConcurrency - 2)) }, () => ({ worker: speaking(new Worker(new URL('../plans.start.ts', import.meta.url), { type: 'module' })), busy: false }))
let read: ((text: string) => void) | null = null
function next(): void {
  // The first worker remembers the plan being edited, so edits go to it.
  crew.forEach((c, i) => { if (c.busy) return; const k = queue.findIndex(j => !(j.edit || j.marks) || !i); if (k < 0) return; c.busy = true; c.worker.postMessage(queue.splice(k, 1)[0]) })
}
for (const c of crew) c.worker.onmessage = (e: MessageEvent<PlanAnswer | MarksAnswer>) => {
  const got = e.data
  c.busy = false
  if ('marks' in got) { read?.(got.marks); read = null; next(); return }
  if (done.size > 80) done.delete(done.keys().next().value!)
  done.set(got.key, got)
  // An edited plan is the plan of its new brief.
  if (!('error' in got)) done.set(JSON.stringify(got.settled), got)
  waiting.get(got.key)?.forEach(f => f(got))
  waiting.delete(got.key)
  next()
}
/** The plan of a brief when it is ready already. */
export const ready = (b: Brief): PlanAnswer | undefined => done.get(JSON.stringify(b))
export function ask(b: Brief, change?: Edit): Promise<PlanAnswer> {
  const key = JSON.stringify(b) + (change ? JSON.stringify(change) : ''), known = done.get(key)
  if (known) return Promise.resolve(known)
  return new Promise(ok => {
    const w = waiting.get(key)
    if (w) { w.push(ok); return }
    waiting.set(key, [ok])
    queue.push({ key, brief: b, ...(change ? { edit: change } : {}) })
    next()
  })
}
/** Plans nobody waits for any more give way. */
export function forget(): void { for (const j of queue.filter(o => !o.marks)) { waiting.delete(j.key); queue.splice(queue.indexOf(j), 1) } }
/** What the marks point at, in words. Only the last question gets a real answer. */
export function readMarks(brief: Brief, marks: Mark[]): Promise<string> {
  return new Promise(ok => {
    read?.(tr('The marks have changed.'))
    read = ok
    for (const j of queue.filter(o => o.marks)) queue.splice(queue.indexOf(j), 1)
    queue.push({ key: 'marks', brief, marks })
    next()
  })
}
