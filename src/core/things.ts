import type { Pt } from './geom.ts'
import { measure, type Model } from './models.ts'

/** `own` holds things made by description; see models.ts. */
export type ThingGroup = 'harbour' | 'cargo' | 'craft' | 'yard' | 'street' | 'guard' | 'country' | 'south' | 'gothic' | 'north' | 'east' | 'fable'
export const THING_GROUPS: Record<ThingGroup, string> = {
  harbour: 'Порт и берег', cargo: 'Грузы и повозки', craft: 'Мастерские', yard: 'Дворы', street: 'Улицы и площадь', guard: 'Стража', country: 'Поля и дороги',
  south: 'Пустыня и острова', gothic: 'Порт и готика', north: 'Дерево, фьорд и горы', east: 'Дальний Восток', fable: 'Сказочные',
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
  crane: spec('harbour', 'Портовый кран', 2.3, 2.3, 2), derrick: spec('harbour', 'Подъёмная стрела', 0.7, 0.7, 2),
  barge: spec('harbour', 'Речная барка', 2.1, 8, 2, { water: true, variants: 4 }), ship: spec('harbour', 'Парусная лодка', 1.4, 4.2, 2, { water: true, variants: 4 }), cog: spec('harbour', 'Когг', 3.5, 11.5, 2, { water: true, variants: 4 }), carrack: spec('harbour', 'Каракка', 4.6, 18.5, 2, { water: true, variants: 4 }), galley: spec('harbour', 'Галера', 5.2, 18, 2, { water: true, variants: 4 }), boat: spec('harbour', 'Лодка', 0.95, 2.8, 1, { water: true, variants: 4 }), ferry: spec('harbour', 'Паромная баржа', 1.7, 4.8, 2, { water: true }),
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

  // Of one style or tale; they take the places of ordinary things, see build/things/local.ts.
  jar: spec('south', 'Большой кувшин', 0.38, 0.38, 0, { variants: 4 }), amphorae: spec('south', 'Амфоры', 0.8, 0.95), rugs: spec('south', 'Ковры на жерди', 0.3, 1.9, 1, { variants: 3 }), lowtable: spec('south', 'Столик с подушками', 0.9, 0.95), camel: spec('south', 'Верблюд', 0.6, 1.25, 1, { variants: 2 }),
  palmpot: spec('south', 'Пальма в кадке', 0.35, 0.35), spices: spec('south', 'Лоток со специями', 0.5, 1.25), donkey: spec('south', 'Ослик с поклажей', 0.42, 0.95, 0, { variants: 2 }), blooms: spec('south', 'Цветы в белом горшке', 0.35, 0.35, 0, { variants: 2 }), octopus: spec('south', 'Осьминоги на сушке', 0.4, 1.4), column: spec('south', 'Обломок колонны', 0.3, 0.3),

  herring: spec('gothic', 'Сельдь в бочках', 0.8, 0.95), chest: spec('gothic', 'Сундук', 0.4, 0.48), tulips: spec('gothic', 'Тюльпаны', 0.35, 0.35, 0, { variants: 3 }), cheese: spec('gothic', 'Головки сыра', 0.48, 1.25), cannon: spec('gothic', 'Пушка', 0.6, 1.2, 1), bollard: spec('gothic', 'Швартовая тумба', 0.28, 0.28),
  gargoyle: spec('gothic', 'Горгулья', 0.45, 0.45, 1), gibbet: spec('gothic', 'Железная клетка', 0.9, 0.9, 1), coffins: spec('gothic', 'Гробы', 0.48, 1.1), ravens: spec('gothic', 'Столб с вороном', 0.28, 0.28), tomb: spec('gothic', 'Саркофаг', 0.85, 1.2), thorns: spec('gothic', 'Терновник в кадке', 0.35, 0.35),

  sledge: spec('north', 'Сани', 0.48, 1.1), samovar: spec('north', 'Стол с самоваром', 0.9, 0.95), idol: spec('north', 'Резной столб', 0.3, 0.3, 1, { variants: 2 }), mushrooms: spec('north', 'Связки грибов', 0.3, 1.9), birch: spec('north', 'Туеса с ягодами', 0.45, 0.7),
  drakkar: spec('north', 'Драккар', 1.4, 4.2, 2, { water: true, variants: 3 }), shields: spec('north', 'Щиты и топоры', 0.35, 1), stockfish: spec('north', 'Вешала с треской', 0.45, 1.45, 1), furs: spec('north', 'Меха на жерди', 0.3, 1.1), runestone: spec('north', 'Рунный камень', 0.3, 0.3, 1, { variants: 2 }),
  orecart: spec('north', 'Вагонетка с рудой', 0.48, 1.1, 0, { variants: 2 }), cairn: spec('north', 'Пирамидка из камней', 0.3, 0.3), goat: spec('north', 'Коза', 0.3, 0.65, 0, { variants: 3 }), picks: spec('north', 'Кирки и лопаты', 0.35, 0.95),

  paperlamp: spec('east', 'Бумажный фонарь', 0.2, 0.2, 1), bonsai: spec('east', 'Деревце в горшке', 0.35, 0.35), teatable: spec('east', 'Чайный столик', 0.9, 0.95), lion: spec('east', 'Каменный лев', 0.45, 0.45, 1), rickshaw: spec('east', 'Коляска', 0.5, 1.15), ricebales: spec('east', 'Рисовые тюки', 0.9, 1.1), junk: spec('east', 'Джонка', 1.4, 4.2, 2, { water: true, variants: 3 }), gong: spec('east', 'Гонг', 0.3, 0.65),

  elfstatue: spec('fable', 'Статуя эльфийки', 0.42, 0.42, 1), swanboat: spec('fable', 'Лодка-лебедь', 0.95, 2.8, 1, { water: true }), leafarch: spec('fable', 'Арка с листвой', 0.3, 1.2, 1), harp: spec('fable', 'Арфа', 0.28, 0.6), deer: spec('fable', 'Олень', 0.35, 0.9, 0, { variants: 2 }),
  dwarfidol: spec('fable', 'Каменный предок', 0.45, 0.45, 1), runeanvil: spec('fable', 'Рунная наковальня', 0.4, 0.45), alekeg: spec('fable', 'Эль на козлах', 0.55, 1.3), boiler: spec('fable', 'Паровой котёл', 0.68, 0.68, 1), ingots: spec('fable', 'Слитки', 0.42, 0.5),
  books: spec('fable', 'Стопки книг', 0.42, 0.5), potions: spec('fable', 'Лоток с зельями', 0.5, 1.2), alembic: spec('fable', 'Перегонный куб', 0.65, 0.65), telescope: spec('fable', 'Телескоп', 0.7, 0.7, 1), armillary: spec('fable', 'Небесная сфера', 0.45, 0.45, 1), brooms: spec('fable', 'Стойка с мётлами', 0.25, 1.2),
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

const own = new Map<string, Spec & { text: string }>(), LOST: Spec = { title: 'Своя модель', group: 'street', half: [0.4, 0.4], far: 0 }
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
const PLACES = { h: 'Здание', p: 'Причал', s: 'Площадь', g: 'Ворота', r: 'Дорога', b: 'Берег реки', c: 'Берег моря', f: 'Поле', k: 'Парк', w: 'Перекрёсток', t: 'Мост', x: 'Отдельные предметы' } as const
export const FREE_PLACE = 'x0'
export const isPlace = (key: string): boolean => /^[hpsgrbcfkwxet]\d{1,6}(-\d{1,6})?$/.test(key)
export const houseOf = (key: string): number | null => (/^h\d+$/.test(key) ? Number(key.slice(1)) : null)
export function placeTitle(key: string): string {
  const title = PLACES[key[0] as keyof typeof PLACES] ?? '', n = Number(key.slice(1))
  return 'pg'.includes(key[0]!) ? `${title} ${n + 1}` : title
}

/** Most things a place keeps after editing. */
export const MOST_THINGS = 200
