import type { Model } from '../core/models.ts'

declare const __SITE__: boolean
/** Whether the page lies on a web host, with nothing but files behind it: no Claude, no MCP, no bridge to watabou's generator. At home the server of the app does all that. */
export const SITE = __SITE__

export const CODE = 'https://github.com/selfdeceited/3d-medieval-city-gen'
/** How to run the app at home. */
export const START = `${CODE}#run-it-at-home`
/** Where the maps that open here are drawn. */
export const WATABOU = 'https://watabou.itch.io/medieval-fantasy-city-generator', KINGS = 'https://store.steampowered.com/app/2498570/Canvas_of_Kings/'
/** Where to thank for the app. Without an address nothing asks for it. */
export const SUPPORT: string | null = 'https://boosty.to/selfdeceited'

const SHELF = 'own-models'
/** The own models for all cities: the server keeps them at home, the browser on the site. */
export async function library(): Promise<Model[]> {
  if (SITE) return JSON.parse(localStorage.getItem(SHELF) ?? '[]') as Model[]
  const r = await fetch('/api/models')
  if (!r.ok) throw new Error(r.statusText)
  return ((await r.json()) as { models: Model[] }).models
}
export async function keepModel(m: Model): Promise<void> {
  if (SITE) localStorage.setItem(SHELF, JSON.stringify([...(await library()).filter(o => o.id !== m.id), m]))
  else await fetch('/api/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) })
}
