import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'

/** The plan and the city are two views of one document. Each keeps its state while the other one is on the screen, so going over does not load anything anew. */
export type ViewId = 'scene' | 'plan'
export interface View {
  /** Comes onto the screen and shows what the address asks for. The address is already in place. */
  enter: (url: URL) => void
  /** Leaves the screen and keeps still until it is back. */
  leave: () => void
  /** Something is under way that must not be left alone. */
  busy?: () => boolean
}
const LOAD: Record<ViewId, () => Promise<{ view: View }>> = { scene: () => import('./main.ts'), plan: () => import('./plan/page.tsx') }
const PLAN = '/plan.html', SCENE = new Set(['/', '/index.html'])

let root: Root | null = null, now: ViewId | null = null, step = 0
/** Where the page is: only the view on the screen may write the address, and the way back needs it. */
let here = ''
const ready: Partial<Record<ViewId, View>> = {}

/** Whether this view is on the screen, so that the keys and the address are its own. */
export const onScreen = (id: ViewId): boolean => now === id
/** Puts the controls of a view onto the page at once; those of the other one go. */
export function stage(node: ReactNode): void { flushSync(() => (root ??= createRoot(document.querySelector('#page')!)).render(node)) }
/** Writes what a view shows into the address. Work that ends after the view was left writes nothing. */
export function address(id: ViewId, path: string): void {
  if (now !== id) return
  history.replaceState(null, '', path)
  here = location.href
}

/** Which view an address of this app belongs to. */
export function viewOf(url: URL): ViewId | null { return url.origin !== location.origin ? null : url.pathname === PLAN ? 'plan' : SCENE.has(url.pathname) ? 'scene' : null }

async function show(url: URL): Promise<void> {
  const to = viewOf(url) ?? 'scene', mine = ++step, was = now
  here = location.href
  // From here on the old view does not touch the address any more.
  now = to
  let view = ready[to]
  if (!view) {
    document.body.setAttribute('aria-busy', 'true')
    // A site that was renewed meanwhile does not have the old files any more: the address then opens as a page.
    try { view = ready[to] = (await LOAD[to]()).view } catch (e) { if (was) { location.reload(); return } throw e } finally { document.body.removeAttribute('aria-busy') }
    if (mine !== step) return
  }
  for (const [id, v] of Object.entries(ready)) if (id !== to) v.leave()
  document.body.dataset.view = to
  view.enter(url)
}

/** Goes to an address of this app without loading the page. */
export function go(href: string): void {
  if (now && ready[now]?.busy?.()) return
  const url = new URL(href, location.href)
  history.pushState(null, '', url)
  void show(url)
}

/** Shows the view of the address, and takes over the links between the views and the buttons of the browser. */
export async function begin(): Promise<void> {
  document.addEventListener('click', e => {
    const a = (e.target as Element).closest?.('a')
    if (!a?.href || a.target || a.hasAttribute('download') || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !viewOf(new URL(a.href))) return
    e.preventDefault()
    go(a.href)
  })
  // Also when somebody writes another hash into the address.
  addEventListener('popstate', () => { if (location.href === here) return; if (now && ready[now]?.busy?.()) { history.pushState(null, '', here); return } void show(new URL(location.href)) })
  await show(new URL(location.href))
}
/** Loads the heavy part of the city ahead, once the plan has nothing else to do. */
export function warm(): void { void import('./scene.ts').catch(() => { /* it is asked for again when it is needed */ }) }
