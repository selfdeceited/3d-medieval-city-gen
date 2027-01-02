import { tr } from './lang.ts'
import { NO_STAIRS, USUAL_STAIRS } from './stairs.ts'
import type { Flavour } from './fantasy.ts'
import type { Ruin } from './ruins.ts'
import type { BridgeKind } from './bridges.ts'
import { THING_KINDS, type UsualKind } from './things.ts'

export type RoofType = 'gable' | 'hip' | 'pyramid' | 'flat'
/** In texture order; see build/environment/pavement.ts. */
export const PAVINGS = ['cobble', 'setts', 'flags', 'brick', 'gravel', 'earth', 'planks'] as const
export type Paving = (typeof PAVINGS)[number]
/** Heads of windows and doors. */
export type Openings = 'square' | 'round' | 'pointed'
export type Gables = 'plain' | 'stepped' | 'bell' | 'dragon' | 'horses' | 'horsehead'
/** Which way the roofs lie: as the outline of the house asks, with the gable or with the eaves to the street. */
export type Ridges = 'free' | 'gables' | 'eaves'
/** Outline of the towers of a wall: round, square, or a round one that narrows upwards. */
export type TowerPlan = 'round' | 'square' | 'tapered'
/** Slanting braces between the posts, or posts and rails alone. */
export type Framing = 'braced' | 'posts'
export type Masonry = 'stone' | 'brick' | 'plaster' | 'logs'
export type Rampart = 'stone' | 'brick' | 'logs' | 'palisade'
/** Shape of the blocks on top of a wall. */
export type Merlon = 'square' | 'swallow' | 'pointed' | 'round'
export type FenceKind = 'planks' | 'pickets' | 'wattle' | 'rails' | 'hedge' | 'stone' | 'iron'
/** Forms of a great church: two towers at the front, one, a high middle, or one simple body. */
export type TemplePlan = 'twin' | 'west' | 'crossing' | 'hall'
/** Forms of a castle: a square tower, a round one, ranges around a yard, or a ring of walls within the other. */
export type CastlePlan = 'keep' | 'donjon' | 'court' | 'shell'
export type Temple = 'gothic' | 'basilica' | 'domed' | 'minarets' | 'ottoman' | 'tented' | 'whitestone' | 'whitecathedral' | 'stave' | 'pagoda' | 'pyramid'
export type TowerRoof = 'cone' | 'spire' | 'dome' | 'pagoda' | 'open'
export type Flora = 'mixed' | 'palms' | 'cypress' | 'bare' | 'taiga' | 'pines' | 'blossom' | 'jungle'
/** Which things stand in the streets besides the usual ones. */
export type Goods = 'common' | 'desert' | 'islands' | 'port' | 'gothic' | 'wooden' | 'fjord' | 'mountain' | 'east' | 'china' | 'balkan' | 'maya'
/** What shops show to the street: striped awnings, plain cloth over arched openings, sails on poles over pointed ones, wooden hoods, or short curtains under a tiled hood. */
export type Fronts = 'striped' | 'plain' | 'sails' | 'hoods' | 'curtains'
export type RoofCover = 'tile' | 'slate' | 'thatch' | 'shingle' | 'turf'

/** Everything the user can change about the models. Plain JSON, so it can be sent to the worker and saved. */
export type LandShape = 'plain' | 'hill' | 'mesa' | 'slope' | 'foothill' | 'valley'
export type LandSide = 'auto' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow'

export interface StyleOptions {
  /** Changes the variety without changing the map. */
  seed: number
  buildings: {
    /** How much the kinds of districts differ, 0..1; see core/wards.ts. */
    wards: number
    /** Multiplies storey height. 1 = 2.8 m storeys. */
    heightScale: number
    minFloors: number
    maxFloors: number
    /** 0..1: how strongly houses grow towards the main square. */
    centreBias: number
    /** Relative weights of the roof types. All zero counts as all gable. */
    roofs: Record<RoofType, number>
    /** Degrees, 15..65. */
    roofPitch: number
    roofCover: RoofCover
    ridges: Ridges
    /** Share of plastered houses that show a timber frame, 0..1. */
    timber: number
    /** Share of houses built of bare stone, 0..1. */
    stone: number
    /** Share of the remaining houses built of brick, 0..1. */
    brick: number
    /** Shares of the houses left after that built of logs and of boards, 0..1. */
    logs: number
    planks: number
    /** Share of the other houses of two storeys and more that stand on a stone ground floor, 0..1. */
    base: number
    openings: Openings
    framing: Framing
    /** Shares of houses with carved window surrounds and gable boards, and with a balcony. */
    carving: number
    balconies: number
    /** How far the roofs reach over the walls, metres. Narrow gaps between houses keep it shorter. */
    eaves: number
    /** How much the corners of the roofs turn up, 0..1. */
    corners: number
    /** Share of the shallow roofs held down with poles and stones, 0..1. */
    roofStones: number
    /** Share of upper windows behind carved wooden lattice, 0..1. */
    lattice: number
    /** What rises above the ends of gable roofs. */
    gables: Gables
    /** How much the roofs sweep up from flat eaves, 0..1. */
    roofCurve: number
    /** Shares of houses with a dome or an awning on a flat roof, a round turret at the corner, iron spikes on the ridge. */
    domes: number
    terraces: number
    turrets: number
    /** Share of houses with a turret on the roof; large ones have it more often. */
    crowns: number
    /** Steepness of the roofs of turrets against the usual one. */
    crownPitch: number
    finials: number
    /** How far each upper storey hangs over the one below, metres 0..0.6. Free edges only. */
    jetty: number
    /** Windows of the ground floor against the usual number, 0..1. */
    lowWindows: number
    /** Shares of the houses, 0..1: with a yard inside or with vaults on a flat roof, with stairs outside to the upper floor, with a tower of the family. */
    courts: number
    vaults: number
    stairs: number
    towers: number
    /** Living rooms over a low cellar floor with a covered flight of steps, and roofed walks along the side walls. */
    undercroft: number
    galleries: number
    /** Share of the houses whose upper floors reach over the street in a closed bay. */
    bays: number
    /** Share of the plastered houses with a painted band along the foot of the walls. */
    bands: number
    windows: boolean
    chimneys: boolean
    /** Dormers, and the bell turrets and windmills that trades set on their roofs. */
    rooftops: boolean
    wallColours: string[]
    brickColours: string[]
    bandColours: string[]
    /** Bare stone of houses, yards, bridges and quays; the walls of the town have their own. */
    stoneColour: string
    roofColours: string[]
    timberColour: string
    /** Random lightness and hue shift per house, 0..1. */
    colourVariation: number
  }
  trades: {
    /** Share of plots with a street front that hold a workshop, 0..0.6. */
    workshops: number
    /** The same for shops; more of them near the centre. */
    shops: number
    /** Multiplies the number of taverns, schools, hospitals and so on, 0..2. */
    civic: number
    fronts: Fronts
  }
  landmarks: {
    temple: Temple
    masonry: Masonry
    /** What the great church and the castle are like; `auto` lets every town have its own. */
    cathedral: TemplePlan | 'auto'
    castle: CastlePlan | 'auto'
    /** Multiplies the height of the castle, cathedral and churches. */
    heightScale: number
    stoneColour: string
    roofColour: string
  }
  walls: {
    height: number
    towerHeight: number
    towerRoof: TowerRoof
    towerPlan: TowerPlan
    /** Steepness of the roofs of towers against the usual one. */
    towerPitch: number
    material: Rampart
    battlements: boolean
    merlons: Merlon
    /** Against the usual thickness. */
    thickness: number
    stoneColour: string
    roofColour: string
  }
  /** Fences and low walls between yards: all of one kind or each as on the map, their height against the usual one, and how round their corners are. */
  fences: { kind: FenceKind | 'map' | 'none'; height: number; round: number }
  /** What bridges for carts and those for walkers are; `mixed` leaves it to the town and the place. */
  bridges: { main: BridgeKind | 'mixed'; foot: BridgeKind | 'mixed' }
  /** What the watch has closed: leaves of the drawbridges are up, chains hang across the harbour. */
  watch: { bridges: boolean; chains: boolean }
  things: {
    /** Multiplies the number of all things, 0..2. */
    amount: number
    /** The same for every kind; 0 removes it. */
    kinds: Record<UsualKind, number>
  }
  roads: {
    /** Surface of the main roads in town, the lanes between houses, the squares and the roads outside. */
    main: Paving
    street: Paving
    square: Paving
    country: Paving
    mainColour: string
    streetColour: string
    squareColour: string
    countryColour: string
    /** Multiplies the width of the main roads, 0.6..1.6. */
    width: number
    /** Kerb stones along paved main roads and squares. */
    kerb: boolean
    /** How far the edges of roads and streets, and those of squares, melt into what lies beside them, 0..1. */
    blend: number
    squareBlend: number
    /** Squares of a drawn map keep the surfaces that their author chose. */
    drawn: boolean
    /** 0 = swept, 1 = half buried in dirt. */
    wear: number
    /** Lanes steeper than this become stairs, metres of rise per metre; NO_STAIRS means none. */
    stairs: number
  }
  weather: {
    kind: Weather
    /** How much of it, 0..1. */
    power: number
    /** 0 = calm, 1 = storm. */
    wind: number
    /** Where the wind comes from. */
    from: Exclude<LandSide, 'auto'>
  }
  water: {
    /** Speed of the rivers, 0..2. */
    flow: number
    /** Height of the waves, 0..2; the wind raises them too. */
    waves: number
    /** Metres above or below the usual level. */
    level: number
    /** Metres the sea rises and falls. */
    tide: number
  }
  night: {
    /** Brightness of lamps, braziers and fires, 0..2. */
    lamps: number
    /** 0 = bright moon, 1 = hardly any light. */
    dark: number
    /** What a lighthouse sends out. */
    lighthouse: 'beams' | 'fire' | 'still'
  }
  land: {
    shape: LandShape
    /** Metres from the lowest to the highest part of the shape. */
    height: number
    /** Where the mountain or the upper end of the slope is. */
    side: LandSide
    /** Height of the hill under the citadel, metres. */
    castle: number
    /** 0 = gentle, 1 = cliffs. */
    steep: number
    /** Part of the mountains under snow, 0..1. */
    snow: number
  }
  environment: {
    /** Natural hills on any land: 0 = none, 1 = strongest. */
    relief: number
    /** 0..1 */
    trees: number
    /** Share of the fields with fruit trees or vines, 0..1. */
    orchards: number
    /** What grows here. */
    flora: Flora
    goods: Goods
    grassColour: string
    fieldColours: string[]
    /** Bare soil: yards, verges, shores, dirt on the roads. */
    roadColour: string
    waterColour: string
  }
  /** Lies over any style; at degree 0 the city is an ordinary one. */
  fantasy: { kind: Flavour; degree: number }
  /** Shares in ruins of the houses and of the length of the city walls, 0..1, and what has become of the houses. */
  ruins: { houses: number; walls: number; kind: Ruin }
}

/** Allowed range of every number, for sliders and for files from outside. */
export const LIMITS: Record<string, readonly [number, number]> = {
  'ruins.houses': [0, 1], 'ruins.walls': [0, 1],
  seed: [0, 2 ** 31 - 1],
  'buildings.wards': [0, 1], 'buildings.heightScale': [0.6, 1.8], 'buildings.minFloors': [1, 6], 'buildings.maxFloors': [1, 8], 'buildings.centreBias': [0, 1],
  'buildings.roofs.gable': [0, 1], 'buildings.roofs.hip': [0, 1], 'buildings.roofs.pyramid': [0, 1], 'buildings.roofs.flat': [0, 1], 'buildings.roofPitch': [15, 65],
  'buildings.timber': [0, 1], 'buildings.stone': [0, 1], 'buildings.jetty': [0, 0.6], 'buildings.brick': [0, 1], 'buildings.logs': [0, 1], 'buildings.planks': [0, 1], 'buildings.base': [0, 1], 'buildings.carving': [0, 1], 'buildings.balconies': [0, 1], 'buildings.eaves': [0.2, 1.4], 'buildings.corners': [0, 1], 'buildings.roofStones': [0, 1], 'buildings.lattice': [0, 1], 'buildings.roofCurve': [0, 1], 'buildings.domes': [0, 1], 'buildings.terraces': [0, 1], 'buildings.turrets': [0, 1], 'buildings.crowns': [0, 1], 'buildings.finials': [0, 1], 'fantasy.degree': [0, 1], 'buildings.colourVariation': [0, 1], 'buildings.lowWindows': [0, 1], 'buildings.courts': [0, 1], 'buildings.vaults': [0, 1], 'buildings.stairs': [0, 1], 'buildings.towers': [0, 0.3], 'buildings.undercroft': [0, 1], 'buildings.galleries': [0, 1], 'buildings.bays': [0, 1], 'buildings.bands': [0, 1],
  'trades.workshops': [0, 0.6], 'trades.shops': [0, 0.6], 'trades.civic': [0, 2],
  'landmarks.heightScale': [0.6, 1.8], 'walls.height': [4, 20], 'walls.thickness': [0.6, 1.8], 'fences.height': [0.5, 2.5], 'fences.round': [0, 1], 'walls.towerHeight': [6, 32], 'walls.towerPitch': [0.4, 2], 'buildings.crownPitch': [0.4, 2], 'roads.width': [0.6, 1.6], 'roads.wear': [0, 1], 'roads.blend': [0, 1], 'roads.squareBlend': [0, 1], 'roads.stairs': [0.08, NO_STAIRS], 'environment.relief': [0, 1], 'environment.orchards': [0, 1], 'land.height': [10, 500], 'land.castle': [0, 80], 'land.steep': [0, 1], 'land.snow': [0, 1], 'weather.power': [0, 1], 'weather.wind': [0, 1], 'water.flow': [0, 2], 'water.waves': [0, 2], 'water.level': [-0.9, 0.9], 'water.tide': [0, 1], 'night.lamps': [0, 2], 'night.dark': [0, 1], 'things.amount': [0, 2], ...Object.fromEntries(THING_KINDS.map(k => [`things.kinds.${k}`, [0, 2] as const])), 'environment.trees': [0, 1],
}
export const CHOICES = {
  roof: [['gable', tr('Gabled##roof')], ['hip', tr('Hipped##roof')], ['pyramid', tr('Pyramid##roof')], ['flat', tr('Flat##roof')]],
  cover: [['tile', tr('Tiles')], ['slate', tr('Slate')], ['thatch', tr('Thatch')], ['shingle', tr('Shingles')], ['turf', tr('Turf')]],
  ridges: [['free', tr('As the house stands')], ['gables', tr('Gables to the street')], ['eaves', tr('Eaves to the street')]],
  towerPlan: [['round', tr('Round##towers')], ['square', tr('Square##towers')], ['tapered', tr('Narrowing upwards')]],
  fronts: [['striped', tr('Striped awnings')], ['plain', tr('Plain cloth, arches')], ['sails', tr('Sails on poles')], ['hoods', tr('Wooden hoods')], ['curtains', tr('Short curtains')]],
  walls: [['plaster', tr('Plaster')], ['timber', tr('Timber frame')], ['stone', tr('Stone')], ['brick', tr('Brick')], ['planks', tr('Planks')], ['logs', tr('Logs')]],
  paving: [['cobble', tr('Cobbles')], ['setts', tr('Setts')], ['flags', tr('Stone slabs')], ['brick', tr('Herringbone brick')], ['gravel', tr('Gravel')], ['earth', tr('Trodden earth')], ['planks', tr('Planks')]],
  land: [['plain', tr('Plain')], ['hill', tr('City on a hill')], ['mesa', tr('City on a plateau')], ['slope', tr('City on a slope')], ['foothill', tr('At the foot of a mountain')], ['valley', tr('In a mountain valley')]],
  side: [['auto', tr('Choose for me')], ['n', tr('North')], ['ne', tr('North-east')], ['e', tr('East')], ['se', tr('South-east')], ['s', tr('South')], ['sw', tr('South-west')], ['w', tr('West')], ['nw', tr('North-west')]],
  weather: [['clear', tr('Clear')], ['cloudy', tr('Cloudy')], ['rain', tr('Rain')], ['storm', tr('Thunderstorm')], ['fog', tr('Fog')], ['snow', tr('Snow')]],
  wind: [['n', tr('North')], ['ne', tr('North-east')], ['e', tr('East')], ['se', tr('South-east')], ['s', tr('South')], ['sw', tr('South-west')], ['w', tr('West')], ['nw', tr('North-west')]],
  lighthouse: [['beams', tr('Turning beams')], ['fire', tr('Flickering fire')], ['still', tr('Steady light')]],
  towerRoof: [['cone', tr('Pyramid##tower top')], ['spire', tr('Sharp spire')], ['dome', tr('Dome')], ['pagoda', tr('Tiers')], ['open', tr('Open platform')]],
  openings: [['square', tr('Rectangular')], ['round', tr('Arched')], ['pointed', tr('Pointed')]],
  gables: [['plain', tr('Plain##gables')], ['stepped', tr('Stepped')], ['bell', tr('Curved')], ['dragon', tr('Dragon heads')], ['horses', tr('Horse heads')], ['horsehead', tr('Fire walls in steps')]],
  turret: [['none', tr('None##turret')], ['cone', tr('Round with a cone')], ['tent', tr('Folded tent')], ['star', tr('Four-rayed spire')], ['dome', tr('Small dome')], ['tiers', tr('Tiers')], ['peak', tr('Square with a pyramid')], ['round', tr('Round with battlements')], ['square', tr('Square with battlements')], ['penta', tr('Pentagon with battlements')], ['skirt', tr('Drum in a wide roof')]],
  framing: [['braced', tr('With braces')], ['posts', tr('Posts only')]],
  rampart: [['stone', tr('Stone')], ['brick', tr('Brick')], ['logs', tr('Logs')], ['palisade', tr('Palisade')]],
  merlon: [['square', tr('Square##battlements')], ['swallow', tr('Swallowtail')], ['pointed', tr('Pointed##battlements')], ['round', tr('Rounded##battlements')]],
  fence: [['planks', tr('Planks')], ['pickets', tr('Pickets')], ['wattle', tr('Wattle')], ['rails', tr('Rails')], ['hedge', tr('Hedge')], ['stone', tr('Low stone wall')], ['iron', tr('Iron railings')]],
  bridge: [['stone', tr('Stone arches')], ['brick', tr('Brick arches')], ['shops', tr('Stone with shops')], ['wood', tr('Planks on posts')], ['covered', tr('Covered, of timber')], ['arched', tr('High timber arc')], ['rope', tr('Hanging on ropes')]],
  masonry: [['stone', tr('Stone')], ['brick', tr('Brick')], ['plaster', tr('Whitewashed plaster')], ['logs', tr('Logs')]],
  cathedral: [['auto', tr('Every city its own')], ['twin', tr('Two towers')], ['west', tr('One tower')], ['crossing', tr('High middle')], ['hall', tr('One volume')]],
  castle: [['auto', tr('Every city its own')], ['keep', tr('Square tower')], ['donjon', tr('Round tower')], ['court', tr('Palace around a court')], ['shell', tr('Double walls')]],
  temple: [['gothic', tr('Gothic')], ['basilica', tr('Basilicas with round arches')], ['domed', tr('Domed with a bell tower')], ['minarets', tr('Domed with minarets')], ['ottoman', tr('Low dome and pencil minarets')], ['tented', tr('Tent-roofed')], ['whitestone', tr('White stone with onion domes')], ['whitecathedral', tr('White-stone cathedral, tent-roofed churches')], ['stave', tr('Stave churches')], ['pagoda', tr('Pagodas')], ['pyramid', tr('Stepped pyramids')]],
  flora: [['mixed', tr('Usual##trees')], ['palms', tr('Palms')], ['cypress', tr('Cypresses')], ['bare', tr('Bare')], ['taiga', tr('Birches and spruces')], ['pines', tr('Conifers')], ['blossom', tr('Cherries and bamboo')], ['jungle', tr('Jungle')]],
  goods: [['common', tr('Usual##objects')], ['desert', tr('Desert')], ['islands', tr('Islands')], ['port', tr('Port')], ['gothic', tr('Gothic##style')], ['wooden', tr('Wooden city')], ['fjord', tr('Fjord')], ['mountain', tr('Mountains')], ['balkan', tr('Balkan city')], ['china', tr('Chinese city')], ['east', tr('Japanese city')], ['maya', tr('Mesoamerican city')]],
  ruin: [['old', tr('Abandoned')], ['burnt', tr('Burnt down')]],
  flavour: [['elven', tr('Elven')], ['dwarven', tr('Dwarven')], ['arcane', tr('City of mages')]],
} as const
/** What one temple can be; a cathedral alone among wooden churches is a matter of the whole city. */
export const TEMPLE_STYLES = CHOICES.temple.filter(([k]) => k !== 'whitecathedral')

/** What the city can ask of its bridges. */
export const BRIDGE_WISHES = [['mixed', tr('Every bridge its own')], ...CHOICES.bridge] as const

/** What each paving looks like when nobody chose a colour. */
export const NATURAL: Record<Paving, string> = { cobble: '#a0958a', setts: '#a8a196', flags: '#c9bfa9', brick: '#b4694b', gravel: '#b3a78f', earth: '#a5835a', planks: '#a08058' }

/** Height that suits a shape when nobody chose one. */
export const LAND_HEIGHT: Record<LandShape, number> = { plain: 60, hill: 60, mesa: 45, slope: 70, foothill: 190, valley: 160 }
/** The same for a town of a given radius: mountains grow with the city below them. */
export const landHeight = (s: LandShape, radius: number): number => Math.min(landRange(s)[1], Math.round((LAND_HEIGHT[s] * (s === 'foothill' || s === 'valley' ? Math.max(1, Math.min(2, radius / 380)) : 1)) / 5) * 5)
/** A town cannot stand on a hill as high as a mountain. */
export const landRange = (s: LandShape): readonly [number, number] => (s === 'foothill' || s === 'valley' ? [40, 500] : [10, 120])

export interface Preset { id: string; title: string; hint: string; options: StyleOptions }

const halfTimbered: StyleOptions = {
  seed: 1,
  buildings: {
    wards: 1, heightScale: 1, minFloors: 1, maxFloors: 4, centreBias: 0.7,
    roofs: { gable: 0.78, hip: 0.2, pyramid: 0.02, flat: 0 }, roofPitch: 48, roofCover: 'tile', ridges: 'gables',
    timber: 0.65, stone: 0.12, jetty: 0.28, lowWindows: 1, courts: 0, vaults: 0, stairs: 0, towers: 0, undercroft: 0, galleries: 0, bays: 0, bands: 0, windows: true, chimneys: true, rooftops: true,
    logs: 0, planks: 0, base: 0.35, framing: 'braced', carving: 0, balconies: 0, eaves: 0.35, corners: 0, roofStones: 0,
    brick: 0, openings: 'square', lattice: 0, gables: 'plain', roofCurve: 0, domes: 0, terraces: 0, turrets: 0, crowns: 0.07, crownPitch: 1, finials: 0,
    brickColours: ['#a4553f', '#8f4634', '#b56a4c'], bandColours: ['#a8432f', '#b4553a', '#3d7f92', '#c08a3a'],
    stoneColour: '#b3a892',
    wallColours: ['#efe3c8', '#e9d6b0', '#f3ece0', '#dcc7a0', '#e6cdb0'],
    roofColours: ['#94563f', '#9f644a', '#84503f', '#8f6349', '#735045'],
    timberColour: '#4a3426', colourVariation: 0.45,
  },
  trades: { workshops: 0.11, shops: 0.14, civic: 1, fronts: 'striped' },
  landmarks: { temple: 'gothic', masonry: 'stone', cathedral: 'auto', castle: 'auto', heightScale: 1, stoneColour: '#cbbfa8', roofColour: '#4d5a66' },
  walls: { height: 9, towerHeight: 14, towerRoof: 'cone', towerPlan: 'round', towerPitch: 1, material: 'stone', battlements: true, merlons: 'square', thickness: 1, stoneColour: '#b3a892', roofColour: '#80493a' },
  fences: { kind: 'map', height: 1, round: 0 },
  bridges: { main: 'mixed', foot: 'wood' },
  watch: { bridges: false, chains: true },
  things: { amount: 1, kinds: Object.fromEntries(THING_KINDS.map(k => [k, 1])) as Record<UsualKind, number> },
  roads: {
    main: 'setts', street: 'cobble', square: 'flags', country: 'earth',
    mainColour: '#a8a196', streetColour: '#a0958a', squareColour: '#c9bfa9', countryColour: '#b89c70', width: 1, kerb: true, blend: 0.25, squareBlend: 0.25, drawn: true, wear: 0.35, stairs: USUAL_STAIRS,
  },
  weather: { kind: 'clear', power: 0.5, wind: 0.3, from: 'w' },
  water: { flow: 1, waves: 1, level: 0, tide: 0.5 },
  night: { lamps: 1, dark: 0.5, lighthouse: 'beams' },
  land: { shape: 'plain', height: 60, side: 'auto', castle: 8, steep: 0.45, snow: 0.35 },
  environment: {
    relief: 0.45, trees: 0.6, orchards: 0.3, flora: 'mixed', goods: 'common', grassColour: '#86a05a', fieldColours: ['#c9b465', '#a9ad58', '#8f9a4c', '#b98f57', '#d2c078'],
    roadColour: '#c9b48f', waterColour: '#3f7f92',
  },
  fantasy: { kind: 'elven', degree: 0 },
  ruins: { houses: 0, walls: 0, kind: 'old' },
}

const variant = (over: {
  buildings?: Partial<StyleOptions['buildings']>; landmarks?: Partial<StyleOptions['landmarks']>
  trades?: Partial<StyleOptions['trades']>; fences?: Partial<StyleOptions['fences']>; bridges?: Partial<StyleOptions['bridges']>
  walls?: Partial<StyleOptions['walls']>; roads?: Partial<StyleOptions['roads']>; environment?: Partial<StyleOptions['environment']>
}): StyleOptions => ({
  seed: 1,
  buildings: { ...halfTimbered.buildings, ...over.buildings },
  trades: { ...halfTimbered.trades, ...over.trades },
  landmarks: { ...halfTimbered.landmarks, ...over.landmarks },
  walls: { ...halfTimbered.walls, ...over.walls },
  fences: { ...halfTimbered.fences, ...over.fences },
  bridges: { ...halfTimbered.bridges, ...over.bridges },
  watch: { ...halfTimbered.watch },
  things: structuredClone(halfTimbered.things),
  roads: { ...halfTimbered.roads, ...over.roads },
  weather: { ...halfTimbered.weather },
  water: { ...halfTimbered.water },
  night: { ...halfTimbered.night },
  land: { ...halfTimbered.land },
  environment: { ...halfTimbered.environment, ...over.environment },
  fantasy: { ...halfTimbered.fantasy },
  ruins: { ...halfTimbered.ruins },
})

export const PRESETS: readonly Preset[] = [
  { id: 'half-timbered', title: tr('Half-timbered'), hint: tr('Steep tiled roofs, beams, jettied floors'), options: halfTimbered },
  {
    id: 'southern', title: tr('Southern coast'), hint: tr('Light plaster, low and flat roofs'),
    options: variant({
      buildings: {
        maxFloors: 3, centreBias: 0.5, roofs: { gable: 0.35, hip: 0.35, pyramid: 0.02, flat: 0.28 }, roofPitch: 22, ridges: 'eaves', towers: 0.05, stairs: 0.12, timber: 0, stone: 0.22, base: 0.15, jetty: 0, openings: 'round', stoneColour: '#d8c6a2',
        wallColours: ['#f4eee2', '#f0dfc4', '#ecd2ae', '#f6f1ea', '#e8c9a6'], roofColours: ['#c8704a', '#bf6540', '#d08558', '#b65c3c'], colourVariation: 0.35,
      },
      trades: { fronts: 'plain' }, fences: { kind: 'stone' },
      landmarks: { temple: 'basilica', masonry: 'plaster', stoneColour: '#ecdfc4', roofColour: '#bb6a45' },
      walls: { towerRoof: 'open', towerPlan: 'square', merlons: 'swallow', stoneColour: '#d8c6a2', roofColour: '#bb6a45' },
      roads: { main: 'flags', street: 'brick', mainColour: '#d6c6a6', streetColour: '#c4926f', squareColour: '#e4d7bc', countryColour: '#d2b98c', wear: 0.25 },
      environment: { orchards: 0.45, flora: 'cypress', goods: 'islands', grassColour: '#a3a861', fieldColours: ['#d6bf73', '#c7b061', '#9da65a', '#c79d63', '#b6b36a'], roadColour: '#d9c6a0', waterColour: '#2f8f9f' },
    }),
  },
  {
    id: 'northern', title: tr('Northern land'), hint: tr('Low houses of wood and stone under thatch'),
    options: variant({
      buildings: {
        maxFloors: 2, centreBias: 0.55, roofs: { gable: 0.6, hip: 0.4, pyramid: 0, flat: 0 }, roofPitch: 52, roofCover: 'thatch', ridges: 'eaves', timber: 0.35, stone: 0.45, jetty: 0, stoneColour: '#9a978c',
        wallColours: ['#c8b595', '#b8a583', '#d3c5a8', '#a89676'], roofColours: ['#a08a56', '#8d7a4c', '#b09a63', '#7c6d49'], timberColour: '#3b2c22',
      },
      trades: { fronts: 'hoods' }, fences: { kind: 'stone' },
      landmarks: { stoneColour: '#9d9a90', roofColour: '#3f474c' },
      walls: { height: 8, towerHeight: 12, towerPlan: 'square', stoneColour: '#8f8d84', roofColour: '#4f4438' },
      roads: { main: 'gravel', street: 'earth', square: 'cobble', mainColour: '#a39b8d', streetColour: '#97805f', squareColour: '#96958f', countryColour: '#94805f', kerb: false, wear: 0.6 },
      environment: { relief: 0.7, trees: 0.85, grassColour: '#6f8a55', fieldColours: ['#a99c5a', '#8b9150', '#7a8248', '#97794e'], roadColour: '#a8967a', waterColour: '#3a6675' },
    }),
  },
  {
    id: 'stone-capital', title: tr('Stone capital'), hint: tr('Tall stone houses under slate, mighty walls'),
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 6, centreBias: 0.8, roofs: { gable: 0.4, hip: 0.5, pyramid: 0.1, flat: 0 }, roofPitch: 50, roofCover: 'slate', ridges: 'eaves', timber: 0.08, stone: 0.7, jetty: 0, stoneColour: '#bdb5a5',
        wallColours: ['#d9d2c3', '#cfc6b4', '#e2dccf', '#c4bba9'], roofColours: ['#4c5763', '#5a6470', '#434c57', '#667079'], colourVariation: 0.3,
      },
      trades: { fronts: 'plain' },
      landmarks: { heightScale: 1.25, stoneColour: '#d5cdbc', roofColour: '#3e4a57' },
      walls: { height: 12, towerHeight: 19, stoneColour: '#bdb5a5', roofColour: '#46525f' },
      roads: { street: 'setts', main: 'flags', country: 'gravel', mainColour: '#b5b3ac', streetColour: '#8f9093', squareColour: '#d0cbbf', countryColour: '#b3a78f', width: 1.15, wear: 0.15 },
      environment: { grassColour: '#7f9a5c', roadColour: '#bfb39b' },
    }),
  },
  {
    id: 'desert', title: tr('Desert city'), hint: tr('Clay houses with flat roofs, carved screens, domes and minarets'),
    options: variant({
      buildings: {
        maxFloors: 3, roofs: { gable: 0, hip: 0, pyramid: 0, flat: 1 }, timber: 0, stone: 0.1, base: 0, jetty: 0, chimneys: false, openings: 'pointed', stoneColour: '#d2b07a', lattice: 0.4, domes: 0.12, terraces: 0.35, courts: 0.65, lowWindows: 0.15,
        wallColours: ['#e3c797', '#d9b780', '#ecd6ad', '#cfa870'], roofColours: ['#d8b27c', '#c99c66', '#d2ab77', '#dcbb8a', '#5f9a98'], colourVariation: 0.5,
      },
      trades: { fronts: 'sails' }, fences: { kind: 'stone' },
      bridges: { main: 'stone', foot: 'stone' },
      landmarks: { temple: 'minarets', stoneColour: '#e4cb9d', roofColour: '#3f8f93' },
      walls: { height: 10, towerRoof: 'open', towerPlan: 'tapered', merlons: 'round', stoneColour: '#d2b07a', roofColour: '#3f8f93' },
      roads: { main: 'flags', street: 'earth', mainColour: '#d8bf90', streetColour: '#cdab74', squareColour: '#e2cca0', countryColour: '#d0ae78', kerb: false, wear: 0.5 },
      environment: { trees: 0.3, flora: 'palms', goods: 'desert', grassColour: '#cdb078', fieldColours: ['#a9a158', '#c4ab62', '#8f9a4c'], roadColour: '#d9bc88', waterColour: '#2f8a92' },
    }),
  },
  {
    id: 'islands', title: tr('White islands'), hint: tr('Whitewashed cubes of houses, blue domes, arches and cypresses'),
    options: variant({
      buildings: {
        maxFloors: 2, roofs: { gable: 0, hip: 0.04, pyramid: 0, flat: 0.96 }, roofPitch: 24, timber: 0, stone: 0, base: 0, jetty: 0, chimneys: false, openings: 'round', stoneColour: '#eae4d6', domes: 0.05, terraces: 0.25, vaults: 0.28, stairs: 0.45,
        wallColours: ['#fbfaf6', '#f6f4ee', '#fdfcf9', '#f2ece0'], roofColours: ['#f4f1e9', '#efeadf', '#f7f5ef', '#ece6d8'], colourVariation: 0.15,
      },
      trades: { fronts: 'plain' }, fences: { kind: 'stone' },
      bridges: { main: 'stone', foot: 'stone' },
      landmarks: { temple: 'domed', masonry: 'plaster', stoneColour: '#f7f5ef', roofColour: '#2f6fb0' },
      walls: { towerRoof: 'open', towerPlan: 'square', stoneColour: '#e2d9c6', roofColour: '#2f6fb0' },
      roads: { main: 'flags', street: 'flags', mainColour: '#e4dfd2', streetColour: '#e9e5da', squareColour: '#efeadf', countryColour: '#d6c7a4', kerb: false, wear: 0.1 },
      environment: { trees: 0.35, orchards: 0.5, flora: 'cypress', goods: 'islands', grassColour: '#b3a86c', fieldColours: ['#c7b36a', '#9da05a', '#b7a25e'], roadColour: '#dccfae', waterColour: '#2179a8' },
    }),
  },
  {
    id: 'brick-port', title: tr('Brick port'), hint: tr('Tall narrow brick houses, stepped gables, copper spires'),
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 4, roofs: { gable: 0.97, hip: 0.03, pyramid: 0, flat: 0 }, roofPitch: 57, ridges: 'gables', timber: 0.06, stone: 0, brick: 0.82, base: 0.1, jetty: 0, stoneColour: '#b5a590', openings: 'round', gables: 'stepped', turrets: 0.03,
        wallColours: ['#e8dfca', '#dfd2b4', '#d8c3a5'], brickColours: ['#9a5a47', '#86483a', '#aa6c52', '#8e5f50'], roofColours: ['#9c4c36', '#7f4031', '#5a5450', '#a35a42', '#665c55'], colourVariation: 0.4,
      },
      bridges: { main: 'brick', foot: 'wood' },
      landmarks: { masonry: 'brick', heightScale: 1.15, stoneColour: '#9c5a47', roofColour: '#5e8f80' },
      walls: { material: 'brick', height: 10, stoneColour: '#8f5342', roofColour: '#5e362b' },
      roads: { main: 'cobble', street: 'brick', mainColour: '#9a948b', streetColour: '#99705c', squareColour: '#c2b8a4', wear: 0.3 },
      environment: { goods: 'port', grassColour: '#7f9d5f', waterColour: '#3d6f7d' },
    }),
  },
  {
    id: 'gothic', title: tr('Dark gothic'), hint: tr('Dark stone, sharp roofs, pointed windows, iron finials and bare trees'),
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 5, roofs: { gable: 0.8, hip: 0.08, pyramid: 0.12, flat: 0 }, roofPitch: 64, roofCover: 'slate', timber: 0.45, stone: 0.45, jetty: 0.35, openings: 'pointed', turrets: 0.22, finials: 0.55, roofCurve: 0.25,
        stoneColour: '#7d7a7c', wallColours: ['#a39d94', '#928c85', '#b0a79a', '#857f7b'], roofColours: ['#3b414b', '#474b55', '#343841', '#4a4650'], timberColour: '#221c1a',
      },
      trades: { fronts: 'hoods' },
      bridges: { main: 'stone' },
      landmarks: { heightScale: 1.5, stoneColour: '#77747a', roofColour: '#272b33' },
      walls: { height: 13, towerHeight: 21, towerRoof: 'spire', stoneColour: '#6c6a6e', roofColour: '#2a2d35' },
      roads: { mainColour: '#6f6e70', streetColour: '#666264', squareColour: '#7d7b7c', countryColour: '#7d7464', wear: 0.5 },
      environment: { trees: 0.5, orchards: 0.15, flora: 'bare', goods: 'gothic', grassColour: '#5f6d4c', fieldColours: ['#8a8250', '#6f7446', '#7c6a48'], roadColour: '#8a7f6c', waterColour: '#2f4a55' },
    }),
  },
  {
    id: 'wooden', title: tr('Wooden city'), hint: tr('Log houses with carved window frames, tent-roofed churches, log walls and birches'),
    options: variant({
      buildings: {
        maxFloors: 2, roofs: { gable: 0.8, hip: 0.18, pyramid: 0.02, flat: 0 }, roofPitch: 46, roofCover: 'shingle', undercroft: 0.6, timber: 0, stone: 0.03, logs: 0.86, planks: 0.5, base: 0.12, jetty: 0, carving: 0.75, eaves: 0.6, stoneColour: '#b0a898',
        wallColours: ['#b98d5c', '#a87c50', '#c69c6a', '#94704c', '#b5875a'], roofColours: ['#8a7763', '#7a6a5a', '#988571', '#6f5f50'], timberColour: '#5c4330', colourVariation: 0.5,
      },
      trades: { fronts: 'hoods' },
      bridges: { main: 'wood' },
      landmarks: { temple: 'tented', masonry: 'logs', heightScale: 1.1, stoneColour: '#a5794e', roofColour: '#6f6256' },
      walls: { material: 'logs', towerPlan: 'square', battlements: false, height: 8, towerHeight: 14, stoneColour: '#94704c', roofColour: '#75685b' },
      roads: { main: 'earth', street: 'earth', square: 'cobble', mainColour: '#a98d68', streetColour: '#a08361', squareColour: '#a59a89', countryColour: '#a98c63', kerb: false, wear: 0.4 },
      environment: { trees: 0.8, orchards: 0.2, flora: 'taiga', goods: 'wooden', grassColour: '#7f9a56', fieldColours: ['#c4b063', '#a3a257', '#8a9550', '#b39058'], roadColour: '#b39a74', waterColour: '#45728a' },
    }),
  },
  {
    id: 'fjord', title: tr('Northern fjord'), hint: tr('Plank houses under turf, dragon heads, stave churches, a palisade and pines'),
    options: variant({
      buildings: {
        maxFloors: 2, centreBias: 0.55, roofs: { gable: 0.97, hip: 0.03, pyramid: 0, flat: 0 }, roofPitch: 42, roofCover: 'turf', gables: 'dragon', galleries: 0.7, timber: 0, stone: 0.08, logs: 0.35, planks: 1, base: 0.3, jetty: 0, eaves: 0.55, stoneColour: '#96948d',
        wallColours: ['#8a3f30', '#6b4a36', '#7d5a40', '#54423a', '#a3763f', '#7a3a2e'], roofColours: ['#7c9150', '#6f8448', '#8b9a58', '#66793f'], timberColour: '#3a2b22', colourVariation: 0.4,
      },
      trades: { fronts: 'hoods' }, fences: { kind: 'wattle' },
      bridges: { main: 'wood' },
      landmarks: { temple: 'stave', masonry: 'logs', stoneColour: '#5f4735', roofColour: '#40362f' },
      walls: { material: 'palisade', towerPlan: 'square', battlements: false, height: 5.5, towerHeight: 10, stoneColour: '#77604a', roofColour: '#4a3f36' },
      roads: { main: 'gravel', street: 'earth', square: 'cobble', mainColour: '#9b968c', streetColour: '#8d7d66', squareColour: '#8f9190', countryColour: '#8c7e67', kerb: false, wear: 0.5 },
      environment: { relief: 0.8, trees: 0.85, orchards: 0.12, flora: 'pines', goods: 'fjord', grassColour: '#6d8c58', fieldColours: ['#a49b5c', '#84904f', '#76834b'], roadColour: '#9c8f7a', waterColour: '#2c5a72' },
    }),
  },
  {
    id: 'mountain', title: tr('Mountain city'), hint: tr('Stone below, wood with balconies above, low roofs held down by stones'),
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 4, centreBias: 0.6, roofs: { gable: 0.95, hip: 0.05, pyramid: 0, flat: 0 }, roofPitch: 24, roofCover: 'shingle', timber: 0, stone: 0.12, logs: 0.3, planks: 0.5, base: 0.85, jetty: 0.12, carving: 0.25, balconies: 0.6, eaves: 1.15, roofStones: 0.6, stoneColour: '#a9a59b',
        wallColours: ['#f0e8d8', '#c08e5a', '#e8dcc4', '#a8784c', '#f4efe4'], roofColours: ['#7d7268', '#8c8074', '#6d635a', '#94877a'], timberColour: '#5a3c28', colourVariation: 0.4,
      },
      trades: { fronts: 'hoods' }, fences: { kind: 'rails' },
      bridges: { main: 'covered', foot: 'covered' },
      landmarks: { stoneColour: '#d5cfc2', roofColour: '#5c4a40' },
      walls: { height: 9, towerPlan: 'square', stoneColour: '#a9a59b', roofColour: '#5f4a3d' },
      roads: { main: 'cobble', street: 'cobble', country: 'gravel', mainColour: '#a3a099', streetColour: '#999690', squareColour: '#bdb8ac', countryColour: '#b0a896', wear: 0.3 },
      environment: { relief: 0.8, trees: 0.75, orchards: 0.2, flora: 'pines', goods: 'mountain', grassColour: '#7da257', fieldColours: ['#a9b45c', '#8fa652', '#c1b262'], roadColour: '#b8a98d', waterColour: '#3f86a0' },
    }),
  },
  {
    id: 'east', title: tr('Japanese city'), hint: tr('White walls between dark posts, wide grey roofs, pagodas, cherries and bamboo'),
    options: variant({
      buildings: {
        maxFloors: 2, roofs: { gable: 0.6, hip: 0.37, pyramid: 0.03, flat: 0 }, roofPitch: 34, roofCover: 'tile', ridges: 'eaves', roofCurve: 0.45, corners: 0.35, eaves: 1, timber: 0.72, framing: 'posts', stone: 0.02, planks: 0.7, base: 0, jetty: 0, lattice: 0.25, balconies: 0.15, chimneys: false, stoneColour: '#cfc8b8',
        wallColours: ['#f3ede0', '#ece2cf', '#f6f2ea', '#dcc9a8'], roofColours: ['#4b555c', '#56616a', '#3f484f', '#5d5f5e'], timberColour: '#4a382d', colourVariation: 0.25,
      },
      trades: { fronts: 'curtains' },
      bridges: { main: 'arched', foot: 'arched' },
      landmarks: { temple: 'pagoda', masonry: 'stone', stoneColour: '#e9e0cd', roofColour: '#46545a' },
      walls: { towerRoof: 'pagoda', towerPlan: 'square', stoneColour: '#cfc8b8', roofColour: '#48555c' },
      roads: { main: 'flags', street: 'gravel', square: 'flags', mainColour: '#b9b4a8', streetColour: '#c2b79f', squareColour: '#cdc7b8', countryColour: '#b9a37c', kerb: false, wear: 0.2 },
      environment: { trees: 0.7, orchards: 0.35, flora: 'blossom', goods: 'east', grassColour: '#86a55a', fieldColours: ['#9fb45a', '#86a24c', '#c2b765'], roadColour: '#c4b394', waterColour: '#3d8590' },
    }),
  },
  {
    id: 'china', title: tr('Chinese city'), hint: tr('Grey brick, stepped fire walls under tiles, red posts, tiered gate towers'),
    options: variant({
      buildings: {
        maxFloors: 2, roofs: { gable: 0.9, hip: 0.1, pyramid: 0, flat: 0 }, roofPitch: 30, roofCover: 'tile', ridges: 'eaves', gables: 'horsehead', roofCurve: 0.3, corners: 0.5, eaves: 0.7, timber: 0.3, framing: 'posts', stone: 0, brick: 0.6, planks: 0.1, base: 0, jetty: 0, lattice: 0.35, lowWindows: 0.6, chimneys: false, stoneColour: '#a3a29b',
        wallColours: ['#eeece4', '#e4e1d7', '#f2f0ea', '#d5d1c5'], brickColours: ['#8b8d8a', '#7c7f7e', '#999a94', '#858279'], roofColours: ['#474c50', '#52575a', '#3d4246', '#5a5c5b'], timberColour: '#8c3024', colourVariation: 0.25,
      },
      trades: { fronts: 'curtains' }, fences: { kind: 'stone' },
      bridges: { main: 'stone', foot: 'arched' },
      landmarks: { temple: 'pagoda', masonry: 'stone', stoneColour: '#b26350', roofColour: '#b38a3c' },
      walls: { material: 'brick', height: 12, towerHeight: 17, towerRoof: 'pagoda', towerPlan: 'square', stoneColour: '#8d8d87', roofColour: '#4c5254' },
      roads: { main: 'flags', street: 'flags', square: 'flags', mainColour: '#aeaca4', streetColour: '#a09e96', squareColour: '#b9b6ac', countryColour: '#b5a07a', kerb: false, wear: 0.35 },
      environment: { trees: 0.55, orchards: 0.3, flora: 'blossom', goods: 'china', grassColour: '#8ea35c', fieldColours: ['#a8b65a', '#8fa64e', '#c6b565'], roadColour: '#c2ae88', waterColour: '#4a8580' },
    }),
  },
  {
    id: 'balkan', title: tr('Balkan city'), hint: tr('White upper floors in bays over the street, stone below, wide low roofs, lead domes'),
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 3, roofs: { gable: 0.12, hip: 0.85, pyramid: 0.03, flat: 0 }, roofPitch: 23, ridges: 'eaves', eaves: 0.95, bays: 0.65, timber: 0.28, framing: 'braced', stone: 0.08, base: 0.85, lowWindows: 0.5, jetty: 0, stoneColour: '#b3a890',
        wallColours: ['#f5f0e4', '#efe6d2', '#f8f5ee', '#e6cfa6', '#d9a98a'], roofColours: ['#a8654a', '#9a5a42', '#b57356', '#8f5a46'], timberColour: '#5a3d2b', colourVariation: 0.35,
      },
      trades: { fronts: 'hoods' }, fences: { kind: 'stone' },
      bridges: { main: 'stone' },
      landmarks: { temple: 'ottoman', masonry: 'stone', stoneColour: '#d9cfb9', roofColour: '#76858c' },
      walls: { height: 9, towerRoof: 'open', towerPlan: 'square', merlons: 'pointed', stoneColour: '#b3a890', roofColour: '#9a5a42' },
      roads: { main: 'cobble', street: 'cobble', square: 'flags', mainColour: '#aaa294', streetColour: '#a0988a', squareColour: '#c9c0ab', countryColour: '#b89f77', kerb: false, wear: 0.35 },
      environment: { trees: 0.6, orchards: 0.4, flora: 'cypress', goods: 'balkan', grassColour: '#8ba05a', fieldColours: ['#c4b160', '#a3a554', '#8c9a4c'], roadColour: '#c6b18a', waterColour: '#3b8494' },
    }),
  },
  {
    id: 'tuscan', title: tr('Tuscan hills'), hint: tr('Brick and stone, family towers, striped basilicas and cypresses'),
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 4, centreBias: 0.7, roofs: { gable: 0.55, hip: 0.43, pyramid: 0.02, flat: 0 }, roofPitch: 21, ridges: 'eaves', eaves: 0.55, towers: 0.14, stairs: 0.06, timber: 0, stone: 0.42, brick: 0.5, base: 0, jetty: 0, openings: 'round', stoneColour: '#bfa67c',
        wallColours: ['#dcb98a', '#d3a876', '#e5caa0', '#c99a6c'], brickColours: ['#b06f4e', '#a4634a', '#bd8060', '#9d6a50'], roofColours: ['#b06a4a', '#a56045', '#bb7a58', '#985a44'], colourVariation: 0.4,
      },
      trades: { fronts: 'plain' }, fences: { kind: 'stone' },
      landmarks: { temple: 'basilica', masonry: 'stone', heightScale: 1.1, stoneColour: '#e6dcc8', roofColour: '#a8654a' },
      walls: { material: 'brick', height: 10, towerRoof: 'open', towerPlan: 'square', merlons: 'swallow', stoneColour: '#ab7354', roofColour: '#a8654a' },
      roads: { main: 'flags', street: 'brick', square: 'brick', mainColour: '#c2ae8e', streetColour: '#b88163', squareColour: '#bf8768', countryColour: '#cdb68a', kerb: false, wear: 0.25 },
      environment: { orchards: 0.55, flora: 'cypress', goods: 'islands', grassColour: '#9ba45c', fieldColours: ['#d2bb6a', '#b9a859', '#94a056', '#c99a5a'], roadColour: '#d8c59c', waterColour: '#4a8a92' },
    }),
  },
  {
    id: 'mesoamerican', title: tr('Mesoamerican city'), hint: tr('Stepped pyramids, whitewashed houses around yards with red bands, palm thatch, a ball court and jungle'),
    options: variant({
      buildings: {
        maxFloors: 2, centreBias: 1, roofs: { gable: 0, hip: 0.38, pyramid: 0, flat: 0.62 }, roofPitch: 50, roofCover: 'thatch', ridges: 'eaves', eaves: 0.6, timber: 0, stone: 0.07, base: 0.2, jetty: 0, lowWindows: 0.08, courts: 0.6, terraces: 0.12, bands: 0.75, chimneys: false, rooftops: false, crowns: 0, lattice: 0.1, stoneColour: '#cdc0a4',
        wallColours: ['#f3ecdc', '#efe4cc', '#f6f1e6', '#e6cfa4', '#d9a583'], roofColours: ['#b39a62', '#a38a54', '#c0a871', '#94804f'], timberColour: '#5b412c', colourVariation: 0.35,
      },
      trades: { fronts: 'plain' }, fences: { kind: 'stone' },
      bridges: { main: 'wood', foot: 'rope' },
      landmarks: { temple: 'pyramid', masonry: 'plaster', stoneColour: '#e9dec4', roofColour: '#a63f2e' },
      walls: { height: 6.5, towerHeight: 10, towerRoof: 'open', towerPlan: 'square', merlons: 'pointed', thickness: 1.5, stoneColour: '#cdc0a4', roofColour: '#a63f2e' },
      roads: { main: 'flags', street: 'earth', square: 'flags', country: 'gravel', mainColour: '#e2dac6', streetColour: '#c9b48c', squareColour: '#e9e1cd', countryColour: '#ddd2b8', kerb: false, wear: 0.25 },
      environment: { trees: 0.85, orchards: 0.3, flora: 'jungle', goods: 'maya', grassColour: '#6f9a4c', fieldColours: ['#a5b04e', '#8aa045', '#c4b45c', '#769340'], roadColour: '#c2a878', waterColour: '#2f8f8c' },
    }),
  },
]

export const defaultOptions = (): StyleOptions => structuredClone(PRESETS[0]!.options)
