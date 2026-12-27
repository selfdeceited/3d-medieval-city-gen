import type { Ring } from './geom.ts'

/** Ready looks of a building of the plan that has no model of its own. */
export const HALL_FORMS = [
  ['palace', 'Дворец с парадным двором'], ['court', 'Дворец с внутренним двором'], ['great', 'Большой зал'], ['townhall', 'Ратуша с башней'], ['manor', 'Усадьба'], ['inn', 'Постоялый двор'], ['keep', 'Крепость'], ['temple', 'Храм'], ['none', 'Пустое место'],
] as const
export type HallForm = (typeof HALL_FORMS)[number][0]
/** A building of the plan that the scene draws itself. Its front is between the second and the third corner. */
export interface HallShape { ring: Ring; form: Exclude<HallForm, 'none'>; /** Neighbours in number always differ in their roofs. */ seed: number }

/** The first word that fits decides. */
const WORDS: readonly (readonly [HallForm, RegExp])[] = [
  ['inn', /трактир|таверн|постоял|подворь|гостин|корчм|харчевн|\binn\b|tavern|hostel/], ['temple', /храм|собор|церк|аббат|монаст|святили|часовн|temple|cathedral|church|abbey|shrine|minster/],
  ['townhall', /ратуш|магистрат|гильди|town ?hall|guild/], ['great', /(^|\s)зал(\s|$)|сенат|great hall|senate/], ['keep', /крепост|цитадел|замок|бастион|казарм|арсенал|castle|fortress|citadel|\bkeep\b/],
  ['palace', /двор(ец|ц)|palace|palazzo|château/], ['manor', /усадьб|особняк|вилл|поместь|\bдом\b|manor|villa|mansion/],
]
/** What a building looks like when nobody chose: its name tells, otherwise its size. */
export function formOf({ name = '', size: [deep, wide], form }: { name?: string; size: readonly [number, number]; form?: HallForm }, seed: number): HallForm {
  if (form) return form
  const said = WORDS.find(([, w]) => w.test(name.toLowerCase()))?.[0], small = Math.min(deep, wide)
  if (said === 'palace') return small < 24 ? 'manor' : small >= 40 && seed % 3 === 1 ? 'court' : 'palace'
  if (said) return said
  return small >= 34 ? 'palace' : small >= 26 ? 'townhall' : name && small <= 18 ? 'inn' : 'manor'
}
