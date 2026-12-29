import { tr } from './lang.ts'
import { add, dist, lerp, scale, sub, unit, type Pt, type Ring } from './geom.ts'

/** Ready looks of a building of the plan that has no model of its own. */
export const HALL_FORMS = [
  ['palace', tr('Palace with a forecourt')], ['court', tr('Palace with an inner court')], ['great', tr('Great hall')], ['round', tr('Round hall')], ['townhall', tr('Town hall with a tower')], ['manor', tr('Manor')], ['inn', tr('Inn')], ['barracks', tr('Barracks with a parade yard')], ['arsenal', tr('Arsenal')], ['market', tr('Covered market')], ['guild', tr('Guild hall')], ['customs', tr('Customs house')], ['granary', tr('Granary')], ['keep', tr('Fortress##building')], ['temple', tr('Temple')], ['lighthouse', tr('Lighthouse')], ['dome', tr('Domed temple')], ['arena', tr('Arena')], ['abbey', tr('Monastery with a cloister and a garden')], ['leper', tr('Leper house with a chapel')], ['none', tr('Empty plot')],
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
/** A round of seats with sand in the middle; more than about twice as long as wide it is a race track. */
export const ARENA = { least: 30, size: [96, 116] } as const
/** A round temple under a great dome. */
export const DOME = { least: 26, size: [64, 64] } as const

/** A round hall under a pointed roof. */
export const ROUND = { least: 16, size: [36, 36] } as const

const SIZES: Partial<Record<HallForm, readonly [number, number]>> = { arsenal: [17, 38], market: [18, 32], guild: [16, 22], customs: [18, 24], granary: [15, 32], lighthouse: [16, 16] }
/** Metres from front to back and from side to side, when nobody says. */
export const sizeOf = (form?: HallForm | null): readonly [number, number] => (form === 'abbey' ? ABBEY.size : form === 'barracks' ? BARRACKS.size : form === 'leper' ? LEPER.size : form === 'arena' ? ARENA.size : form === 'dome' ? DOME.size : form === 'round' ? ROUND.size : SIZES[form ?? 'none'] ?? [24, 32])
/** The least side of a lot for a look that needs room; 0 for all others. */
export const leastOf = (form?: HallForm | null): number => (form === 'abbey' ? ABBEY.least : form === 'barracks' ? BARRACKS.least : form === 'leper' ? LEPER.least : form === 'arena' ? ARENA.least : form === 'dome' ? DOME.least : form === 'round' ? ROUND.least : 0)

/** The first word that fits decides. */
const WORDS: readonly (readonly [HallForm, RegExp])[] = [
  ['lighthouse', /(^|[\s«"-])маяк|lighthouse|leuchtturm|leuchtfeuer|(^|\s)phare(\s|$)|(^|\s)faro(\s|$)|(^|\s)farol(\s|$)|latarni\S* morsk|灯塔|灯台/],
  ['arena', /(^|[\s«"-])арен[аеуы]|амфитеатр|колизе|ипподром|(^|\s)цирк|стадион|ристалищ|\barena|amphithea|colosseum|coliseum|hippodrom|\bcircus\b|kolosseum|rennbahn|amphithéâtre|colisée|\bcirque\b|anfiteatr|coliseo|coliseu|hipódromo|amfiteatr|koloseum|hipodrom|竞技场|斗兽场|圆形剧场|赛马场|闘技場|円形劇場|競技場|競馬場/], ['dome', /купол|ротонд|пантеон|\bdomed?\b|rotunda|pantheon|kuppel|rotunde|\bdôme\b|rotonde|panthéon|cúpula|panteón|panteão|kopuł|panteon|圆顶|万神殿|ドーム|円蓋|万神殿/],
  ['round', /кругл\S* (\S+ )?(зал|палат)|\bround ?(hall|house|chamber)|chapter ?house|rund(saal|halle|haus)|runde\S* (saal|halle)|salle ronde|(sala|salón) redond|salão redondo|okrągł\S* (sala|hala)|圆厅|圆形大厅|円形(の)?(大)?(広間|ホール)|円堂/],
  ['leper', /лепроз|прокаж|leper|lazar(et|house)|lepros|aussätzig|léproserie|trędowat|麻风|ハンセン|癩/],  ['abbey', /монаст|аббат|обител|лавра|приорат|abbey|monaster|priory|convent|kloster|abtei|abbaye|monastère|mosteiro|klasztor|opactwo|修道院|僧院/], ['inn', /трактир|таверн|постоял|подворь|гостин|корчм|харчевн|\binn\b|tavern|hostel|gasthaus|gasthof|herberge|wirtshaus|auberge|posada|taberna|mesón|estalagem|gospoda|karczma|zajazd|客栈|旅店|酒馆|宿屋|旅籠|酒場/], ['temple', /храм|собор|церк|святили|часовн|temple|cathedral|church|shrine|minster|tempel|kirche|münster|kathedrale|église|cathédrale|iglesia|catedral|templo|igreja|kościół|katedra|świątynia|教堂|神庙|寺|神殿|教会|大聖堂/],
  ['customs', /таможн|мытн|customs|zollhaus|zollamt|douane|aduana|alfândega|urząd celny|海关|税関/], ['granary', /амбар|зернохран|житниц|granary|speicher|kornhaus|grenier|granero|celeiro|spichlerz|粮仓|穀倉/], ['market', /крыт\S* рынок|торговы\S* ряд|market ?hall|covered market|markthalle|halle au|halles|mercado cubierto|mercado coberto|hala targowa|室内市场|屋根付き市場/], ['guild', /гильди|цех|guild|gilde|zunft|guilde|corporation|gremio|guilda|gildia|cech|行会|ギルド/],
  ['townhall', /ратуш|магистрат|town ?hall|rathaus|hôtel de ville|mairie|ayuntamiento|câmara municipal|prefeitura|ratusz|市政厅|市庁舎/], ['great', /(^|\s)зал(\s|$)|сенат|great hall|senate|große halle|grande salle|gran salón|grande salão|wielka sala|大厅|大広間/], ['barracks', /казарм|гарнизон|barrack|garrison|kaserne|caserne|cuartel|quartel|koszary|兵营|兵舎/], ['arsenal', /арсенал|оружейн|arsenal|armou?ry|zeughaus|armurerie|armería|zbrojownia|军械库|武器庫/], ['keep', /крепост|цитадел|замок|бастион|castle|fortress|citadel|\bkeep\b|festung|burg|forteresse|citadelle|château fort|fortaleza|castillo|castelo|twierdza|zamek|堡垒|城堡|要塞|城塞/],
  ['palace', /двор(ец|ц)|palace|palazzo|château|palast|palais|palacio|palácio|pałac|宫|宮殿/], ['manor', /усадьб|особняк|вилл|поместь|\bдом\b|manor|villa|mansion|herrenhaus|gutshof|manoir|mansión|casa señorial|solar|mansão|dwór|庄园|館|屋敷/],
]
/** Whether a name tells of a building of this kind, in any language of the app. */
export const sounds = (name: string | undefined, form: HallForm): boolean => !!name && !!WORDS.find(([k]) => k === form)?.[1].test(name.toLowerCase())
/** What a building looks like when nobody chose: its name tells, otherwise its size. */
export function formOf({ name = '', size: [deep, wide], form }: { name?: string; size: readonly [number, number]; form?: HallForm }, seed: number): HallForm {
  const said = form ?? WORDS.find(([, w]) => w.test(name.toLowerCase()))?.[0], small = Math.min(deep, wide)
  // On a small lot there is room for its church only.
  if (said === 'abbey') return small < ABBEY.least ? 'temple' : said
  if (said === 'leper') return small < LEPER.least ? 'temple' : said
  if (said === 'barracks') return small < BARRACKS.least ? 'arsenal' : said
  if (said === 'dome') return small < DOME.least ? 'temple' : said
  if (said === 'round') return small < ROUND.least ? 'great' : said
  if (said === 'arena') return small < ARENA.least ? 'great' : said
  if (form) return form
  if (said === 'palace') return small < 24 ? 'manor' : small >= 40 && seed % 3 === 1 ? 'court' : 'palace'
  if (said) return said
  return small >= 34 ? 'palace' : small >= 26 ? 'townhall' : name && small <= 18 ? 'inn' : 'manor'
}
const YARDED: ReadonlySet<HallForm> = new Set(['abbey', 'barracks', 'leper', 'arena', 'lighthouse'])
/** A building with a yard and a garden of its own behind a wall, or a lonely tower: the plan paves nothing around it, and it may stand outside the town. */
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
