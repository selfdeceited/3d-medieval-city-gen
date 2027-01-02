import { tr } from '../../core/lang.ts'
import type { GreenKind } from '../../core/city.ts'
import type { HallSet, PlaceKind } from '../../plan/edit.ts'
import type { ICONS } from '../ui/icons.ts'

/** Icons in a box of 16, drawn with lines. */
export const ICON: Record<PlaceKind, string> = {
  market: 'M2 6.5L3.5 3h9L14 6.5zM3.5 6.5V13h9V6.5M6.5 13V9.5h3V13', castle: 'M3 13V6l5-3.5L13 6v7zM6.5 13V9.5h3V13', harbour: 'M2 9h12l-2 4H4zM8 9V2.5l4 4H8', springs: 'M4 13c-2-2.5 2-3.5 0-6s1-3 1-4M8.5 13c-2-2.5 2-3.5 0-6s1-3 1-4M13 13c-2-2.5 2-3.5 0-6s1-3 1-4', colony: 'M1.5 12h13M3 12c0-6 10-6 10 0M8 7.500V12', abbey: 'M8 2v12M4.5 5.500h7', planned: 'M2.5 2.500h11v11h-11zM8 2.500v11M2.5 8h11',
  quay: 'M8 5.500V14M5 7.500h6M2.5 9.500c.5 3 2.5 4.5 5.5 4.500s5-1.5 5.5-4.500M8 5.500a1.75 1.75 0 1 0 0-3.500a1.75 1.75 0 0 0 0 3.5', keep: 'M3 14V3h2.500v2h1.500V3h2v2h1.500V3H13v11z', entry: 'M2.5 14V7a5.5 5.5 0 0 1 11 0v7M8 13V7M5.5 9.500L8 7l2.5 2.5', hill: 'M1.5 13L6.5 4l3 5 1.5-2 3.5 6z', river: 'M2 5c2-2 4 2 6 0s4 2 6 0M2 10.500c2-2 4 2 6 0s4 2 6 0', canal: 'M4 2v12M12 2v12M6 5c1.300-1.300 2.700 1.300 4 0M6 9c1.300-1.300 2.700 1.300 4 0M6 13c1.300-1.300 2.700 1.300 4 0', isle: 'M3.5 9.500c.5-3 2.5-5 4.500-5s4 2 4.500 5zM1.500 12.500c1.5-1.300 2.700 1.300 4.300 0s2.700 1.300 4.300 0 2.700 1.300 4.400 0', bridge: 'M1.5 7h13M3 7v5M13 7v5M5 12a3 3 0 0 1 6 0M1.5 4.500h13',
  street: 'M4 14L6.500 2M12 14L9.500 2M8 13v-2M8 9V7M8 5V3.500', avenue: 'M2.500 14L5.500 2M13.500 14L10.500 2M8 14V2', outline: 'M3 5l5-3 5.500 3.500L12 12l-6.500 2L2 9.500z',
  square: 'M2.500 5.500L11 2.500l2.500 8L5 13.500zM8 6v4M6 8h4', hall: 'M2 13.500h12M3 13.500V8h10v5.500M4.500 8a3.500 3.500 0 0 1 7 0M8 4.500V2M8 13.500V10.500',
  green: 'M8 14V9M8 10.500a4.250 4.250 0 1 1 0-8.500a4.250 4.250 0 0 1 0 8.500M3.500 14h9', pond: 'M1.500 8.500c0-3 3-5 6.500-5s6.500 2 6.500 4.500-3 4.500-6.500 4.500-6.500-1-6.500-4M5 8c1-1 2 1 3 0s2 1 3 0',
  wharf: 'M1.500 4h13M4 4v8M8 4v8M12 4v8M2.750 12h2.500M6.750 12h2.500M10.750 12h2.500', mole: 'M1.500 13.500h9l3-2.500M11 10.500V5h3v5.500M10.500 5h4L12.500 2.500zM1.500 11c1.300-1.300 2.700 1.300 4 0s2 .5 3 0', ferry: 'M1.500 8.500h13l-2 3.500h-9zM4.500 8.500V5h7v3.500M2 14.500h12M8 5V2.500',
  embankment: 'M1.500 5h13M1.500 8h13M5 5v3M9.500 5v3M3 8v3h2v2h2M1.500 13.500c1.300-1.300 2.700 1.300 4 0s2.700 1.300 4 0 2.700 1.300 4 0', dock: 'M2 9.500h12l-2 3.500H4.500zM4.500 9.500V5M7 9.500V4M9.500 9.500V4M12 9.500V5M1.500 14.500h13', mill: 'M2 13.500V7l3.500-3L9 7v6.500zM12 13.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5M12 7.500v7M8.750 11h6.500M4.500 13.500V10.500h2v3', quarry: 'M1.500 13.500h4v-3h3v-3h3v-3h3M2.500 7.500l4-4M4 2.500c2 0 3.500 1 4.500 2.500M9 13.500h5.500v-3', fort: 'M2 13.500h12M3 13.500V8.500h1.500V10H6V8.500h4V10h1.500V8.500H13v5M6 8.500V4h1.300v1h1.400V4H10v4.500', chain: 'M1.500 13V5h3v8M11.500 13V5h3v8M4.500 7c1.500 4 5.500 4 7 0M1.500 5V3.500h3V5M11.500 5V3.500h3V5',
  citadel: 'M1.500 7V3.500h2V5h1.500V3.500M5 5h6M11 3.500V5h1.500V3.500h2V7M2.500 7v6.500h11V7M1.500 7h3M11.500 7h3M6 13.500V9.500h4v4M6.500 9.500V7.500h3v2',
  bailey: 'M1.500 13V5.500h2.200v1.700h2V5.500h4.600v1.700h2V5.500h2.200V13zM6.300 13v-2.500a1.700 1.700 0 0 1 3.400 0V13',
  gate: 'M2 13.500V4h2V2.500h2V4h4V2.500h2V4h2v9.500h-3.500V10a2.500 2.500 0 0 0-5 0v3.500z', label: 'M2.500 2.500H8l6 6L8.500 14l-6-6zM5.300 5.300h.01',
  suburb: 'M1.500 13.500h5M2 13.500V10l2-1.750L6 10v3.500M8 13.500h6.500M8.500 13.500V9.250L11.250 7 14 9.250v4.250M10.500 13.500V11h1.500v2.500M1.500 5V2.500h1.750V4H5V2.500h1.750V4H8.500V2.500h1.750V5z',
  village: 'M1 13.500h14M2 13.500V9.500l2.500-2.250L7 9.500v4M9.500 13.500V6l1.750-4L13 6v7.500M9.500 8H13M4.500 13.500V11M14.500 13.500V11',
  ridge: 'M1 13l3-6 2 3 2.500-7 2.500 5.500 1.500-2.500 2.500 7M4 13l1.500-2M8.500 13V9M12 13l-1-2', ravine: 'M1.500 3.500h3.500l1.500 4 1.500 6 1.500-6 1.500-4h3.500M2.500 6h1.500M12 6h1.500M7 13.500h2',
  oxbow: 'M3.500 13.500C1 7 4 2.500 8 2.500s7 4.500 4.500 11M6.500 12.500C5 8.500 6 6 8 6s3 2.500 1.500 6.500M3.500 13.500l3-1M12.500 13.500l-3-1', backwater: 'M1.500 12c2-1.500 4 1.500 6.500 0s4.500 1.500 6.500 0M5 10.500C2.500 8 4 3 8 3s5.500 5 3 7.500M6.500 7c1-1 2 1 3 0',
  marsh: 'M1.500 12.500h13M4.500 12.500V7M3 12.500L2 8.500M6 12.500l1-3.500M11 12.500V4M9.500 12.500L8.500 7M12.500 12.500l1-4.500M11 4V2.500',
}
/** One button of the list. */
export interface Tool { key: string; kind: PlaceKind; name: string; title: string; icon?: string; /** What a building starts with. */ hall?: HallSet; /** What a green starts as. */ green?: GreenKind }
const tool = (kind: PlaceKind, name: string, title: string): Tool => ({ key: kind, kind, name, title })
/** What can be added, by what one thinks of when looking for it. */
export const ADD: readonly (readonly [id: string, name: string, title: string, icon: keyof typeof ICONS, tools: readonly Tool[]])[] = [
  ['parts', tr('Parts'), tr('Parts of the city'), 'market', [
    tool('market', tr('Market'), tr('A square with a part of the city growing around it')),
    tool('castle', tr('By the castle'), tr('A part of the city by the castle')),
    tool('harbour', tr('By the harbour'), tr('A part of the city by the harbour')),
    tool('abbey', tr('By the monastery'), tr('A small quarter, often apart. The monastery itself is in the “Buildings” group')),
    tool('springs', tr('By the springs'), tr('A quarter by the baths')),
    tool('planned', tr('New town'), tr('Straight planned streets')),
    tool('suburb', tr('Suburb'), tr('Houses outside the walls, inside an outline of several points. The other suburbs keep their places')),
    tool('village', tr('Village'), tr('Yards along a road away from the city. Where no road passes, one is laid')),
  ]],
  ['ways', tr('Streets'), tr('Streets and borders'), 'street', [
    tool('street', tr('Street'), tr('One more lane through several points, its ends join the streets nearby')),
    tool('avenue', tr('Main street'), tr('Through several points. Blocks follow it, a gate is set where it meets the wall, a bridge where it meets water')),
    tool('square', tr('Square'), tr('Any shape, through several points. If the market is inside, it is the market square')),
    tool('entry', tr('Road in'), tr('A road from this side')),
    tool('outline', tr('Border'), tr('Fixes the present border of the city, then its points can be dragged')),
  ]],
  ['halls', tr('Buildings##tools'), tr('Buildings##tools'), 'house', [
    tool('hall', tr('Building'), tr('A palace, a town hall, an inn or an own model. Houses and roads go around it')),
    { key: 'monastery', kind: 'hall', name: tr('Monastery'), title: tr('A church, a cloister, a garden and a wall. It can stand outside the town, a road finds its gate'), icon: 'M1.500 13.500V7.500l3-2.500 3 2.500v1.500h7v4.500zM4.500 5V1.500M3 3h3M10 13.500v-2.250h2v2.250', hall: { form: 'abbey', name: tr('Monastery') } },
    { key: 'barracks', kind: 'hall', name: tr('Barracks'), title: tr('Three long blocks around a parade yard and a gate with a tower. Takes 34 by 34 m, a road finds the gate'), icon: 'M1.500 13.500V4.500h3v6h7v-6h3v9zM8 8.500V1.500l3 1.250-3 1.250', hall: { form: 'barracks', name: tr('Barracks') } },
    { key: 'arsenal', kind: 'hall', name: tr('Arsenal'), title: tr('A long armoury with large gates and cannons in front'), icon: 'M2 9.500l9.500-4 1 2.250-9.500 4zM6 13.500a2 2 0 1 0 0-4a2 2 0 0 0 0 4M12 13h.01M13.500 13h.01M12.750 11.700h.01', hall: { form: 'arsenal', name: tr('Arsenal') } },
    { key: 'arena', kind: 'hall', name: tr('Arena'), title: tr('Rows of seats around a floor of sand, you can walk in. Much longer than wide, it is a race track. It can stand outside the town'), icon: 'M8 3.500c3.900 0 6.500 1.800 6.500 4.500S11.900 12.500 8 12.500 1.500 10.700 1.500 8 4.100 3.500 8 3.500zM8 6c2 0 3.500.750 3.500 2S10 10 8 10 4.500 9.250 4.500 8 6 6 8 6z', hall: { form: 'arena', name: tr('Arena') } },
    { key: 'round', kind: 'hall', name: tr('Round hall'), title: tr('A round stone hall between buttresses, under a great pointed roof with a lantern'), icon: 'M2 8L8 2.500 14 8zM3 8v5.500M6.300 8v5.500M9.700 8v5.500M13 8v5.500M1.500 13.500h13M8 2.500V1', hall: { form: 'round', name: tr('Round hall') } },
    { key: 'dome', kind: 'hall', name: tr('Domed temple'), title: tr('A round temple under a great dome, with seven towers and a porch'), icon: 'M3.500 7.500a4.500 4.500 0 0 1 9 0zM4.500 7.500v6M11.500 7.500v6M8 7.500v6M2 13.500h12M8 3V1.500', hall: { form: 'dome', name: tr('Domed temple') } },
    tool('keep', tr('Castle'), tr('The city chooses its shape and size')),
    tool('citadel', tr('Large castle'), tr('A castle of any shape, through several points: yards, inner walls, towers or bastions. A city can have four of them')),
    tool('bailey', tr('Castle wall'), tr('A wall between the yards of a large castle, through several points. A gate comes by itself')),
    { key: 'leper', kind: 'hall', name: tr('Leper house'), title: tr('A chapel and huts behind a fence, with a bell at the gate. It belongs outside the town by a road'), icon: 'M2 13.500V8.500l2.500-2 2.500 2v5zM9 13.500v-3.500l2.500-1.750 2.500 1.750v3.500zM4.500 6.500v-4M3.250 3.750h2.500', hall: { form: 'leper', name: tr('Leper house') } },
  ]],
  ['trade', tr('Trade'), tr('Trade and crafts'), 'scales', [
    { key: 'market-hall', kind: 'hall', name: tr('Covered market'), title: tr('A roof on posts or a hall on arches with stalls, you can walk in. Best next to a square'), icon: 'M1.500 7L8 2.500 14.500 7zM3 7v6.500M6.350 7v6.500M9.650 7v6.500M13 7v6.500M1.500 13.500h13', hall: { form: 'market', name: tr('Covered market') } },
    { key: 'guild', kind: 'hall', name: tr('Guild hall'), title: tr('A tall house with a stepped gable and the sign of the craft over the door'), icon: 'M3 13.500V7h1.500V5H6V3.250h1.250V2h1.500v1.250H10V5h1.500v2H13v6.500zM6.500 13.500V10.500h3v3M8 6.500v1.500', hall: { form: 'guild', name: tr('Guild hall') } },
    { key: 'customs', kind: 'hall', name: tr('Customs house'), title: tr('A house with a tower and large scales at the door. Best by the harbour or at a gate'), icon: 'M2 13.500V3h1.250v1h1.250V3h1.250v10.500M5.750 7H14v6.500H2M8 13.500v-3.250h3v3.250', hall: { form: 'customs', name: tr('Customs house') } },
    { key: 'granary', kind: 'hall', name: tr('Granary'), title: tr('A tall store with hatches and a hoisting beam'), icon: 'M3 13.500V6l5-4 5 4v7.500zM6.500 13.500v-3h3v3M7 7.500h2M8 2v3', hall: { form: 'granary', name: tr('Granary') } },
    tool('mill', tr('Mill'), tr('A water mill with a wheel. It finds the nearest bank of a river or canal, a road comes to it')),
    tool('quarry', tr('Quarry'), tr('A stepped pit, a crane and a stonecutters’ yard. Needs 78 by 62 m outside the city, best on a slope; a road comes to it')),
  ]],
  ['port', tr('Port'), tr('Port and shore'), 'anchor', [
    tool('quay', tr('Harbour'), tr('Jetties and a road to them, on the shore')),
    tool('wharf', tr('Jetties'), tr('Draw a line along the shore: small jetties with boats line up on it')),
    tool('embankment', tr('Quay'), tr('Draw a line along the shore: it becomes a stone wall with a paved walk and steps to the water')),
    tool('dock', tr('Shipyard'), tr('A slipway with a ship in scaffolding. It finds the nearest level shore, a road comes to it')),
    tool('mole', tr('Breakwater'), tr('A stone bank in the water with a lighthouse at the end. You can walk along it from the shore')),
    { key: 'lighthouse', kind: 'hall', name: tr('Lighthouse'), title: tr('A tall tower with a fire on top. It can stand on a cape far from the houses, a road comes to its door'), icon: 'M6 13.500l.6-7.500h2.800l.6 7.500zM5.500 6h5M6.500 6V3.500L8 2l1.500 1.500V6M6.300 9.800h3.400M1.500 4h2.500M12 4h2.500M3.500 13.500h9', hall: { form: 'lighthouse', name: tr('Lighthouse') } },
    tool('ferry', tr('Ferry'), tr('Two points on different banks. Roads come to both landings')),
    tool('fort', tr('Fort'), tr('A round fort with cannons, on the shore or in the water')),
    tool('chain', tr('Chain'), tr('Two points on the sides of the harbour entrance. Towers are built at the ends')),
  ]],
  ['water', tr('Water'), tr('Water and bridges'), 'water', [
    tool('river', tr('River'), tr('A river bed through several points')),
    tool('canal', tr('Canal'), tr('Runs through the city: embankments and bridges are set along it')),
    tool('pond', tr('Pond'), tr('Water inside the city, through several points. Roads go around it')),
    tool('oxbow', tr('Oxbow lake'), tr('The narrow bed of a former bend. Point beside a river: it takes the shape of its bends. Roads go around it')),
    tool('backwater', tr('Backwater'), tr('A quiet bay in the bank of the nearest river, with reeds and boats')),
    tool('isle', tr('Island'), tr('In the sea or in the middle of a river')),
    tool('bridge', tr('Bridge'), tr('Across a river or a strait by an island, roads come to it')),
  ]],
  ['land', tr('Nature'), tr('Terrain and greenery'), 'hill', [
    tool('hill', tr('Hill'), tr('High ground that walls and roads go around')),
    tool('ridge', tr('Ridge'), tr('A chain of hills or mountains through several points')),
    tool('ravine', tr('Ravine'), tr('A steep-sided gully through several points. Houses keep out of it, main roads cross it on tall bridges')),
    tool('green', tr('Park'), tr('A park, a meadow or a graveyard of any shape, through several points. Houses keep out of it')),
    { key: 'wood', kind: 'green', name: tr('Woodland'), title: tr('A dense wood of any shape, through several points. Fields and houses keep out of it, roads go through'), icon: 'M5.500 13.500V9M5.500 2L2 9.500h7zM11 13.500v-3M11 5l-2.750 6h5.500zM1.500 13.500h13', green: 'wood' },
    { key: 'orchard', kind: 'green', name: tr('Orchard'), title: tr('Fruit trees in even rows, through several points. Houses keep out of it'), icon: 'M8 13.500V9.500M8 9.500a4 4 0 1 0 0-8a4 4 0 0 0 0 8M1.500 13.500h13M6.200 4.700h.01M9.500 4h.01M8.700 7h.01', green: 'orchard' },
    { key: 'tourney', kind: 'green', name: tr('Tourney ground'), title: tr('Lists with stands and tents of the knights on a meadow, through several points. Best outside the town, a road comes to it'), icon: 'M2 13.500L12.500 3M12.500 3l1.500-1.500M4.500 9l2.500 2.500M14 13.500L9.750 9.250M7.500 7L2 1.500M2 3.750V1.500h2.250', green: 'tourney' },
    { key: 'camp', kind: 'green', name: tr('Army camp'), title: tr('Rows of tents behind a palisade with a gate and watchtowers, through several points. Best outside the town, a road comes to the gate'), icon: 'M1.500 13.500L6 4.500l4.500 9zM6 13.500V9.500M6 4.500V2l2.250.75L6 3.500M9 9l1.750-2.500 3.750 7H10.500', green: 'camp' },
    { key: 'barrows', kind: 'green', name: tr('Burial mounds'), title: tr('Round hills of turf with doors of stone, through several points. They look best along a road before the gate'), icon: 'M1 12.500c.8-5 7.700-5 8.500 0M8.700 9.700c1.500-2.700 5.300-1.700 6.300 2.800M4 12.500V10.250h2.500V12.500M1 12.500h14', green: 'barrows' },
    tool('label', tr('Name on the map'), tr('For a hill, a bay, a field: any place that has no name of its own yet')),
    tool('marsh', tr('Marsh'), tr('Boggy land around the city, through several points. A rough outline will do: the city stays dry and the road crosses on a causeway')),
  ]],
]
/** The icon of a place. A camp or a wood has its own, not the one of a park. */
export const iconOf = (kind: PlaceKind, green?: GreenKind): string => (green && ADD.flatMap(g => g[4]).find(t => t.green === green)?.icon) || ICON[kind]
interface Words { of: string; what: string; to: string; course: string }
/** Of a wood, a camp and the like: one speaks of their outline. */
const OUTLINED: Words = { of: tr('of the outline##ground, points'), what: tr('the outline##ground, bend'), to: tr('An outline needs##ground, points'), course: tr('the outline##ground, draw') }
export const wordsOf = (kind: PlaceKind, green?: GreenKind): Words | undefined => (green && green !== 'park' ? OUTLINED : DRAWN[kind])
/** What is drawn point by point, in the forms its messages need. */
export const DRAWN: Partial<Record<PlaceKind, Words>> = {
  river: { of: tr('of the river##points'), what: tr('the river##bend'), to: tr('A river needs##points'), course: tr('the river bed##draw') }, canal: { of: tr('of the canal##points'), what: tr('the canal##bend'), to: tr('A canal needs##points'), course: tr('the canal##draw') }, street: { of: tr('of the street##points'), what: tr('the street##bend'), to: tr('A street needs##points'), course: tr('the street##draw') },
  avenue: { of: tr('of the street##main, points'), what: tr('the main street##bend'), to: tr('A main street needs##points'), course: tr('the main street##draw') }, outline: { of: tr('of the border##points'), what: tr('the border##bend'), to: tr('A border needs##points'), course: tr('the border##draw') },
  square: { of: tr('of the square##points'), what: tr('the square##bend'), to: tr('A square needs##points'), course: tr('the square##draw') },
  green: { of: tr('of the park##points'), what: tr('the park##bend'), to: tr('A park needs##points'), course: tr('the park##draw') }, pond: { of: tr('of the pond##points'), what: tr('the pond##bend'), to: tr('A pond needs##points'), course: tr('the pond##draw') }, citadel: { of: tr('of the castle##points'), what: tr('the castle##bend'), to: tr('A castle needs##points'), course: tr('the castle walls##draw') }, bailey: { of: tr('of the wall##points'), what: tr('the wall##bend'), to: tr('A wall needs##points'), course: tr('the wall##draw') }, marsh: { of: tr('of the marsh##points'), what: tr('the marsh##bend'), to: tr('A marsh needs##points'), course: tr('the marsh##draw') },
  ridge: { of: tr('of the ridge##points'), what: tr('the ridge##bend'), to: tr('A ridge needs##points'), course: tr('the ridge##draw') }, ravine: { of: tr('of the ravine##points'), what: tr('the ravine##bend'), to: tr('A ravine needs##points'), course: tr('the ravine##draw') },
  oxbow: { of: tr('of the oxbow lake##points'), what: tr('the oxbow lake##bend'), to: tr('An oxbow lake needs##points'), course: tr('the oxbow lake##draw') },
  wharf: { of: tr('of the shore##points'), what: tr('the jetties##bend'), to: tr('Jetties need##points'), course: tr('the shore##draw') }, mole: { of: tr('of the breakwater##points'), what: tr('the breakwater##bend'), to: tr('A breakwater needs##points'), course: tr('the breakwater##draw') }, ferry: { of: tr('of the ferry##points'), what: tr('the ferry##bend'), to: tr('A ferry needs##points'), course: tr('the ferry route##draw') },
  embankment: { of: tr('of the shore##quay, points'), what: tr('the quay##bend'), to: tr('A quay needs##points'), course: tr('the shore##quay, draw') }, suburb: { of: tr('of the suburb##points'), what: tr('the suburb##bend'), to: tr('A suburb needs##points'), course: tr('the suburb##draw') }, chain: { of: tr('of the chain##points'), what: tr('the chain##bend'), to: tr('A chain needs##points'), course: tr('the line of the chain##draw') },
}
