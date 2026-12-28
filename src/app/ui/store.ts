import { useSyncExternalStore } from 'react'

/** State that lives beside the components: plain code changes it, and the components that watch it show it again. */
export class Store<T extends object> {
  now: T
  private readonly seen = new Set<() => void>()
  constructor(first: T) { this.now = first }
  set(part: Partial<T>): void {
    if ((Object.keys(part) as (keyof T)[]).every(k => Object.is(this.now[k], part[k]))) return
    this.now = { ...this.now, ...part }
    this.seen.forEach(f => f())
  }
  readonly watch = (f: () => void): (() => void) => { this.seen.add(f); return () => { this.seen.delete(f) } }
}
/** One piece of the state: the component is drawn again only when this piece is another one. */
export const usePart = <T extends object, P>(s: Store<T>, take: (now: T) => P): P => useSyncExternalStore(s.watch, () => take(s.now))
export const useStore = <T extends object>(s: Store<T>): T => useSyncExternalStore(s.watch, () => s.now)
