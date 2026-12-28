import { dist, type Pt, type Ring } from '../core/geom.ts'
import type { Thing, UsualKind } from '../core/things.ts'
import { UNIT, type Item, type Kings } from './read.ts'

/** Several kinds stand for one drawing by the letter at the end of its name. `ahead` stands in the shafts. */
interface Rule { kinds: readonly UsualKind[]; ahead?: UsualKind; /** Metres that a floating thing is lifted by when it lies on land. */ beached?: number }
const one = (...kinds: UsualKind[]): Rule => ({ kinds })
const RULES: readonly (readonly [RegExp, Rule])[] = [
  [/^market_stall_/, one('stall')], [/^tent_/, one('tent')], [/^crate_single_/, one('crate')], [/^crate_/, one('crates', 'barrels', 'crates', 'sacks')],
  [/^horse_cart_[a-z]b$|^ox_cart_[a-z]b$/, one('cart')], [/^horse_cart_/, { kinds: ['cart'], ahead: 'horse' }], [/^ox_cart_/, { kinds: ['cart'], ahead: 'ox' }], [/^horse carriage/, { kinds: ['wagon'], ahead: 'horse' }], [/^hand_cart_/, one('handcart')],
  [/^ship_a_[bd]/, { kinds: ['cog'], beached: 1.5 }], [/^ship_|^steamboat/, { kinds: ['carrack'], beached: 1.8 }], [/^ship under construction/, { kinds: ['cog'], beached: 1.5 }], [/^boat_[ef]|sailing raft/, { kinds: ['ship'], beached: 0.7 }], [/^boat_|^rowboat/, { kinds: ['boat'], beached: 0.3 }], [/^drakkar/, { kinds: ['drakkar'], beached: 0.7 }],
  [/^crane_c/, one('crane')], [/^crane_/, one('derrick')], [/^well_/, one('well')], [/^wood_pile_/, one('woodpile')], [/^trunk_/, one('logs')], [/^tool_axe/, one('block')], [/^anvil_/, one('anvil')], [/^campfire_/, one('campfire')],
  [/^straw_stuff_/, one('haystack', 'sheaves')], [/^goods_/, one('sacks', 'baskets')], [/^table_/, one('table')], [/^cloth_rope_/, one('laundry')], [/^flag_rope_/, one('bunting')],
  [/^horse_/, one('horse')], [/^ox_/, one('ox')], [/^sheep/, one('sheep')], [/^pig/, one('pig')], [/^training dummy/, one('target')], [/^cage/, one('gibbet')], [/^ballista/, one('ballista')], [/^angel sta/, one('statue')],
]
const ruleOf = (kind: string): Rule | undefined => RULES.find(([r]) => r.test(kind))?.[1]
const FLOATS: ReadonlySet<UsualKind> = new Set(['cog', 'carrack', 'ship', 'boat', 'drakkar'])

/** Side of the squares of land whose things are kept together, metres, and the most of them in one list. */
const SIDE = 60, MOST = 150
/** From the middle of a cart to the middle of the animal before it. */
const SHAFTS = 3.3
/** Treadwheel cranes are far bigger than the drawn ones, so neighbours of one are light hoists. */
const APART = 45
const round = (v: number) => Math.round(v * 1000) / 1000

/** Goods, carts, tents, boats and animals of a map. What stands under a roof is left out: nobody would see it. */
export function thingsOf({ items }: Kings, housed: (p: Pt) => boolean, wet: (p: Pt) => boolean): Thing[][] {
  const cells = new Map<string, Thing[]>(), seen = new Set<string>()
  const put = (t: Thing) => {
    const same = `${t.kind},${Math.round(t.x * 2)},${Math.round(t.y * 2)}`
    if (seen.has(same)) return
    seen.add(same)
    const k = `${Math.floor(t.x / SIDE)},${Math.floor(t.y / SIDE)}`, l = cells.get(k)
    if (l) l.push(t); else cells.set(k, [t])
  }
  const cranes: Pt[] = []
  for (const o of items) {
    const rule = ruleOf(o.kind)
    if (!rule || housed(o.at)) continue
    // Drawn things look north at the angle 0; ours have that side along the wall behind them.
    const letter = o.kind.charCodeAt(o.kind.length - 1), named = rule.kinds[letter % rule.kinds.length]!, kind = named === 'crane' && cranes.some(c => dist(c, o.at) < APART) ? 'derrick' : named, turn = round((((o.turn % 360) + 360) % 360) * (Math.PI / 180)), afloat = wet(o.at)
    if (kind === 'crane') cranes.push(o.at)
    if (afloat !== FLOATS.has(kind) && (afloat || rule.beached === undefined)) continue
    // The shafts of a cart look the other way than its horse.
    put({ kind, x: round(o.at[0]), y: round(o.at[1]), turn: rule.ahead || kind === 'cart' ? round(turn + Math.PI) : turn, v: letter, ...(!afloat && rule.beached !== undefined ? { up: rule.beached } : {}) })
    if (rule.ahead) { const at: Pt = [o.at[0] - Math.sin(turn) * SHAFTS, o.at[1] + Math.cos(turn) * SHAFTS]; if (!housed(at) && !wet(at)) put({ kind: rule.ahead, x: round(at[0]), y: round(at[1]), turn, v: letter }) }
  }
  return [...cells.values()].flatMap(l => Array.from({ length: Math.ceil(l.length / MOST) }, (_, i) => l.slice(i * MOST, (i + 1) * MOST)))
}

/** Round pools and pieces of old wall, which are parts of the land here. */
export const poolsOf = ({ items }: Kings): Ring[] => items.filter(o => /^piscina|^pool\b/.test(o.kind)).map(o => Array.from({ length: 14 }, (_, i): Pt => { const a = (i / 14) * 2 * Math.PI, r = 0.8 * UNIT * o.long; return [o.at[0] + Math.cos(a) * r, o.at[1] + Math.sin(a) * r] }))
export const oldWallsOf = ({ items }: Kings): Pt[][] => items.filter(o => /^ruined wall/.test(o.kind)).map(o => { const a = (o.turn * Math.PI) / 180, l = UNIT * o.long * 0.9; return [[o.at[0] - Math.cos(a) * l, o.at[1] - Math.sin(a) * l], [o.at[0] + Math.cos(a) * l, o.at[1] + Math.sin(a) * l]] })
export const isBush = (o: Item): boolean => /^bush_/.test(o.kind)
export const isSnag = (o: Item): boolean => /^dead tree/.test(o.kind)
