import { isUsualThing, type UsualKind } from '../../core/things.ts'
import type { Kind } from '../../core/trades.ts'
import type { Ward } from '../../core/wards.ts'

/** Where at a building: before the door, in the yard behind, or along any wall. */
export type Zone = 'front' | 'yard' | 'wall'
export interface Rule { zone: Zone; kinds: UsualKind[]; mean: number }

/** "front: table 1.3, barrel .9; yard: vat|tub 2": usual number of every thing; `a|b` picks one of them each time. */
export function rules(text: string): Rule[] {
  return text.split(';').flatMap(part => {
    const [zone, list] = part.split(':') as [string, string]
    return list.split(',').map((item): Rule => {
      const [names, mean] = item.trim().split(' ') as [string, string], kinds = names.split('|')
      if (!kinds.every(isUsualThing) || !(Number(mean) > 0)) throw new Error(`bad rule: ${item}`)
      return { zone: zone.trim() as Zone, kinds, mean: Number(mean) }
    })
  })
}

export const AT_BUILDING: Record<Kind, Rule[]> = {
  house: rules('front: bench .22, tub .4, barrel .16; yard: woodpile .4, laundry .3, bed .25, outhouse .16, coop .14, block .14, barrel .2, tub .15, kennel .1; wall: baskets .12, crate .1, sacks .06, handcart .07, wheels .05'),
  smithy: rules('front: anvil .9, grindstone .6, barrel .5; yard: coal 1.2, woodpile .8, wheels .7, cart .3, crate .3; wall: wheels .6, hitch .3'),
  carpenter: rules('front: boards .8, sawhorse .7; yard: logs 1.4, boards 1.2, sawhorse .7, cart .3; wall: woodpile .5, wheels .4'),
  pottery: rules('front: pots 1.6; yard: pots 1, bricks .8, woodpile 1.3, handcart .4; wall: crate .5'),
  weaver: rules('front: baskets .7; yard: vat 1.6, laundry 1.5, cauldron .5; wall: bales .7'),
  tannery: rules('front: hides .5; yard: vat 2.4, hides 1.8, barrel .6; wall: vat .7, woodpile .3'),
  brewery: rules('front: barrels .7, barrel .7; yard: barrels 1.8, kegs 1.3, woodpile .6, cart .4; wall: sacks .9'),
  mill: rules('front: sacks 1; yard: cart .8, sacks .8, handcart .5, haystack .3; wall: sacks .7, wheels .3'),
  bakery: rules('front: baskets .6; yard: woodpile 1.5, sacks 1, handcart .3; wall: sacks .8'),
  butcher: rules('front: barrel .5; yard: block 1, barrels .6, coop .5, hides .3; wall: crate .6'),
  grocer: rules('front: produce 1.3, baskets .9; yard: crates .8, bed .6, handcart .4; wall: crate .7, sacks .5'),
  tailor: rules('front: tub .9, bench .4; yard: laundry .7; wall: bales .5, crate .3'),
  apothecary: rules('front: tub 1, pots .4; yard: bed 1.8, hives .5, cauldron .4; wall: baskets .6'),
  townhall: rules('front: board .9, bench 1, lamp 1.2, tub 1.4; yard: cart .3, woodpile .6; wall: tub .6, bench .4'),
  hospital: rules('front: bench 1, tub .8, lamp .6; yard: laundry 1.5, bed 1.4, bench .5; wall: barrel .4, handcart .4'),
  school: rules('front: bench 1.3, tub .6, board .4; yard: bench .8, bed .6, target .3; wall: woodpile .5'),
  watch: rules('front: brazier .8, weapons .8; yard: target 1.2, weapons .7, barrels .4; wall: barricade .6, hitch .5, bench .4'),
  stable: rules('front: trough .9, hitch 1; yard: haystack 1.4, dung .8, trough .7, cart .8, wagon .5; wall: wheels .6, hitch .6, barrel .3'),
  warehouse: rules('front: crate .9, handcart .5; yard: crates 1.7, bales 1.1, barrels 1, wagon .5; wall: crates .9, sacks .8, cart .4'),
  bathhouse: rules('front: bench .7, tub .7; yard: woodpile 1.8, laundry 1.2, barrel .6; wall: barrel .6'),
  tavern: rules('front: table 1.5, barrel .7, hitch .4, tub .4; yard: barrels 1.8, kegs 1, crates .6, woodpile .7, outhouse .6, table .5, handcart .3; wall: barrel .7, crate .4'),
  church: rules('front: bench .5, board .3; yard: graves 4, bench .6, tub .5; wall: lamp .3'),
  cathedral: rules('front: bench 1, lamp 1.5, tub 1; yard: graves 5, bench 1.2; wall: tub 1'),
  castle: rules('front: brazier 1, weapons 1; yard: weapons 5, target 6, haystack 5, sacks 3, cart 4, wagon 2.5, trough 3, hitch 3, barrels 7, crates 7, woodpile 4, brazier 4, tent 4, handcart 2, logs 2; wall: barrels 1'),
}
/** Added outside the districts, where people farm. */
export const RURAL = rules('yard: haystack .5, coop .45, bed .6, dung .3, plough .2, cart .35, hives .25, woodpile .4, laundry .2; wall: trough .25')

/** What stands at the homes of a district besides the usual things. */
export const AT_HOME: Partial<Record<Ward, Rule[]>> = {
  merchant: rules('wall: crates .2, bales .25; yard: crates .3, cart .2, barrels .2'),
  craft: rules('yard: boards .2, barrels .25, handcart .2, vat .15, woodpile .3; wall: wheels .12, crate .15'),
  rich: rules('front: tub .9, lamp .2; yard: bed 1, bench .5, tub .5'),
  poor: rules('yard: laundry .5, coop .35, dung .25, bed .4, block .15; wall: baskets .2, handcart .1, barrel .15'),
  port: rules('yard: nets .5, fishrack .4, barrels .3; wall: ropes .4, creels .35'),
}

/** Where a gate, a counter or a bench of goods already takes the middle of the front. */
export const GATED = new Set<Kind>(['smithy', 'carpenter', 'tannery', 'brewery', 'watch', 'warehouse'])
export const COUNTER = new Set<Kind>(['pottery', 'weaver', 'bakery', 'butcher', 'grocer', 'tailor', 'apothecary', 'tavern'])
