import * as z from 'zod'
import { GREENS } from '../core/city.ts'
import { HALL_FORMS } from '../core/halls.ts'
import { CHARGES, DIVISIONS, TINCTURES } from '../core/arms.ts'
import { CHOICES, PRESETS } from '../core/options.ts'
import { MOST_PARTS, SHAPE_NAMES, SKINS } from '../core/models.ts'
import { THING_KINDS } from '../core/things.ts'
import { GROUP_TITLES, KINDS } from '../core/trades.ts'
import { WARDS } from '../core/wards.ts'
import { WAY } from '../core/relay.ts'
import { LIFT, PATCH } from '../core/site.ts'
import { AVENUE, BRIDGE, CANAL, CENTRES, CORES, ENTRIES, EPOCHS, FABRIC, FORT, HALL, HILL, ISLE, MOATS, MOLE, MOST, NUCLEI, OUTSKIRTS, PINNED, POPULATION, RELIEFS, RIVERS, SEAS, SIDES, SITES, SPANS, STREAM, STRENGTHS, WALLS, YARDS } from '../plan/brief.ts'
import { KINDS as PLACES } from '../plan/edit.ts'

/** Descriptions are read by the model; the lists come from the rules themselves, so the two cannot disagree. */
type List = readonly (readonly [string, string])[]
const one = (items: List) => z.enum(items.map(([k]) => k) as [string, ...string[]])
const told = (items: List, about: string) => one(items).describe(`${about}: ${items.map(([k, t]) => `${k} = ${t}`).join('; ')}`)
const whole = ([min, max]: readonly [number, number]) => z.int().min(min).max(max)
const range = ([min, max]: readonly [number, number]) => z.number().min(min).max(max)
const keys = (o: object) => z.enum(Object.keys(o) as [string, ...string[]])
const side = one(SIDES)
export const point = z.tuple([z.number(), z.number()]).describe('Metres [east, north] from the middle of the map')
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/)

/** The brief, without what a settled draft remembers about its land. */
const hallSize = z.tuple([range(HALL), range(HALL)]).describe('Metres from front to back and from side to side; leave it out with a model'), hallTurn = range([-360, 360]).describe('Where the front looks, degrees from east to north; leave it out and it finds its front itself'), hallModel = z.string().regex(/^[a-z0-9-]{1,48}$/).describe('Number of an own building from list_models'), hallForm = told(HALL_FORMS, 'Ready look for a building without a model; left out, its name and size decide. Palaces look best from 50 × 60 to 90 × 110 m, great halls and town halls from 30 to 50 m, inns and manors from 16 to 30 m. An abbey is a whole monastery with church, cloister, garden and wall: 60 × 55 to 100 × 90 m, at least 46 m each way (smaller is only its church), and it may stand outside the town. A leper is a leper house with cabins around a green and a chapel, 36 × 38 m, away from the town at a road')
const hall = z.strictObject({ at: point, model: hallModel, form: hallForm, size: hallSize, turn: hallTurn, name: z.string().max(60) }).partial().required({ at: true })
const arms = z.strictObject({ field: one(TINCTURES), second: one(TINCTURES).describe('Second colour of a divided shield'), division: told(DIVISIONS, 'How the shield is divided'), charge: told(CHARGES, 'The figure'), ink: one(TINCTURES).describe('Colour of the figure') }).partial()
export const conditions = z.strictObject({
  site: told(SITES, 'Ready landscape; sea, river, relief and springs change parts of it'),
  sea: told(SEAS, 'Sea'), river: told(RIVERS, 'River'), relief: told(RELIEFS, 'Relief'), springs: z.boolean().describe('Hot or healing springs'),
  facing: side.describe('Side of the sea, or where the river flows'),
  population: whole(POPULATION).describe('8000 is a usual large medieval town, 1000 a small one'),
  epochs: whole(EPOCHS).describe('Stages of growth, each with its own wall'),
  arms: arms.describe('Coat of arms on gates, towers and public houses. What is left out follows from the seed. Metal (gold, silver) reads well on colour and colour on metal'),
  walls: told(WALLS, 'Town walls'), moats: told(MOATS, 'Ditches with water, dry on a slope, with drawbridges at the gates; without it works decide'), outskirts: told(OUTSKIRTS, 'Before the gates: inns at the roads and camps of shacks of the poor; without it works decide'), castle: z.boolean(), harbour: z.boolean(),
  works: z.boolean().describe('A town gets large works by itself: a monastery (from 5000 people, from 3000 where a quarter grew around one), a second one from 15000, barracks with a parade yard (from 4000, with walls or a castle), an arsenal (from 9000), water mills on a river (from 2500), a covered market (from 6000) and guild halls (from 5000) at the great square, a customs house (from 7000) at the harbour or on the road to a gate, a granary (from 8000), inns before the gates (from 3000), shacks of the poor there (from 4500, see outskirts), a leper house away from the town (from 6000), a quarry (from 7000), often ditches with drawbridges (see moats), and with a harbour at the sea an embankment (from 6000) and a shipyard (from 10000). On for new towns, off for towns from sources, from a drawn sea or like an earlier town; false turns it off'),
  entries: whole(ENTRIES).describe('Roads from outside'),
  centres: whole(CENTRES).describe('How many places the town grows from, when they need no names'),
  nuclei: z.array(z.strictObject({
    kind: told(NUCLEI, 'Why this part grew'), name: z.string().max(40), stage: whole(EPOCHS).describe('Stage in which it appears'), share: z.number().min(0.05).max(5).describe('Weight; the main market is 1'),
    side: side.describe('Side seen from the main market'), at: point, across: z.boolean().describe('Behind a river or a strait'), apart: z.boolean().describe('Fields between it and the town'), open: z.boolean().describe('Without a wall of its own'),
  }).partial().required({ kind: true })).min(1).max(MOST.nuclei).describe('Parts of the town one by one. The first is the main market, without side or at'),
  pins: z.array(z.strictObject({ what: keys(PINNED), side, at: point, strength: z.enum(STRENGTHS).describe('must (default) or should, a wish'), source: z.string().max(200).describe('Where the condition comes from') }).partial().required({ what: true })).max(20).describe('Where something stands: a side of the town or a point, one of the two'),
  widths: z.array(range(STREAM)).min(1).max(2).describe('Metres: the river, then the one that joins it'),
  hills: z.array(z.strictObject({ at: point, radius: range(HILL.radius), height: range(HILL.height) })).max(MOST.hills),
  rivers: z.array(z.strictObject({ line: z.array(point).min(2).max(80), width: range(STREAM) })).max(MOST.rivers).describe('Rivers drawn by hand instead of the usual one; prefer river'),
  canals: z.array(z.strictObject({ line: z.array(point).min(2).max(80), width: range(CANAL), given: z.boolean().describe('Only the bridges listed in bridges stand over it; leave it out unless the map shows every bridge of this canal') }).partial().required({ line: true, width: true })).max(MOST.canals).describe('Canals and channels between the quarters, one line each along the middle of the water. The town grows over them, streets run along them and bridges come by themselves: where avenues cross, and a few more, so that every island is reached. Everything in a town that is narrower than about 60 m and has houses on both sides is a canal, not a river. Let an end lie on the water it joins; an island needs 35 m of land between canals to have houses'),
  seas: z.array(z.array(point).min(3).max(120)).max(4).describe('Outlines of the sea read from a fitted map, instead of the usual sea: closed rings of water, 15 to 50 points along the real coast. Beyond the edge of the picture carry the coast on in its direction and close the ring over the water 4000 m from the middle, so that no false shore appears. Also give facing, the side of the sea. A hill of 15 m or more at the shore makes it a cliff; rivers then come only from rivers'),
  isles: z.array(z.strictObject({ at: point, radius: range(ISLE), turn: z.number().min(-10).max(10), castle: z.boolean().describe('The castle stands on it') }).partial()).max(MOST.isles).describe('Islands; without at it lies in the nearest water'),
  avenues: z.array(z.strictObject({ line: z.array(point).min(2).max(80), width: range(AVENUE) })).max(MOST.avenues).describe('Main streets read from a fitted map, one line each from end to end: the wide ones that part the quarters, not the lanes. All other streets are laid between them. They get bridges and gates by themselves, keep to the bank where they run along water, and are joined where they end within 26 m of each other. Widths of 8 to 10 m are usual, 14 to 18 for the one great street'),
  outline: z.array(z.array(point).min(3).max(120)).max(MOST.outline).describe('Borders of the built-up land read from a fitted map: closed rings, 20 to 60 points each, one ring for each part that stands apart. The town then covers exactly this land; leave population out, it follows from the area. Along water draw the border on the shore, and straight over canals and rivers inside the town. The market and all nuclei must lie inside'),
  squares: z.array(z.array(point).min(3).max(40)).max(MOST.squares).describe('Large squares read from a map or a description, one closed ring each, 4 to 12 points. The one around the main market becomes the market square; pin the market inside it. Small squares come by themselves'),
  halls: z.array(hall).max(MOST.halls).describe('Known buildings of the town: palaces, a town hall, a great temple. The plan keeps free ground for each, roads and houses go around it, and in 3D it stands exactly there: its model, or a ready look by form, each with a roof, towers and stone of its own. On a square it looks at the middle of the square, elsewhere at the nearest main street with a yard around it. The castle of the town is not one of them'),
  greens: z.array(z.strictObject({ line: z.array(point).min(3).max(60), kind: told(GREENS, 'What it is'), name: z.string().max(40).optional() })).max(MOST.greens).describe('Land without houses read from a map or a description, one closed ring each, 6 to 25 points: parks and gardens, open meadows and pastures, graveyards. Houses keep out and look at it, main streets and squares may cut through. Draw a ring around the ponds in it too'),
  ponds: z.array(z.array(point).min(3).max(60)).max(MOST.ponds).describe('Standing water inside the land: ponds, lakes, basins, one closed ring each, 6 to 20 points. Streets go around. Water that is joined to the sea, a river or a canal is not a pond'),
  marshes: z.array(z.array(point).min(3).max(60)).max(MOST.marshes).describe('Marshes, bogs and wet flats around the town, one closed ring each, 6 to 25 points. Trace them roughly: they give way to the outline, squares, buildings, greens and the sea, so a ring may run over the water and over the edge of the town. Where a marsh goes on beyond the picture, carry its ring 4000 m from the middle. Reeds and pools come by themselves; no houses, fields or woods stand there. Every main road or avenue that crosses one becomes a raised stone causeway by itself'),
  wharves: z.array(z.array(point).min(2).max(80)).max(MOST.wharves).describe('Shores lined with small jetties and boats, one line along the water for each stretch, 2 to 20 points. Trace them roughly, within 60 m of the shore: the jetties come every 22 to 32 m by themselves and leave room for the harbour, bridges, canals and ferries. The large piers of the main port are the harbour, not these'),
  moles: z.array(z.strictObject({ line: z.array(point).min(2).max(80), width: range(MOLE) })).max(MOST.moles).describe('Breakwaters: banks of stone in the water, one line each. One that starts at the shore can be walked; a beacon stands at its far end. 6 to 10 m is a usual width'),
  ferries: z.array(z.array(point).length(2)).max(MOST.ferries).describe('Ferries: two points on two shores with open water between them. A landing stands at each end and roads lead to both'),
  embankments: z.array(z.array(point).min(2).max(80)).max(MOST.embankments).describe('Shores of the sea or a river with a paved stone wall, steps down to the water and moored ships, one line along the water for each stretch, traced roughly, within 60 m of the shore. Canals in the town have their stone banks already'),
  docks: z.array(point).max(MOST.docks).describe('Shipyards with a hull on the slip. Each finds the nearest even shore, 46 by 40 m, with open water in front, within 90 m, and gets a road'),
  mills: z.array(point).max(MOST.mills).describe('Water mills with a wheel. Each finds the nearest gentle bank of a river or canal at least 7 m wide, within 90 m, and gets a road'),
  quarries: z.array(point).max(MOST.quarries).describe('Stone pits, 78 by 62 m, with a crane and sheds. Each finds free land outside the town within 90 m and gets a road'),
  forts: z.array(z.strictObject({ at: point, radius: range(FORT).optional() })).max(MOST.forts).describe('Low round forts with guns, on the shore or in the water, usually at the mouth of the harbour. 18 m is the usual radius'),
  castles: z.array(z.strictObject({ line: z.array(point).min(3).max(60), yards: whole(YARDS).describe('Yards one behind the other with walls and gates between them; without it the size decides: 1 below 0.7 ha, 2 below 4 ha, else 3'), bastions: z.literal(true).describe('Arrow-shaped bastions for guns at the corners instead of round towers'), walls: z.array(z.strictObject({ line: z.array(point).min(2).max(40), gate: point.optional() })).max(MOST.baileys).describe('Walls between the yards as the source shows them, each a line from wall to wall with the point of its gate; without it straight ones come by size'), towers: z.union([z.literal('corners'), z.array(point).max(80)]).describe('Towers only at the corners, or only at these points of the walls; without it also every 50 m'), bare: z.literal(true).describe('Nothing is built inside by itself but the keep: for a castle whose buildings and gardens the source shows'), gate: point.describe('Where the gate is; without it on the side of the market'), name: z.string().max(60) }).partial().required({ line: true })).max(MOST.castles).describe('Castles with an outline of their own, one closed ring each, 4 to 20 points along the outer wall, on dry land and at least 900 m². Use it when the map or the text shows the shape or the size of a castle, or more than one castle; the first is the main one. Yards, inner walls, the great house, a chapel, stables, stores and barracks inside come by themselves, so list none of them in halls, unless the source shows where they stand. Then trace the castle in full: its walls, towers, bare, each building inside as one of halls (form keep is the keep of the castle) and each garden as one of greens; whatever lies inside the ring belongs to the castle. The market must lie outside, and the wall of the town joins the castle where they meet'),
  chains: z.array(z.array(point).length(2)).max(MOST.chains).describe('Chains across a harbour mouth, two points on its two sides, 20 to 420 m of open water. An end at a fort or at the head of a mole is held by it, any other gets a tower'),
  spans: range(SPANS).describe('Metres along a canal between the bridges that come by themselves. Usual: 400 where avenues cross the canal, otherwise 160. Leave it out unless the source shows many more or fewer'),
  bridges: z.array(z.strictObject({ at: point, width: range(BRIDGE), name: z.string().max(60) }).partial().required({ at: true })).max(MOST.bridges).describe('Bridges of the map that no avenue makes, and every bridge with a name of its own, also when an avenue crosses there. Over canals they come on top of the others. As soon as this list is there, rivers (not canals) are crossed only where it says, so then list all their bridges'),
  core: told(CORES, 'Streets of the oldest part'),
  density: range(FABRIC.density).describe('Share of land under houses, 1 is usual'), houses: range(FABRIC.houses).describe('Size of houses, 1 is usual'), lanes: range(FABRIC.lanes).describe('Width of side streets, 1 is usual'),
}).partial()

const where = z.union([point, z.strictObject({ from: z.string().describe('Key of a place or a district, such as market or district:1-3'), side: side.optional(), metres: z.number().min(1).max(5000).optional() })]).describe('A point, or metres to a side of a place')
export const spotOnPlan = where
const key = z.string().max(40)
export const planEdit = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('move'), key, at: where }),
  z.strictObject({ do: z.literal('add'), kind: z.enum(PLACES), at: where.optional(), line: z.array(where).min(2).max(80).optional().describe('For a river, a canal, a street, an avenue, an outline, a square, a green, a pond, a marsh, a wharf, a mole, a ferry, an embankment, a chain, a citadel or a bailey, instead of at. A dock (shipyard), a mill (water mill on a river or canal), a quarry (outside the town) and a fort take at. An embankment is a line along the shore that becomes a paved quay, a chain two points on the sides of a harbour mouth. A wharf is a line along the shore that gets jetties, a mole a breakwater in the water, a ferry two points on two shores. A street is one more side street in the order of its points; ends within 16 m of a street are joined to it. An avenue is a main street: the quarters are laid anew along it. An outline without line fixes the border the town has now, so that its points can be moved. A square, a green, a pond and a marsh are closed rings of three points or more; a green, a pond or a marsh may also come with at alone and gets a usual size. A citadel is a castle with an outline of its own, a closed ring of three points or more: drawn over the castle of the town it replaces it, elsewhere it is one more castle; without line and at it gives the present castle an outline, so that its points can be moved. A bailey is a wall inside a citadel, a line from wall to wall; a gate comes by itself. A hall or a green put inside a citadel belongs to it, and a hall of the form keep becomes its keep'), hall: z.strictObject({ model: hallModel, form: hallForm, size: hallSize, turn: hallTurn, name: z.string().max(60) }).partial().optional().describe('With kind hall and at: the building that gets this place'), green: z.strictObject({ kind: told(GREENS, 'What it is'), name: z.string().max(40) }).partial().optional().describe('With kind green; without it a park') }),
  z.strictObject({ do: z.literal('remove'), key }),
  z.strictObject({ do: z.literal('set'), key, to: z.strictObject({
    name: z.string().max(40), stage: whole(EPOCHS), share: z.number().min(0.05).max(5), open: z.boolean(), radius: z.number(), height: range(HILL.height), width: z.number(),
    density: range(FABRIC.density).nullable(), ward: one(WARDS).nullable(), size: hallSize, turn: hallTurn.nullable(), model: hallModel.nullable(), form: hallForm.nullable(), green: one(GREENS), yards: whole(YARDS).nullable(), bastions: z.boolean(), towers: z.literal('corners').nullable(), bare: z.boolean(),
  }).partial() }).describe('Nuclei: name, stage, share, open. Hill: radius, height. Bridge: width, name. River, canal, street, avenue, mole: width. Isle, fort: radius. Hall: name, model, form, size, turn; turn null lets it find its front. Green: name, green (its kind). Citadel: name, yards (null: by its size), bastions, towers (corners, or null for more of them), bare (nothing inside by itself). District: name, density, ward; null (for name an empty string) gives the usual back'),
  z.strictObject({ do: z.literal('town'), to: z.strictObject({ population: whole(POPULATION), epochs: whole(EPOCHS), walls: one(WALLS), moats: one(MOATS), outskirts: one(OUTSKIRTS), arms, core: one(CORES), density: range(FABRIC.density), houses: range(FABRIC.houses), lanes: range(FABRIC.lanes), spans: range(SPANS) }).partial() }),
])


const share = z.number().min(0).max(1)
export const districtSet = z.strictObject({
  ward: one(WARDS), minFloors: z.int().min(1).max(6), maxFloors: z.int().min(1).max(8), stone: share, brick: share, logs: share, planks: share, timber: share, fantasy: share,
  openings: one(CHOICES.openings), roof: one(CHOICES.roof), roofCover: one(CHOICES.cover), wallColours: z.array(colour).min(1).max(12), roofColours: z.array(colour).min(1).max(12),
  workshops: z.number().min(0).max(0.6), shops: z.number().min(0).max(0.6), things: z.number().min(0).max(2).describe('Multiplies things in the streets'),
})
export const houseSet = z.strictObject({
  kind: keys(KINDS), floors: z.int().min(1).max(8), walls: one(CHOICES.walls), roof: one(CHOICES.roof), cover: one(CHOICES.cover), openings: one(CHOICES.openings), gables: one(CHOICES.gables), temple: told(CHOICES.cathedral.slice(1), 'Form of a church or a cathedral'), castle: told(CHOICES.castle.slice(1), 'Form of a castle'), fantasy: share, wallColour: colour, roofColour: colour,
  model: z.string().describe('Number of an own model that stands on this plot instead of the house, its front to the street; its size is fitted to the plot. null gives the house back'),
})
/** Every field may be left out, and null gives the value back to the level above. */
const loose = <S extends z.ZodRawShape>(o: z.ZodObject<S>) => z.strictObject(Object.fromEntries(Object.entries(o.shape).map(([k, v]) => [k, (v as z.ZodType).nullable().optional()])))
const thingKind = z.union([z.enum(THING_KINDS as [string, ...string[]]), z.string().regex(/^own:[a-z0-9-]+$/)]).describe('An ordinary kind, or own: and the number of an own model, such as own:windmill-k3f9')
export const lookChange = {
  preset: told(PRESETS.map(p => [p.id, p.title] as const), 'Style of the whole city').optional(),
  options: z.record(z.string(), z.unknown()).optional().describe('Settings of the whole city by path, for example {"weather.kind": "rain", "buildings.roofPitch": 52}. editor_state with options: true lists them all with limits'),
  districts: z.array(z.strictObject({ district: z.int().min(-1).describe('Number from editor_state; -1 is the land outside'), set: loose(districtSet).nullable().describe('null drops all changes of the district') })).max(80).optional(),
  houses: z.array(z.strictObject({ house: z.int().min(0).describe('Number from find_buildings'), set: loose(houseSet).nullable().describe('null drops all changes of the house') })).max(200).optional(),
  halls: z.array(z.strictObject({ hall: z.int().min(0).describe('Number from editor_state'), form: hallForm.nullable().describe('Ready look; null gives back the one of the plan') })).max(40).optional().describe('Big buildings of a town of the plan (palace, town hall, monastery) with another ready look on the same ground'),
  things: z.array(z.discriminatedUnion('do', [
    z.strictObject({ do: z.literal('add'), kind: thingKind, at: point, turn: z.number().optional().describe('Where its front looks, degrees from east to north. Leave it out for an own building: it then faces the nearest street'), place: z.string().optional().describe('h12 for the yard of house 12') }),
    z.strictObject({ do: z.literal('clear'), place: z.string(), kind: thingKind.optional() }),
    z.strictObject({ do: z.literal('reset'), place: z.string() }),
  ])).max(100).optional().describe('Barrels, carts, stalls and the like, and own models: a building is put on free land the same way, it takes the nearest free place within 14 m'),
  swaps: z.array(z.strictObject({ kind: z.enum(THING_KINDS as [string, ...string[]]), model: z.string().nullable().describe('Number of an own model; null gives the ordinary thing back') })).max(60).optional().describe('An own model instead of an ordinary thing everywhere in the city, such as all lamps'),
  drop: z.array(z.string()).max(60).optional().describe('Takes own models out of the open city with everything made of them; the library keeps them'),
  streets: z.array(z.discriminatedUnion('do', [
    z.strictObject({ do: z.literal('lay'), line: z.array(point).min(2).max(80).describe('Course of the street in order. Ends within 16 m of a street are joined to it; the course goes around houses where a detour of a few metres does it'), width: range(WAY).optional().describe('Metres, 3 for a lane (default), 5 for a street with carts') }),
    z.strictObject({ do: z.literal('close'), at: point.describe('On a street laid with lay') }).describe('Takes such a street back, with the houses it had cost'),
    z.strictObject({ do: z.literal('raze'), house: z.int().min(0) }), z.strictObject({ do: z.literal('rebuild'), house: z.int().min(0) }),
    z.strictObject({ do: z.literal('level'), at: point.describe('On a flight of stairs in a street') }).describe('This one flight becomes a slope'), z.strictObject({ do: z.literal('steps'), at: point }).describe('Gives such a flight back'),
  ])).max(40).optional().describe('Single streets, houses and stairs of the open city, without building the plan anew'),
  site: z.array(z.discriminatedUnion('do', [
    z.strictObject({ do: z.literal('move'), house: z.int().min(0), to: point.optional().describe('New middle of the house'), by: point.optional().describe('Instead of to: metres [east, north] from where it stands'), turn: z.number().min(-360).max(360).optional().describe('Degrees counterclockwise from how it stands now. Leave it out to keep the house facing its street; alone it turns the house in place') }).describe('Moves a house with its things. It takes the nearest free place within 14 m and never stands on a street, a wall, water or another house'),
    z.strictObject({ do: z.literal('unmove'), house: z.int().min(0) }),
    z.strictObject({ do: z.literal('land'), how: z.enum(['smooth', 'level', 'raise', 'lower']).describe('smooth takes away a step, a bump or a pit; level makes it flat'), ring: z.array(point).min(3).max(80).optional().describe('Outline of the land, such as a ring drawn by the user'), at: point.optional().describe('Instead of ring, with radius'), radius: range(PATCH).optional().describe('Metres, 12 by default'), by: range(LIFT).optional().describe('Metres for raise and lower, 3 by default'), to: z.number().min(0).max(300).optional().describe('For level: height above the water, usual is the middle height there') }).describe('Puts a patch of land right; its edge runs out softly, houses on it follow'),
    z.strictObject({ do: z.literal('unland'), at: point }).describe('Takes the last such patch at the point back'),
    z.strictObject({ do: z.literal('raze_tower'), at: point.describe('On the tower or within 5 m') }).describe('Removes one tower of a wall or a gate; the wall stays whole'), z.strictObject({ do: z.literal('rebuild_tower'), at: point }),
  ])).max(40).optional().describe('Moves houses, repairs the land and removes single towers of the open city'),
}
export const hour = z.number().min(0).max(24)
/** The look that a town keeps. Districts and houses are left out: their numbers change with the plan. */
export const townLook = z.strictObject({
  preset: lookChange.preset, options: z.record(z.string(), z.unknown()).optional().describe('Settings by path, over the preset. For what sources say of colours and materials: buildings.wallColours and buildings.roofColours (lists of #rrggbb), buildings.stone, brick, timber, planks (shares 0..1; a stone wall keeps the colour of stone, plaster takes wallColours), buildings.roofCover (tile|slate|thatch|shingle|turf), buildings.roofPitch (15..65), buildings.minFloors, buildings.maxFloors, landmarks.stoneColour, landmarks.roofColour, walls.stoneColour, walls.roofColour, walls.height (4..20), walls.towerRoof (cone|spire|dome|pagoda|open), weather.kind. A wrong path is refused with a reason'),
  hour: hour.optional(),
  swaps: z.array(z.strictObject({ kind: z.enum(THING_KINDS as [string, ...string[]]), model: z.string() })).max(60).optional().describe('Own models instead of ordinary things everywhere'),
  things: z.array(z.strictObject({ kind: z.string().regex(/^own:[a-z0-9-]+$/), at: point })).max(40).optional().describe('Own things on free land; each takes the nearest free place within 14 m. Buildings belong into halls of the conditions, where the plan keeps ground for them'),
})
const share100 = z.number().min(0).max(100)
export const sourceNumber = z.int().min(1).max(9999)
export const fitting = z.strictObject({
  middle: z.tuple([share100, share100]).describe('Point of the picture [from the left, from the top], in percent, that becomes [0, 0] of the map: the middle of the walled town'),
  across: z.number().min(50).max(60_000).describe('Width of the whole picture in metres, from its scale bar or from a known length'),
  north: z.number().min(-360).max(360).default(0).describe('Where north points in the picture, degrees clockwise from up'),
})
export const finding = z.strictObject({
  topic: z.string().min(1).max(60).describe('What it is about, in the language of the user: Harbour, Walls, Population, Roofs'), text: z.string().min(1).max(400).describe('In Russian, in own words'),
  from: z.array(sourceNumber).max(24).describe('Numbers of the sources; empty only for a guess'), sure: z.enum(['source', 'guess', 'conflict']).describe('source = they say or show it; guess = nobody says it, you decided; conflict = they disagree, and the text says how and what was chosen'),
})
export const buildingKind = keys(KINDS), buildingGroup = keys(GROUP_TITLES)

const three = z.tuple([z.number(), z.number(), z.number()]), two = z.tuple([z.number(), z.number()]), skin = z.enum(Object.keys(SKINS) as [string, ...string[]])
/** One flat list of fields for all shapes; core/models.ts tells which of them a shape needs. */
export const modelPart = z.strictObject({
  shape: z.enum(SHAPE_NAMES as [string, ...string[]]), name: z.string().max(60).describe('A word in the language of the user, for later changes'),
  at: three.describe('Middle of the foot of the part [x, y, z]; for beam its start. Default [0,0,0]'), turn: z.number().describe('Degrees around z, from the front to the left'), tilt: z.number().describe('Degrees, leans the top to the front'), roll: z.number().describe('Degrees, leans the top to the right'),
  skin: skin.describe('Material'), colour: colour.describe('Every material has a usual colour; give one to change it'),
  mirror: z.enum(['x', 'y', 'xy']).describe('The same part also on the other side: x front and back, y left and right, xy all four corners'), row: z.strictObject({ count: z.int().min(1).max(200), step: three }).describe('A row of copies'), ring: z.strictObject({ count: z.int().min(1).max(200), axis: z.enum(['x', 'y', 'z']).optional(), centre: three.optional(), span: z.number().optional() }).describe('Copies turned around an axis (z) through centre ([0,0,0]) over span degrees (360): columns, sails with axis x, spokes with axis y'),
  size: z.array(z.number()).min(2).max(3).describe('box, roof, steps: [depth x, length y, height z]. door, window: [width, height]. battlements: [depth, length]'),
  taper: z.number().describe('box: size of the top against the foot, 0 is a pyramid'), radius: z.number(), top: z.number().describe('tube: radius at the top, 0 is a cone'), high: z.number().describe('tube, ball, slab, battlements'), sides: z.int().describe('tube: 3 to 24'),
  form: z.enum(['half', 'pointed', 'onion', 'gable', 'hip', 'shed', 'flat', 'arch', 'round']).describe('dome: half, pointed, onion. roof: gable, hip, shed. door: flat, arch. window: flat, arch, round'),
  over: z.number().describe('roof: overhang of the eaves, 0.3'), ridge: z.enum(['x', 'y']).describe('roof: direction of the ridge, y'), gable: z.strictObject({ skin: skin.optional(), colour: colour.optional() }).describe('roof: the walls under the slopes'),
  to: three.describe('beam: its end, in the same axes as at'), thick: z.number().describe('beam'), thin: z.number().describe('beam: thickness at the end'), round: z.boolean().describe('beam'), width: z.number().describe('wheel'),
  outline: z.array(two).min(3).max(40).describe('slab: corners [x, y] around at, for any plan'), points: z.array(three).min(3).max(12).describe('cloth: corners [x, y, z] around at, in order'), hangs: z.boolean().describe('cloth: hangs freely and moves in the wind'), scale: z.number().describe('barrel, crate, sack, basket'),
}).partial().required({ shape: true })
export const modelParts = z.array(modelPart).min(1).max(MOST_PARTS)
