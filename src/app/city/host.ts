import { tr } from '../../core/lang.ts'
import { createContext, useContext } from 'react'
import type { ThingKind } from '../../core/things.ts'
import type { Kind } from '../../core/trades.ts'
import type { Talk } from '../chat/talk.ts'
import type { Source } from '../cities.ts'
import type { Look } from '../graphics.ts'
import type { Marks } from '../marks.ts'
import type { Photo } from '../photo.ts'
import type { Table } from '../table.ts'
import type { Store } from '../ui/store.ts'
import type { Card } from './card.ts'
import type { Handwork } from './handwork.ts'
import type { OwnModels } from './models.ts'
import type { Settings } from './settings.ts'
import type { ThingList } from './things.ts'

/** What the page shows around the city. An empty text means that there is nothing to tell. */
export interface PageState {
  name: string
  facts: string
  /** Where the plan of the open town is, if it has one. */
  plan: string | null
  /** A city is open, so it can be saved. */
  open: boolean
  exporting: boolean
  /** It stands, so it can be walked and photographed. */
  built: boolean
  mode: 'city' | 'walk' | 'photo' | 'table'
  hour: number
  /** The hours go by themselves. */
  running: boolean
  compass: boolean
  busy: boolean
  /** The user has moved the view or chosen a place, so the first hint is not needed any more. */
  moved: boolean
  warning: string
  told: string
  /** What the next click in the city is for. */
  prompt: string
  /** A file hangs over the page. */
  dropping: boolean
}
export const FIRST_PAGE: PageState = { name: tr('Loading…'), facts: '', plan: null, open: false, exporting: false, built: false, mode: 'city', hour: 15, running: false, compass: true, busy: false, moved: false, warning: '', told: '', prompt: '', dropping: false }

/** What the buttons of the page do in the city. */
export interface Actions {
  /** Go to the next building or thing of a kind. */
  find: (kind: Kind) => void
  findThing: (kind: ThingKind) => void
  /** Put one anywhere in the city. */
  putThing: (kind: ThingKind) => void
  /** Ends the wait for a click. */
  cancel: () => void
  openPlace: (place: string) => void
  placeName: (place: string) => string
  dropEdits: () => void
  overview: () => void
  /** Below one is nearer. */
  zoom: (by: number) => void
  /** To another way of seeing the city. */
  go: (mode: PageState['mode']) => void
  /** The button for those who have no keys. */
  forward: (on: boolean) => void
  compass: () => void
  hour: (h: number) => void
  run: () => void
  save: () => void
  saveModel: () => void
  open: (s: Promise<Source>) => Promise<unknown>
  /** The panel became wider or narrower. */
  resized: (width: number) => void
}
export interface City {
  page: Store<PageState>
  settings: Settings
  things: ThingList
  own: OwnModels
  card: Card
  hand: Handwork
  photo: Photo
  table: Table
  /** The filter of the picture. */
  look: Store<Look>
  talk: Talk
  marks: Marks
  act: Actions
}
export const CityContext = createContext<City | null>(null)
export const useCity = (): City => useContext(CityContext)!
