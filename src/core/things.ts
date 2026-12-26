import type { Pt } from './geom.ts'

export type ThingGroup = 'harbour' | 'cargo' | 'craft' | 'yard' | 'street' | 'guard' | 'country'
export const THING_GROUPS: Record<ThingGroup, string> = {
  harbour: 'Порт и берег', cargo: 'Грузы и повозки', craft: 'Мастерские', yard: 'Дворы', street: 'Улицы и площадь', guard: 'Стража', country: 'Поля и дороги',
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
}
const spec = (group: ThingGroup, title: string, deep: number, long: number, far: 0 | 1 | 2 = 0, more: Pick<Spec, 'variants' | 'flat' | 'water'> = {}): Spec => ({ title, group, half: [deep, long], far, ...more })

export const THINGS = {
  crane: spec('harbour', 'Портовый кран', 2.3, 2.3, 2), derrick: spec('harbour', 'Подъёмная стрела', 0.7, 0.7, 2),
  ship: spec('harbour', 'Парусная лодка', 1.4, 4.2, 2, { water: true, variants: 4 }), boat: spec('harbour', 'Лодка', 0.95, 2.8, 1, { water: true, variants: 4 }),
  nets: spec('harbour', 'Сети на сушке', 0.4, 1.7), fishrack: spec('harbour', 'Вяленая рыба', 0.45, 1.5), creels: spec('harbour', 'Плетёные ловушки', 0.5, 0.8), ropes: spec('harbour', 'Бухты каната', 0.45, 0.65, 0, { flat: true }), anchor: spec('harbour', 'Якорь', 0.45, 0.85),

  crate: spec('cargo', 'Ящик', 0.42, 0.5), crates: spec('cargo', 'Штабель ящиков', 0.95, 1.15, 1), barrel: spec('cargo', 'Бочка', 0.4, 0.4), barrels: spec('cargo', 'Бочки группой', 0.85, 1, 1), kegs: spec('cargo', 'Бочки на козлах', 0.55, 1.35),
  sacks: spec('cargo', 'Мешки', 0.5, 0.8), bales: spec('cargo', 'Тюки', 0.95, 1.15, 1, { variants: 3 }), baskets: spec('cargo', 'Корзины', 0.45, 0.7), handcart: spec('cargo', 'Тачка', 0.5, 1.15), cart: spec('cargo', 'Телега', 0.95, 2.1, 1), wagon: spec('cargo', 'Крытый воз', 1.1, 2.5, 1),

  anvil: spec('craft', 'Наковальня', 0.4, 0.45), grindstone: spec('craft', 'Точило', 0.45, 0.6), coal: spec('craft', 'Куча угля', 0.7, 0.9), wheels: spec('craft', 'Колёса', 0.35, 0.95), woodpile: spec('craft', 'Поленница', 0.42, 1.4), logs: spec('craft', 'Брёвна', 0.7, 2, 1),
  boards: spec('craft', 'Штабель досок', 0.6, 1.7), sawhorse: spec('craft', 'Козлы с пилой', 0.5, 0.9), pots: spec('craft', 'Горшки', 0.5, 1), bricks: spec('craft', 'Кирпичи', 0.45, 0.7), vat: spec('craft', 'Чан', 0.7, 0.7, 0, { variants: 4 }), hides: spec('craft', 'Шкуры на раме', 0.35, 1.15), cauldron: spec('craft', 'Котёл над огнём', 0.7, 0.7),

  trough: spec('yard', 'Корыто с водой', 0.38, 1.1), haystack: spec('yard', 'Стог сена', 1, 1, 1), laundry: spec('yard', 'Бельё на верёвке', 0.3, 2, 1, { variants: 3 }), block: spec('yard', 'Колода с топором', 0.5, 0.65), coop: spec('yard', 'Курятник', 0.75, 1.1), hives: spec('yard', 'Ульи', 0.4, 1.2),
  bed: spec('yard', 'Грядка', 0.7, 1.6, 0, { flat: true, variants: 2 }), outhouse: spec('yard', 'Нужник', 0.7, 0.7, 1), dung: spec('yard', 'Навозная куча', 0.8, 0.9), kennel: spec('yard', 'Конура', 0.55, 0.55), tub: spec('yard', 'Кадка с цветами', 0.35, 0.35, 0, { variants: 3 }),

  bench: spec('street', 'Скамья', 0.28, 0.95), table: spec('street', 'Стол со скамьями', 0.95, 1), lamp: spec('street', 'Фонарь', 0.2, 0.2, 1), signpost: spec('street', 'Указатель', 0.3, 0.3, 1), board: spec('street', 'Доска объявлений', 0.3, 1), stall: spec('street', 'Торговый прилавок', 1.6, 2, 2, { variants: 5 }),
  produce: spec('street', 'Лотки с товаром', 0.5, 1.3, 0, { variants: 2 }), hitch: spec('street', 'Коновязь', 0.25, 1.4), pillory: spec('street', 'Позорный столб', 1.05, 1.05, 1), graves: spec('street', 'Надгробия', 0.9, 1.3), shrine: spec('street', 'Придорожный крест', 0.5, 0.5, 1),

  brazier: spec('guard', 'Жаровня', 0.4, 0.4), weapons: spec('guard', 'Стойка с оружием', 0.35, 1), target: spec('guard', 'Мишень', 0.5, 0.6), barricade: spec('guard', 'Рогатки', 0.65, 1.4, 1),

  scarecrow: spec('country', 'Пугало', 0.4, 0.7, 1), sheaves: spec('country', 'Снопы', 0.9, 1.1, 1), plough: spec('country', 'Плуг', 0.5, 1.2), milestone: spec('country', 'Межевой камень', 0.3, 0.3), tent: spec('country', 'Палатка', 1.6, 1.6, 2, { variants: 3 }), campfire: spec('country', 'Костёр', 0.75, 0.75),
} satisfies Record<string, Spec>
export type ThingKind = keyof typeof THINGS
export const THING_KINDS = Object.keys(THINGS) as ThingKind[]
export const thing = (k: ThingKind): Spec => THINGS[k]
export const isThing = (v: unknown): v is ThingKind => typeof v === 'string' && Object.hasOwn(THINGS, v)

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
  const [deep, long] = THINGS[kind].half
  if (long < deep * 1.25) return [{ at: [x, y], r: Math.max(deep, long) }]
  const n = Math.ceil(long / deep), reach = long - deep, c = Math.cos(turn), s = Math.sin(turn)
  return Array.from({ length: n }, (_, i) => { const t = -reach + (2 * reach * i) / (n - 1); return { at: [x - s * t, y + c * t] as Pt, r: deep } })
}

/** Place keys: a letter for the sort of place and its number on the map. */
const PLACES = { h: 'Здание', p: 'Причал', s: 'Площадь', g: 'Ворота', r: 'Дорога', b: 'Берег реки', c: 'Берег моря', f: 'Поле', k: 'Парк', w: 'Перекрёсток', x: 'Отдельные предметы' } as const
export const FREE_PLACE = 'x0'
export const isPlace = (key: string): boolean => /^[hpsgrbcfkwx]\d{1,6}(-\d{1,6})?$/.test(key)
export const houseOf = (key: string): number | null => (key[0] === 'h' ? Number(key.slice(1)) : null)
export function placeTitle(key: string): string {
  const title = PLACES[key[0] as keyof typeof PLACES] ?? '', n = Number(key.slice(1))
  return 'pg'.includes(key[0]!) ? `${title} ${n + 1}` : title
}

/** Most things a place keeps after editing. */
export const MOST_THINGS = 200
