import { Worker } from 'node:worker_threads'
import type { PlanAsk, PlanReply } from './planner.ts'

const PATIENCE = 120_000
let worker: Worker | null = null, sequence = 0
const waiting = new Map<number, (r: PlanReply) => void>()

function drop(reason: string): void {
  void worker?.terminate()
  worker = null
  for (const done of waiting.values()) done({ error: reason })
  waiting.clear()
}

/** Asks the planning thread. It starts with the first question and does not keep the server alive. */
export function planned(ask: PlanAsk): Promise<PlanReply> {
  if (!worker) {
    worker = new Worker(new URL('./planner.ts', import.meta.url))
    worker.unref()
    worker.on('message', ({ id, reply }: { id: number; reply: PlanReply }) => { waiting.get(id)?.(reply); waiting.delete(id) })
    worker.on('error', e => { console.error(e); drop('Построение планов остановилось. Попробуйте ещё раз.') })
  }
  const id = ++sequence
  return new Promise(ok => {
    const late = setTimeout(() => drop('План строился слишком долго. Уменьшите город.'), PATIENCE)
    waiting.set(id, r => { clearTimeout(late); ok(r) })
    worker!.postMessage({ id, ask })
  })
}
