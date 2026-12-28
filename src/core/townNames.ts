import { tr } from './lang.ts'
import { Rng } from './random.ts'

/** What a place offers to call a town by. A dictionary adds the gender to the word, `Крест|m`, and gives the first part in as many forms: masculine, feminine, neuter. */
const PLACES: Record<string, readonly string[]> = {
  plain: ['Cross', 'Stead', 'Field', 'Dale'], ford: ['Ford', 'Bridge', 'Crossing'], bay: ['Haven', 'Bay', 'Port'], mouth: ['Mouth', 'Port', 'Haven'],
  cape: ['Cape', 'Cliff', 'Beacon'], straits: ['Strait', 'Port', 'Haven'], hill: ['Hill', 'Mount', 'Burgh'], ridges: ['Ridge', 'Mount', 'Burgh'],
  twin: ['Bridge', 'Bank', 'Crossing'], gorge: ['Spring', 'Wells', 'Mount'], loop: ['Bend', 'Bight', 'Bank'], fork: ['Fork', 'Spit', 'Bank'],
  bowl: ['Dale', 'Vale', 'Brook'], isle: ['Isle', 'Haven', 'Port'], ait: ['Isle', 'Bridge', 'Bank'],
}
const KINDS = ['White', 'Old', 'Red', 'Quiet', 'Wolf', 'King’s', 'Stone', 'Far', 'Silver', 'Black', 'Bear', 'Bright', 'Raven', 'Golden', 'Misty', 'Falcon', 'Oak', 'North', 'Prince’s', 'Free'] as const

/** A name for a town that nobody named: the same for the same place and number. */
export function townName(site: string, seed: number): string {
  const r = new Rng(seed, 911, site.length * 31 + site.charCodeAt(0)), [word = '', gender = 'm'] = tr(`${r.pick(PLACES[site] ?? PLACES.plain!)}##town`).split('|'), [m = '', f = m, n = m] = tr(`${r.pick(KINDS)}##town name`).split('|')
  return tr('{0} {1}##name of a town', gender === 'n' ? n : gender === 'f' ? f : m, word)
}
