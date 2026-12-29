import { useSyncExternalStore } from 'react'
import { iconOf } from '../../build/things/icon.ts'
import type { Model } from '../../core/models.ts'
import { thing, type ThingKind } from '../../core/things.ts'
import { cx } from '../ui/controls.tsx'

/** Dots of a side; the largest picture on the screen takes half as many points. */
const SIZE = 112
/** Drawing takes a few milliseconds, so pictures are drawn in turns this long, between which the page stays free. */
const TURN = 8

const usual = new Map<string, string>(), own = new WeakMap<Model, string>(), waiting = new Map<string, () => void>(), told = new Set<() => void>()
let canvas: HTMLCanvasElement | null = null, running = false

function draw(kind: ThingKind, variant: number): string {
  canvas ??= Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
  canvas.getContext('2d')!.putImageData(new ImageData(iconOf(kind, variant, SIZE), SIZE), 0, 0)
  return canvas.toDataURL()
}
function work(): void {
  const end = performance.now() + TURN
  for (const [key, run] of waiting) { waiting.delete(key); run(); if (performance.now() > end) break }
  for (const t of told) t()
  running = waiting.size > 0
  if (running) setTimeout(work)
}
const listen = (f: () => void) => { told.add(f); return () => { told.delete(f) } }

/** A thing as it stands in the city. An own model that was changed gets a new picture. */
export function ThingPicture({ kind, variant = 0, className }: { kind: ThingKind; variant?: number; className?: string }) {
  const { model, variants = 1 } = thing(kind), v = variant % variants, key = `${kind} ${v}`
  const src = useSyncExternalStore(listen, () => (model ? own.get(model) : usual.get(key)))
  if (src === undefined && !waiting.has(key)) {
    waiting.set(key, () => { try { const url = draw(kind, v); if (model) own.set(model, url); else usual.set(key, url) } catch { if (model) own.set(model, ''); else usual.set(key, '') } })
    if (!running) { running = true; setTimeout(work) }
  }
  const box = cx('flex-none rounded-md bg-[#d9d6cc]', className)
  return src ? <img src={src} alt="" draggable={false} className={box} /> : <span aria-hidden="true" className={cx('block', box)} />
}
