import type { Flavour } from '../../core/fantasy.ts'
import { grown } from '../../core/fantasy.ts'
import type { Fronts, Goods } from '../../core/options.ts'
import { Rng } from '../../core/random.ts'
import { isUsualThing, type UsualKind } from '../../core/things.ts'

/** What takes the place of an ordinary thing, and how often. */
type Swaps = Partial<Record<UsualKind, readonly (readonly [UsualKind, number])[]>>

/** "barrel: jar .5, chest .2; table: lowtable .8". A substitute is never larger than the original, so nothing else has to move. */
function swaps(text: string): Swaps {
  const out: Swaps = {}
  for (const part of text.split(';')) {
    const [from, list] = part.split(':').map(s => s.trim()) as [string, string]
    if (!isUsualThing(from)) throw new Error(`bad swap: ${part}`)
    out[from] = list.split(',').map(item => { const [to, share] = item.trim().split(' ') as [string, string]; if (!isUsualThing(to) || !(Number(share) > 0)) throw new Error(`bad swap: ${item}`); return [to, Number(share)] as const })
  }
  return out
}

export const LOCAL: Record<Goods, Swaps> = {
  common: {},
  desert: swaps('barrel: jar .85; barrels: amphorae .9; laundry: rugs .5; table: lowtable .8; cart: camel .5; wagon: camel .6; handcart: donkey .5; tub: palmpot .8; produce: spices .8'),
  islands: swaps('barrel: jar .6; barrels: amphorae .6; tub: blooms .85; fishrack: octopus .7; handcart: donkey .7; milestone: column .7; shrine: column .4'),
  port: swaps('barrels: herring .5; crate: chest .45; tub: tulips .8; produce: cheese .5; barricade: cannon .8; milestone: bollard .4'),
  gothic: swaps('shrine: gargoyle .7; pillory: gibbet .8; handcart: coffins .35; milestone: ravens .7; graves: tomb .4; tub: thorns .8'),
  wooden: swaps('handcart: sledge .6; table: samovar .7; milestone: idol .6; shrine: idol .5; laundry: mushrooms .35; baskets: birch .8'),
  fjord: swaps('ship: drakkar .9; weapons: shields .8; fishrack: stockfish .9; hides: furs .6; laundry: furs .35; milestone: runestone .8; shrine: runestone .6'),
  mountain: swaps('handcart: orecart .6; milestone: cairn .9; shrine: cairn .4; coop: goat .6; weapons: picks .4; produce: cheese .6'),
  china: swaps('lamp: paperlamp .7; table: teatable .6; shrine: lion .9; bales: ricebales .9; ship: junk .85; cog: junk .95; carrack: junk .95; galley: junk .95; board: gong .4; barrel: jar .6; barrels: amphorae .3'),
  balkan: swaps('barrel: jar .35; laundry: rugs .6; table: lowtable .6; handcart: donkey .7; tub: blooms .6; produce: spices .4; milestone: column .3'),
  // No wheels, no iron and no horses in those lands.
  maya: swaps('stall: palmstall 1; lamp: firebowl 1; barrel: jar 1; barrels: amphorae 1; kegs: pots 1; cart: baskets 1; wagon: baskets .6, pots .4; handcart: baskets .6, agave .4; wheels: agave 1; plough: agave 1; anvil: metate 1; grindstone: metate 1; block: metate .6; tub: agave .8; pillory: skullrack 1; shrine: stela 1; statue: chacmool .6, stela .4; graves: stela 1; produce: mats .9; weapons: shields .8; horse: turkeys 1; ox: turkeys 1; sheep: turkeys 1; pig: turkeys 1; coop: turkeys .6; boat: canoe 1; ship: canoe 1; cog: canoe 1; carrack: canoe 1; galley: canoe 1; barge: canoe 1'),
  east: swaps('lamp: paperlamp .75; tub: bonsai .8; table: teatable .8; shrine: lion .8; handcart: rickshaw .6; bales: ricebales .9; ship: junk .85; cog: junk .95; carrack: junk .95; galley: junk .95; board: gong .3; barrel: jar .5'),
}
export const FABLE: Record<Flavour, Swaps> = {
  elven: swaps('shrine: elfstatue .9; boat: swanboat .5; laundry: leafarch .35; bench: harp .12; trough: deer .5; handcart: deer .4'),
  dwarven: swaps('milestone: runestone .9; shrine: dwarfidol .9; anvil: runeanvil .8; kegs: alekeg .8; handcart: orecart .7; outhouse: boiler .35; vat: boiler .35; crate: ingots .4'),
  arcane: swaps('crate: books .35; produce: potions .6; cauldron: alembic .8; outhouse: alembic .35; pillory: telescope .9; haystack: telescope .15; shrine: armillary .9; hitch: brooms .7'),
}

/** Market stalls look like the shops of the town. */
export const STALLS: Record<Fronts, UsualKind> = { striped: 'stall', plain: 'clothstall', sails: 'sailstall', hoods: 'boardstall', curtains: 'curtainstall' }

const pick = (list: Swaps[UsualKind], roll: number, much: number): UsualKind | null => { for (const [k, share] of list ?? []) { if (roll < share * much) return k; roll -= share } return null }

/** What stands here in this style. The roll belongs to the spot, so a growing degree only adds tales. */
export function localKind(kind: UsualKind, x: number, y: number, seed: number, goods: Goods, tale: Flavour, degree: number, fronts: Fronts = 'striped'): UsualKind {
  const own = kind === 'stall' ? STALLS[fronts] : kind
  if (goods === 'common' && degree <= 0) return own
  const r = new Rng(seed, Math.round(x * 100), Math.round(y * 100), 210), fable = r.next(), usual = r.next()
  return pick(FABLE[tale][kind], fable, grown(degree, 0.05, 0.9)) ?? pick(LOCAL[goods][kind], usual, 1) ?? own
}
