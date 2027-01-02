import { tr } from './lang.ts'
import type { Pt } from './geom.ts'
import { measure, type Model } from './models.ts'

/** `own` holds things made by description; see models.ts. */
export type ThingGroup = 'harbour' | 'cargo' | 'craft' | 'yard' | 'street' | 'guard' | 'country' | 'south' | 'gothic' | 'north' | 'east' | 'maya' | 'fable'
export const THING_GROUPS: Record<ThingGroup, string> = {
  harbour: tr('Port and shore'), cargo: tr('Goods and carts'), craft: tr('Workshops'), yard: tr('Yards'), street: tr('Streets and square'), guard: tr('Guards'), country: tr('Fields and roads'),
  south: tr('Desert and islands'), gothic: tr('Port and gothic'), north: tr('Wood, fjord and mountains'), east: tr('China and Japan'), maya: tr('Mesoamerica'), fable: tr('Fairy tale'),
}

interface Spec {
  title: string
  group: ThingGroup
  /** Half depth (away from the wall behind) and half length (along the wall), metres. */
  half: readonly [number, number]
  /** Seen from: 0 = nearby, 1 = a few streets away, 2 = everywhere. */
  far: 0 | 1 | 2
  variants?: number
  /** Low or soft: a walker passes over it. */
  flat?: true
  /** Floats. */
  water?: true
  /** Made by description. */
  model?: Model
}
const spec = (group: ThingGroup, title: string, deep: number, long: number, far: 0 | 1 | 2 = 0, more: Pick<Spec, 'variants' | 'flat' | 'water'> = {}): Spec => ({ title, group, half: [deep, long], far, ...more })

export const THINGS = {
  lighthouse: spec('harbour', tr('Lighthouse'), 4.7, 4.7, 2, { variants: 4 }), crane: spec('harbour', tr('Harbour crane'), 2.3, 2.3, 2), derrick: spec('harbour', tr('Hoist'), 0.7, 0.7, 2),
  barge: spec('harbour', tr('River barge'), 2.1, 8, 2, { water: true, variants: 4 }), ship: spec('harbour', tr('Sailing boat'), 1.4, 4.2, 2, { water: true, variants: 4 }), cog: spec('harbour', tr('Cog##ship'), 3.5, 11.5, 2, { water: true, variants: 4 }), carrack: spec('harbour', tr('Carrack'), 4.6, 18.5, 2, { water: true, variants: 4 }), galley: spec('harbour', tr('Galley'), 5.2, 18, 2, { water: true, variants: 4 }), boat: spec('harbour', tr('Boat'), 0.95, 2.8, 1, { water: true, variants: 4 }), ferry: spec('harbour', tr('Ferry barge'), 1.7, 4.8, 2, { water: true }),
  nets: spec('harbour', tr('Drying nets'), 0.4, 1.7), fishrack: spec('harbour', tr('Dried fish'), 0.45, 1.5), creels: spec('harbour', tr('Wicker traps'), 0.5, 0.8), ropes: spec('harbour', tr('Coils of rope'), 0.45, 0.65, 0, { flat: true }), anchor: spec('harbour', tr('Anchor'), 0.45, 0.85),

  crate: spec('cargo', tr('Crate'), 0.42, 0.5), crates: spec('cargo', tr('Stack of crates'), 0.95, 1.15, 1), barrel: spec('cargo', tr('Barrel'), 0.4, 0.4), barrels: spec('cargo', tr('Group of barrels'), 0.85, 1, 1), kegs: spec('cargo', tr('Barrels on a rack'), 0.55, 1.35),
  sacks: spec('cargo', tr('Sacks'), 0.5, 0.8), bales: spec('cargo', tr('Bales'), 0.95, 1.15, 1, { variants: 3 }), baskets: spec('cargo', tr('Baskets'), 0.45, 0.7), handcart: spec('cargo', tr('Wheelbarrow'), 0.5, 1.15), cart: spec('cargo', tr('Cart'), 0.95, 2.1, 1), wagon: spec('cargo', tr('Covered wagon'), 1.1, 2.5, 1),

  anvil: spec('craft', tr('Anvil'), 0.4, 0.45), grindstone: spec('craft', tr('Grindstone'), 0.45, 0.6), coal: spec('craft', tr('Coal heap'), 0.7, 0.9), wheels: spec('craft', tr('Wheels'), 0.35, 0.95), woodpile: spec('craft', tr('Woodpile'), 0.42, 1.4), logs: spec('craft', tr('Logs##objects'), 0.7, 2, 1),
  boards: spec('craft', tr('Stack of planks'), 0.6, 1.7), sawhorse: spec('craft', tr('Sawhorse with a saw'), 0.5, 0.9), pots: spec('craft', tr('Pots'), 0.5, 1), bricks: spec('craft', tr('Bricks'), 0.45, 0.7), vat: spec('craft', tr('Vat'), 0.7, 0.7, 0, { variants: 4 }), hides: spec('craft', tr('Hides on a frame'), 0.35, 1.15), cauldron: spec('craft', tr('Cauldron over a fire'), 0.7, 0.7),

  trough: spec('yard', tr('Water trough'), 0.38, 1.1), haystack: spec('yard', tr('Haystack'), 1, 1, 1), laundry: spec('yard', tr('Washing on a line'), 0.3, 2, 1, { variants: 3 }), block: spec('yard', tr('Chopping block with an axe'), 0.5, 0.65), coop: spec('yard', tr('Chicken coop'), 0.75, 1.1), hives: spec('yard', tr('Beehives'), 0.4, 1.2),
  well: spec('yard', tr('Well'), 1.25, 1.25, 1),
  bed: spec('yard', tr('Garden bed'), 0.7, 1.6, 0, { flat: true, variants: 2 }), outhouse: spec('yard', tr('Privy'), 0.7, 0.7, 1), dung: spec('yard', tr('Dung heap'), 0.8, 0.9), kennel: spec('yard', tr('Kennel'), 0.55, 0.55), tub: spec('yard', tr('Tub of flowers'), 0.35, 0.35, 0, { variants: 3 }),

  bench: spec('street', tr('Bench'), 0.28, 0.95), table: spec('street', tr('Table with benches'), 0.95, 1), lamp: spec('street', tr('Lamp'), 0.2, 0.2, 1), signpost: spec('street', tr('Signpost'), 0.3, 0.3, 1), board: spec('street', tr('Notice board'), 0.3, 1), stall: spec('street', tr('Market stall'), 1.6, 2, 2, { variants: 5 }),
  clothstall: spec('street', tr('Stall under plain cloth'), 1.6, 2, 2, { variants: 4 }), sailstall: spec('street', tr('Stall under a sail'), 1.6, 2, 2, { variants: 4 }), boardstall: spec('street', tr('Stall under a plank roof'), 1.6, 2, 2, { variants: 3 }), curtainstall: spec('street', tr('Stall with short curtains'), 1.6, 2, 2, { variants: 4 }),
  produce: spec('street', tr('Trays of goods'), 0.5, 1.3, 0, { variants: 2 }), hitch: spec('street', tr('Hitching post'), 0.25, 1.4), pillory: spec('street', tr('Pillory'), 1.05, 1.05, 1), graves: spec('street', tr('Gravestones'), 0.9, 1.3), shrine: spec('street', tr('Wayside cross'), 0.5, 0.5, 1),

  bunting: spec('street', tr('String of flags'), 0.2, 4, 1, { flat: true, variants: 3 }), statue: spec('street', tr('Statue of an angel'), 0.75, 0.75, 1),

  brazier: spec('guard', tr('Brazier'), 0.4, 0.4), weapons: spec('guard', tr('Weapon rack'), 0.35, 1), target: spec('guard', tr('Archery target'), 0.5, 0.6), barricade: spec('guard', tr('Chevaux-de-frise'), 0.65, 1.4, 1), ballista: spec('guard', tr('Ballista'), 1.15, 1.4, 1),

  scarecrow: spec('country', tr('Scarecrow'), 0.4, 0.7, 1), sheaves: spec('country', tr('Sheaves'), 0.9, 1.1, 1), plough: spec('country', tr('Plough'), 0.5, 1.2), milestone: spec('country', tr('Boundary stone'), 0.3, 0.3), tent: spec('country', tr('Tent'), 1.6, 1.6, 2, { variants: 3 }), campfire: spec('country', tr('Campfire'), 0.75, 0.75),
  horse: spec('country', tr('Horse'), 0.42, 1.2, 1, { variants: 4 }), ox: spec('country', tr('Ox'), 0.48, 1.2, 1, { variants: 3 }), sheep: spec('country', tr('Sheep'), 0.32, 0.6, 0, { variants: 2 }), pig: spec('country', tr('Pig'), 0.3, 0.65, 0, { variants: 2 }),

  // Of one style or tale; they take the places of ordinary things, see build/things/local.ts.
  jar: spec('south', tr('Large jar'), 0.38, 0.38, 0, { variants: 4 }), amphorae: spec('south', tr('Amphorae'), 0.8, 0.95), rugs: spec('south', tr('Carpets on a pole'), 0.3, 1.9, 1, { variants: 3 }), lowtable: spec('south', tr('Low table with cushions'), 0.9, 0.95), camel: spec('south', tr('Camel'), 0.6, 1.25, 1, { variants: 2 }),
  palmpot: spec('south', tr('Palm in a tub'), 0.35, 0.35), spices: spec('south', tr('Spice tray'), 0.5, 1.25), donkey: spec('south', tr('Donkey with a load'), 0.42, 0.95, 0, { variants: 2 }), blooms: spec('south', tr('Flowers in a white pot'), 0.35, 0.35, 0, { variants: 2 }), octopus: spec('south', tr('Drying octopuses'), 0.4, 1.4), column: spec('south', tr('Broken column'), 0.3, 0.3),

  herring: spec('gothic', tr('Herring in barrels'), 0.8, 0.95), chest: spec('gothic', tr('Chest'), 0.4, 0.48), tulips: spec('gothic', tr('Tulips'), 0.35, 0.35, 0, { variants: 3 }), cheese: spec('gothic', tr('Wheels of cheese'), 0.48, 1.25), cannon: spec('gothic', tr('Cannon'), 0.6, 1.2, 1), bollard: spec('gothic', tr('Bollard'), 0.28, 0.28),
  gargoyle: spec('gothic', tr('Gargoyle'), 0.45, 0.45, 1), gibbet: spec('gothic', tr('Iron cage'), 0.9, 0.9, 1), coffins: spec('gothic', tr('Coffins'), 0.48, 1.1), ravens: spec('gothic', tr('Post with a raven'), 0.28, 0.28), tomb: spec('gothic', tr('Sarcophagus'), 0.85, 1.2), thorns: spec('gothic', tr('Thornbush in a tub'), 0.35, 0.35),

  sledge: spec('north', tr('Sledge'), 0.48, 1.1), samovar: spec('north', tr('Table with a samovar'), 0.9, 0.95), idol: spec('north', tr('Carved post'), 0.3, 0.3, 1, { variants: 2 }), mushrooms: spec('north', tr('Strings of mushrooms'), 0.3, 1.9), birch: spec('north', tr('Birch-bark boxes of berries'), 0.45, 0.7),
  drakkar: spec('north', tr('Longship'), 1.4, 4.2, 2, { water: true, variants: 3 }), shields: spec('north', tr('Shields and axes'), 0.35, 1), stockfish: spec('north', tr('Racks of cod'), 0.45, 1.45, 1), furs: spec('north', tr('Furs on a pole'), 0.3, 1.1), runestone: spec('north', tr('Runestone'), 0.3, 0.3, 1, { variants: 2 }),
  orecart: spec('north', tr('Mine cart with ore'), 0.48, 1.1, 0, { variants: 2 }), cairn: spec('north', tr('Cairn'), 0.3, 0.3), goat: spec('north', tr('Goat'), 0.3, 0.65, 0, { variants: 3 }), picks: spec('north', tr('Picks and shovels'), 0.35, 0.95),

  paperlamp: spec('east', tr('Paper lantern'), 0.2, 0.2, 1), bonsai: spec('east', tr('Little tree in a pot'), 0.35, 0.35), teatable: spec('east', tr('Tea table'), 0.9, 0.95), lion: spec('east', tr('Stone lion'), 0.45, 0.45, 1), rickshaw: spec('east', tr('Handcart'), 0.5, 1.15), ricebales: spec('east', tr('Rice bales'), 0.9, 1.1), junk: spec('east', tr('Junk##ship'), 1.4, 4.2, 2, { water: true, variants: 3 }), gong: spec('east', tr('Gong'), 0.3, 0.65),

  stela: spec('maya', tr('Carved stela'), 0.35, 0.5, 1, { variants: 2 }), chacmool: spec('maya', tr('Reclining stone figure'), 0.45, 0.72, 1), skullrack: spec('maya', tr('Skull rack'), 0.4, 1, 1), firebowl: spec('maya', tr('Fire bowl on a post'), 0.2, 0.2, 1), metate: spec('maya', tr('Grinding stone with maize'), 0.38, 0.45),
  palmstall: spec('maya', tr('Stall under palm leaves'), 1.6, 2, 2, { variants: 3 }), mats: spec('maya', tr('Goods on a mat'), 0.48, 1.2, 0, { flat: true, variants: 3 }), agave: spec('maya', tr('Agave'), 0.35, 0.35, 0, { variants: 2 }), turkeys: spec('maya', tr('Turkeys'), 0.3, 0.6, 0, { variants: 2 }), canoe: spec('maya', tr('Dugout canoe'), 0.55, 2.8, 1, { water: true, variants: 3 }),

  elfstatue: spec('fable', tr('Elven statue'), 0.42, 0.42, 1), swanboat: spec('fable', tr('Swan boat'), 0.95, 2.8, 1, { water: true }), leafarch: spec('fable', tr('Leafy arch'), 0.3, 1.2, 1), harp: spec('fable', tr('Harp'), 0.28, 0.6), deer: spec('fable', tr('Deer'), 0.35, 0.9, 0, { variants: 2 }),
  dwarfidol: spec('fable', tr('Stone ancestor'), 0.45, 0.45, 1), runeanvil: spec('fable', tr('Rune anvil'), 0.4, 0.45), alekeg: spec('fable', tr('Ale on a rack'), 0.55, 1.3), boiler: spec('fable', tr('Steam boiler'), 0.68, 0.68, 1), ingots: spec('fable', tr('Ingots'), 0.42, 0.5),
  books: spec('fable', tr('Stacks of books'), 0.42, 0.5), potions: spec('fable', tr('Potion tray'), 0.5, 1.2), alembic: spec('fable', tr('Alembic'), 0.65, 0.65), telescope: spec('fable', tr('Telescope'), 0.7, 0.7, 1), armillary: spec('fable', tr('Celestial globe'), 0.45, 0.45, 1), brooms: spec('fable', tr('Broom rack'), 0.25, 1.2),
} satisfies Record<string, Spec>
export type UsualKind = keyof typeof THINGS
/** `own:` and the number of a model. */
export type OwnKind = `own:${string}`
export type ThingKind = UsualKind | OwnKind
export const THING_KINDS = Object.keys(THINGS) as UsualKind[]
export const isUsualThing = (v: unknown): v is UsualKind => typeof v === 'string' && Object.hasOwn(THINGS, v)
export const ownKind = (id: string): OwnKind => `own:${id}`
/** Number of the model behind a kind, or null for an ordinary thing. */
export const modelOf = (k: string): string | null => (k.startsWith('own:') ? k.slice(4) : null)

const own = new Map<string, Spec & { text: string }>(), LOST: Spec = { title: tr('Own model'), group: 'street', half: [0.4, 0.4], far: 0 }
/** Tells this thread how the models of the city look. A kind is only a name, so whoever draws or measures things needs this first. */
export function learnModels(models: Readonly<Record<string, Model>> | undefined): void {
  for (const m of Object.values(models ?? {})) {
    // Copies come from the other thread with every build; the first one stays, with all that was worked out for it.
    const text = JSON.stringify(m)
    if (own.get(m.id)?.text === text) continue
    const { half, high } = measure(m), big = Math.max(...half, high / 2)
    own.set(m.id, { text, title: m.title, group: 'street', half, far: m.sort === 'building' || big > 2.2 ? 2 : big > 1 ? 1 : 0, model: m, ...(high < 0.35 ? { flat: true as const } : {}), ...(m.floats ? { water: true as const } : {}) })
  }
}
export const thing = (k: ThingKind): Spec => { const id = modelOf(k); return id === null ? THINGS[k as UsualKind] : own.get(id) ?? LOST }

/** One object on the map. `turn` is where its front looks, radians from east; `v` picks tone and variant. */
export interface Thing {
  kind: ThingKind
  x: number
  y: number
  turn: number
  v: number
  /** Metres above the bare ground, for things put on a bridge or a wall by hand. */
  up?: number
}
/** A thing in the finished city: which place it belongs to and the height of its foot. */
export interface PlacedThing extends Thing { place: string; z: number; arms?: Arm[] }
/** Board of a signpost: where it points, radians from east. */
export interface Arm { text: string; turn: number }

/** Circles that cover the footprint. */
export function circlesOf({ kind, x, y, turn }: Thing): { at: Pt; r: number }[] {
  const [deep, long] = thing(kind).half
  if (long < deep * 1.25) return [{ at: [x, y], r: Math.max(deep, long) }]
  const n = Math.ceil(long / deep), reach = long - deep, c = Math.cos(turn), s = Math.sin(turn)
  return Array.from({ length: n }, (_, i) => { const t = -reach + (2 * reach * i) / (n - 1); return { at: [x - s * t, y + c * t] as Pt, r: deep } })
}

/** Outline on the ground. */
export function outlineOf({ kind, x, y, turn }: Pick<Thing, 'kind' | 'x' | 'y' | 'turn'>): Pt[] {
  const [deep, long] = thing(kind).half, c = Math.cos(turn), s = Math.sin(turn)
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): Pt => [x + c * a * deep - s * b * long, y + s * a * deep + c * b * long])
}

/** Place keys: a letter for the sort of place and its number on the map. */
const PLACES = { h: tr('Building'), p: tr('Jetty'), s: tr('Square'), g: tr('Gate'), r: tr('Road'), b: tr('River bank'), c: tr('Seashore'), f: tr('Field##farm land'), k: tr('Park'), w: tr('Crossroads'), t: tr('Bridge'), x: tr('Separate objects') } as const
export const FREE_PLACE = 'x0'
export const isPlace = (key: string): boolean => /^[hpsgrbcfkwxet]\d{1,6}(-\d{1,6})?$/.test(key)
export const houseOf = (key: string): number | null => (/^h\d+$/.test(key) ? Number(key.slice(1)) : null)
export function placeTitle(key: string): string {
  const title = PLACES[key[0] as keyof typeof PLACES] ?? '', n = Number(key.slice(1))
  return 'pg'.includes(key[0]!) ? `${title} ${n + 1}` : title
}

/** Most things a place keeps after editing. */
export const MOST_THINGS = 200
