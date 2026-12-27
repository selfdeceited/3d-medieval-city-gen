import { add, dist, lerp, scale, sub, unit, type Pt, type Ring } from './geom.ts'

/** Ready looks of a building of the plan that has no model of its own. */
export const HALL_FORMS = [
  ['palace', 'Дворец с парадным двором'], ['court', 'Дворец с внутренним двором'], ['great', 'Большой зал'], ['townhall', 'Ратуша с башней'], ['manor', 'Усадьба'], ['inn', 'Постоялый двор'], ['barracks', 'Казармы с плацем'], ['arsenal', 'Арсенал'], ['market', 'Крытый рынок'], ['guild', 'Дом гильдии'], ['customs', 'Таможня'], ['granary', 'Зернохранилище'], ['keep', 'Крепость'], ['temple', 'Храм'], ['abbey', 'Монастырь с двором и садом'], ['leper', 'Лепрозорий с часовней'], ['none', 'Пустое место'],
] as const
export type HallForm = (typeof HALL_FORMS)[number][0]
/** A building of the plan that the scene draws itself. Its front is between the second and the third corner. */
export interface HallShape { ring: Ring; form: Exclude<HallForm, 'none'>; /** Neighbours in number always differ in their roofs. */ seed: number; name?: string }

/** A place on the ground of a building: u to the front, v to the left, from its middle. */
export class Lot {
  readonly at: Pt
  readonly d: Pt
  readonly n: Pt
  /** Half of the depth and of the width. */
  readonly D: number
  readonly W: number
  constructor([a, b, c]: Ring) { this.d = unit(sub(b!, a!)); this.n = [-this.d[1], this.d[0]]; this.D = dist(a!, b!) / 2; this.W = dist(b!, c!) / 2; this.at = lerp(a!, c!, 0.5) }
  p(u: number, v: number): Pt { return add(this.at, add(scale(this.d, u), scale(this.n, v))) }
  /** Its walls look right, to the front, left and back, in this order. */
  box(u0: number, u1: number, v0: number, v1: number): Ring { return [this.p(u0, v0), this.p(u1, v0), this.p(u1, v1), this.p(u0, v1)] }
  ring(...uv: readonly (readonly [number, number])[]): Ring { return uv.map(([u, v]) => this.p(u, v)) }
}

/** The smallest side a monastery needs for its yard, and the size it gets when nobody says. */
export const ABBEY = { least: 46, size: [68, 58] } as const
/** The same for the parade ground of barracks. */
export const BARRACKS = { least: 34, size: [50, 46] } as const
/** And for the cabins and the chapel of a leper house. */
export const LEPER = { least: 28, size: [36, 38] } as const

const SIZES: Partial<Record<HallForm, readonly [number, number]>> = { arsenal: [17, 38], market: [18, 32], guild: [16, 22], customs: [18, 24], granary: [15, 32] }
/** Metres from front to back and from side to side, when nobody says. */
export const sizeOf = (form?: HallForm | null): readonly [number, number] => (form === 'abbey' ? ABBEY.size : form === 'barracks' ? BARRACKS.size : form === 'leper' ? LEPER.size : SIZES[form ?? 'none'] ?? [24, 32])
/** The least side of a lot with a yard of its own; 0 for all others. */
export const leastOf = (form?: HallForm | null): number => (form === 'abbey' ? ABBEY.least : form === 'barracks' ? BARRACKS.least : form === 'leper' ? LEPER.least : 0)

/** The first word that fits decides. */
const WORDS: readonly (readonly [HallForm, RegExp])[] = [
  ['leper', /лепроз|прокаж|leper|lazar(et|house)/],  ['abbey', /монаст|аббат|обител|лавра|приорат|abbey|monaster|priory|convent/], ['inn', /трактир|таверн|постоял|подворь|гостин|корчм|харчевн|\binn\b|tavern|hostel/], ['temple', /храм|собор|церк|святили|часовн|temple|cathedral|church|shrine|minster/],
  ['customs', /таможн|мытн|customs/], ['granary', /амбар|зернохран|житниц|granary/], ['market', /крыт\S* рынок|торговы\S* ряд|market ?hall|covered market/], ['guild', /гильди|цех|guild/],
  ['townhall', /ратуш|магистрат|town ?hall/], ['great', /(^|\s)зал(\s|$)|сенат|great hall|senate/], ['barracks', /казарм|гарнизон|barrack|garrison/], ['arsenal', /арсенал|оружейн|arsenal|armou?ry/], ['keep', /крепост|цитадел|замок|бастион|castle|fortress|citadel|\bkeep\b/],
  ['palace', /двор(ец|ц)|palace|palazzo|château/], ['manor', /усадьб|особняк|вилл|поместь|\bдом\b|manor|villa|mansion/],
]
/** What a building looks like when nobody chose: its name tells, otherwise its size. */
export function formOf({ name = '', size: [deep, wide], form }: { name?: string; size: readonly [number, number]; form?: HallForm }, seed: number): HallForm {
  const said = form ?? WORDS.find(([, w]) => w.test(name.toLowerCase()))?.[0], small = Math.min(deep, wide)
  // On a small lot there is room for its church only.
  if (said === 'abbey') return small < ABBEY.least ? 'temple' : said
  if (said === 'leper') return small < LEPER.least ? 'temple' : said
  if (said === 'barracks') return small < BARRACKS.least ? 'arsenal' : said
  if (form) return form
  if (said === 'palace') return small < 24 ? 'manor' : small >= 40 && seed % 3 === 1 ? 'court' : 'palace'
  if (said) return said
  return small >= 34 ? 'palace' : small >= 26 ? 'townhall' : name && small <= 18 ? 'inn' : 'manor'
}
const YARDED: ReadonlySet<HallForm> = new Set(['abbey', 'barracks', 'leper'])
/** A building with a yard and a garden of its own behind a wall: the plan paves nothing around it, and it may stand outside the town. */
export const isPrecinct = (h: { name?: string; size: readonly [number, number]; form?: HallForm; model?: string }): boolean => !h.model && YARDED.has(formOf(h, 0))
export const isAbbey = (h: { name?: string; size: readonly [number, number]; form?: HallForm; model?: string }): boolean => !h.model && formOf(h, 0) === 'abbey'
export const titleOf = (form: HallForm): string => HALL_FORMS.find(([k]) => k === form)![1]
/** Ready looks that fit on a lot. */
export function formsFor(ring: Ring): [HallShape['form'], string][] {
  const { D, W } = new Lot(ring), least = 2 * Math.min(D, W)
  return HALL_FORMS.flatMap(([k, title]) => (k !== 'none' && least >= leastOf(k) ? [[k, title]] : []))
}
/** Buildings with the looks that the user chose. A look that does not fit is left out. */
export const reformed = (built: readonly HallShape[], chosen: Readonly<Record<string, HallShape['form']>>): HallShape[] => built.map((h, i) => { const form = chosen[i]; return form && formsFor(h.ring).some(([k]) => k === form) ? { ...h, form } : h })
/** The number that tells buildings of one town apart. */
export const hallSeed = (town: number, wish: number): number => (town % 1000) + wish
