import type { Flavour } from './fantasy.ts'
import { THING_KINDS, type ThingKind } from './things.ts'

export type RoofType = 'gable' | 'hip' | 'pyramid' | 'flat'
/** In texture order; see build/environment/pavement.ts. */
export const PAVINGS = ['cobble', 'setts', 'flags', 'brick', 'gravel', 'earth'] as const
export type Paving = (typeof PAVINGS)[number]
/** Heads of windows and doors. */
export type Openings = 'square' | 'round' | 'pointed'
export type Gables = 'plain' | 'stepped' | 'bell'
export type Masonry = 'stone' | 'brick' | 'plaster'
export type Temple = 'gothic' | 'domed' | 'minarets'
export type TowerRoof = 'cone' | 'spire' | 'dome' | 'open'
export type Flora = 'mixed' | 'palms' | 'cypress' | 'bare'
/** Which things stand in the streets besides the usual ones. */
export type Goods = 'common' | 'desert' | 'islands' | 'port' | 'gothic' | 'wooden' | 'fjord' | 'mountain' | 'east'
export type RoofCover = 'tile' | 'slate' | 'thatch' | 'shingle'

/** Everything the user can change about the models. Plain JSON, so it can be sent to the worker and saved. */
export type LandShape = 'plain' | 'hill' | 'mesa' | 'slope' | 'foothill' | 'valley'
export type LandSide = 'auto' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow'

export interface StyleOptions {
  /** Changes the variety without changing the map. */
  seed: number
  buildings: {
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
    /** Share of plastered houses that show a timber frame, 0..1. */
    timber: number
    /** Share of houses built of bare stone, 0..1. */
    stone: number
    /** Share of the remaining houses built of brick, 0..1. */
    brick: number
    openings: Openings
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
    finials: number
    /** How far each upper storey hangs over the one below, metres 0..0.6. Free edges only. */
    jetty: number
    windows: boolean
    chimneys: boolean
    wallColours: string[]
    brickColours: string[]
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
  }
  landmarks: {
    temple: Temple
    masonry: Masonry
    /** Multiplies the height of the castle, cathedral and churches. */
    heightScale: number
    stoneColour: string
    roofColour: string
  }
  walls: {
    height: number
    towerHeight: number
    towerRoof: TowerRoof
    brick: boolean
    battlements: boolean
    stoneColour: string
    roofColour: string
  }
  things: {
    /** Multiplies the number of all things, 0..2. */
    amount: number
    /** The same for every kind; 0 removes it. */
    kinds: Record<ThingKind, number>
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
    /** 0 = swept, 1 = half buried in dirt. */
    wear: number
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
}

/** Allowed range of every number, for sliders and for files from outside. */
export const LIMITS: Record<string, readonly [number, number]> = {
  seed: [0, 2 ** 31 - 1],
  'buildings.heightScale': [0.6, 1.8], 'buildings.minFloors': [1, 6], 'buildings.maxFloors': [1, 8], 'buildings.centreBias': [0, 1],
  'buildings.roofs.gable': [0, 1], 'buildings.roofs.hip': [0, 1], 'buildings.roofs.pyramid': [0, 1], 'buildings.roofs.flat': [0, 1], 'buildings.roofPitch': [15, 65],
  'buildings.timber': [0, 1], 'buildings.stone': [0, 1], 'buildings.jetty': [0, 0.6], 'buildings.brick': [0, 1], 'buildings.lattice': [0, 1], 'buildings.roofCurve': [0, 1], 'buildings.domes': [0, 1], 'buildings.terraces': [0, 1], 'buildings.turrets': [0, 1], 'buildings.finials': [0, 1], 'fantasy.degree': [0, 1], 'buildings.colourVariation': [0, 1],
  'trades.workshops': [0, 0.6], 'trades.shops': [0, 0.6], 'trades.civic': [0, 2],
  'landmarks.heightScale': [0.6, 1.8], 'walls.height': [4, 20], 'walls.towerHeight': [6, 32], 'roads.width': [0.6, 1.6], 'roads.wear': [0, 1], 'environment.relief': [0, 1], 'land.height': [10, 500], 'land.castle': [0, 80], 'land.steep': [0, 1], 'land.snow': [0, 1], 'weather.power': [0, 1], 'weather.wind': [0, 1], 'water.flow': [0, 2], 'water.waves': [0, 2], 'water.level': [-0.9, 0.9], 'water.tide': [0, 1], 'night.lamps': [0, 2], 'night.dark': [0, 1], 'things.amount': [0, 2], ...Object.fromEntries(THING_KINDS.map(k => [`things.kinds.${k}`, [0, 2] as const])), 'environment.trees': [0, 1],
}
export const CHOICES = {
  roof: [['gable', 'Двускатная'], ['hip', 'Вальмовая'], ['pyramid', 'Шатровая'], ['flat', 'Плоская']],
  cover: [['tile', 'Черепица'], ['slate', 'Сланец'], ['thatch', 'Солома'], ['shingle', 'Дранка']],
  walls: [['plaster', 'Штукатурка'], ['timber', 'Фахверк'], ['stone', 'Камень'], ['brick', 'Кирпич'], ['planks', 'Доски']],
  paving: [['cobble', 'Булыжник'], ['setts', 'Брусчатка'], ['flags', 'Каменные плиты'], ['brick', 'Кирпич ёлочкой'], ['gravel', 'Гравий'], ['earth', 'Утоптанная земля']],
  land: [['plain', 'Равнина'], ['hill', 'Город на холме'], ['mesa', 'Город на плато'], ['slope', 'Город на склоне'], ['foothill', 'У подножия горы'], ['valley', 'В горной долине']],
  side: [['auto', 'Выбрать самому'], ['n', 'Север'], ['ne', 'Северо-восток'], ['e', 'Восток'], ['se', 'Юго-восток'], ['s', 'Юг'], ['sw', 'Юго-запад'], ['w', 'Запад'], ['nw', 'Северо-запад']],
  weather: [['clear', 'Ясно'], ['cloudy', 'Облачно'], ['rain', 'Дождь'], ['storm', 'Гроза'], ['fog', 'Туман'], ['snow', 'Снег']],
  wind: [['n', 'Север'], ['ne', 'Северо-восток'], ['e', 'Восток'], ['se', 'Юго-восток'], ['s', 'Юг'], ['sw', 'Юго-запад'], ['w', 'Запад'], ['nw', 'Северо-запад']],
  towerRoof: [['cone', 'Шатёр'], ['spire', 'Острый шпиль'], ['dome', 'Купол'], ['open', 'Открытая площадка']],
  openings: [['square', 'Прямоугольные'], ['round', 'Арочные'], ['pointed', 'Стрельчатые']],
  gables: [['plain', 'Простые'], ['stepped', 'Ступенчатые'], ['bell', 'Фигурные']],
  masonry: [['stone', 'Камень'], ['brick', 'Кирпич'], ['plaster', 'Белёная штукатурка']],
  temple: [['gothic', 'Готические'], ['domed', 'Купольные с колокольней'], ['minarets', 'Купольные с минаретами']],
  flora: [['mixed', 'Обычные'], ['palms', 'Пальмы'], ['cypress', 'Кипарисы'], ['bare', 'Голые']],
  goods: [['common', 'Обычные'], ['desert', 'Пустыня'], ['islands', 'Острова'], ['port', 'Порт'], ['gothic', 'Готика'], ['wooden', 'Деревянный город'], ['fjord', 'Фьорд'], ['mountain', 'Горы'], ['east', 'Дальний Восток']],
  flavour: [['elven', 'Эльфийский'], ['dwarven', 'Дварфийский'], ['arcane', 'Город магов']],
} as const

/** What each paving looks like when nobody chose a colour. */
export const NATURAL: Record<Paving, string> = { cobble: '#a0958a', setts: '#a8a196', flags: '#c9bfa9', brick: '#b4694b', gravel: '#b3a78f', earth: '#a5835a' }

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
    heightScale: 1, minFloors: 1, maxFloors: 4, centreBias: 0.7,
    roofs: { gable: 0.78, hip: 0.2, pyramid: 0.02, flat: 0 }, roofPitch: 48, roofCover: 'tile',
    timber: 0.65, stone: 0.12, jetty: 0.28, windows: true, chimneys: true,
    brick: 0, openings: 'square', lattice: 0, gables: 'plain', roofCurve: 0, domes: 0, terraces: 0, turrets: 0, finials: 0,
    brickColours: ['#a4553f', '#8f4634', '#b56a4c'],
    wallColours: ['#efe3c8', '#e9d6b0', '#f3ece0', '#dcc7a0', '#e6cdb0'],
    roofColours: ['#a5492f', '#b4573a', '#8f3f2c', '#9c5a3c', '#7d4a3a'],
    timberColour: '#4a3426', colourVariation: 0.45,
  },
  trades: { workshops: 0.11, shops: 0.14, civic: 1 },
  landmarks: { temple: 'gothic', masonry: 'stone', heightScale: 1, stoneColour: '#cbbfa8', roofColour: '#4d5a66' },
  walls: { height: 9, towerHeight: 14, towerRoof: 'cone', brick: false, battlements: true, stoneColour: '#b3a892', roofColour: '#8f4632' },
  things: { amount: 1, kinds: Object.fromEntries(THING_KINDS.map(k => [k, 1])) as Record<ThingKind, number> },
  roads: {
    main: 'setts', street: 'cobble', square: 'flags', country: 'earth',
    mainColour: '#a8a196', streetColour: '#a0958a', squareColour: '#c9bfa9', countryColour: '#b89c70', width: 1, kerb: true, wear: 0.35,
  },
  weather: { kind: 'clear', power: 0.5, wind: 0.3, from: 'w' },
  water: { flow: 1, waves: 1, level: 0, tide: 0.5 },
  night: { lamps: 1, dark: 0.5 },
  land: { shape: 'plain', height: 60, side: 'auto', castle: 8, steep: 0.45, snow: 0.35 },
  environment: {
    relief: 0.45, trees: 0.6, flora: 'mixed', goods: 'common', grassColour: '#86a05a', fieldColours: ['#c9b465', '#a9ad58', '#8f9a4c', '#b98f57', '#d2c078'],
    roadColour: '#c9b48f', waterColour: '#3f7f92',
  },
  fantasy: { kind: 'elven', degree: 0 },
}

const variant = (over: {
  buildings?: Partial<StyleOptions['buildings']>; landmarks?: Partial<StyleOptions['landmarks']>
  walls?: Partial<StyleOptions['walls']>; roads?: Partial<StyleOptions['roads']>; environment?: Partial<StyleOptions['environment']>
}): StyleOptions => ({
  seed: 1,
  buildings: { ...halfTimbered.buildings, ...over.buildings },
  trades: { ...halfTimbered.trades },
  landmarks: { ...halfTimbered.landmarks, ...over.landmarks },
  walls: { ...halfTimbered.walls, ...over.walls },
  things: structuredClone(halfTimbered.things),
  roads: { ...halfTimbered.roads, ...over.roads },
  weather: { ...halfTimbered.weather },
  water: { ...halfTimbered.water },
  night: { ...halfTimbered.night },
  land: { ...halfTimbered.land },
  environment: { ...halfTimbered.environment, ...over.environment },
  fantasy: { ...halfTimbered.fantasy },
})

export const PRESETS: readonly Preset[] = [
  { id: 'half-timbered', title: 'Фахверк', hint: 'Острые черепичные крыши, балки, нависающие этажи', options: halfTimbered },
  {
    id: 'southern', title: 'Южный берег', hint: 'Светлая штукатурка, пологие и плоские крыши',
    options: variant({
      buildings: {
        maxFloors: 3, centreBias: 0.5, roofs: { gable: 0.35, hip: 0.35, pyramid: 0.02, flat: 0.28 }, roofPitch: 22, timber: 0, stone: 0.3, jetty: 0,
        wallColours: ['#f4eee2', '#f0dfc4', '#ecd2ae', '#f6f1ea', '#e8c9a6'], roofColours: ['#c8704a', '#bf6540', '#d08558', '#b65c3c'], colourVariation: 0.35,
      },
      landmarks: { stoneColour: '#e2d3b4', roofColour: '#bb6a45' },
      walls: { towerRoof: 'open', stoneColour: '#d8c6a2', roofColour: '#bb6a45' },
      roads: { main: 'flags', street: 'brick', mainColour: '#d6c6a6', streetColour: '#c4926f', squareColour: '#e4d7bc', countryColour: '#d2b98c', wear: 0.25 },
      environment: { grassColour: '#a3a861', fieldColours: ['#d6bf73', '#c7b061', '#9da65a', '#c79d63', '#b6b36a'], roadColour: '#d9c6a0', waterColour: '#2f8f9f' },
    }),
  },
  {
    id: 'northern', title: 'Северная земля', hint: 'Низкие дома из дерева и камня под соломой',
    options: variant({
      buildings: {
        maxFloors: 2, centreBias: 0.55, roofs: { gable: 0.6, hip: 0.4, pyramid: 0, flat: 0 }, roofPitch: 52, roofCover: 'thatch', timber: 0.35, stone: 0.45, jetty: 0,
        wallColours: ['#c8b595', '#b8a583', '#d3c5a8', '#a89676'], roofColours: ['#a08a56', '#8d7a4c', '#b09a63', '#7c6d49'], timberColour: '#3b2c22',
      },
      landmarks: { stoneColour: '#9d9a90', roofColour: '#3f474c' },
      walls: { height: 8, towerHeight: 12, stoneColour: '#8f8d84', roofColour: '#4f4438' },
      roads: { main: 'gravel', street: 'earth', square: 'cobble', mainColour: '#a39b8d', streetColour: '#97805f', squareColour: '#96958f', countryColour: '#94805f', kerb: false, wear: 0.6 },
      environment: { relief: 0.7, trees: 0.85, grassColour: '#6f8a55', fieldColours: ['#a99c5a', '#8b9150', '#7a8248', '#97794e'], roadColour: '#a8967a', waterColour: '#3a6675' },
    }),
  },
  {
    id: 'stone-capital', title: 'Каменная столица', hint: 'Высокие каменные дома под сланцем, мощные стены',
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 6, centreBias: 0.8, roofs: { gable: 0.4, hip: 0.5, pyramid: 0.1, flat: 0 }, roofPitch: 50, roofCover: 'slate', timber: 0.08, stone: 0.7, jetty: 0,
        wallColours: ['#d9d2c3', '#cfc6b4', '#e2dccf', '#c4bba9'], roofColours: ['#4c5763', '#5a6470', '#434c57', '#667079'], colourVariation: 0.3,
      },
      landmarks: { heightScale: 1.25, stoneColour: '#d5cdbc', roofColour: '#3e4a57' },
      walls: { height: 12, towerHeight: 19, stoneColour: '#bdb5a5', roofColour: '#46525f' },
      roads: { street: 'setts', main: 'flags', country: 'gravel', mainColour: '#b5b3ac', streetColour: '#8f9093', squareColour: '#d0cbbf', countryColour: '#b3a78f', width: 1.15, wear: 0.15 },
      environment: { grassColour: '#7f9a5c', roadColour: '#bfb39b' },
    }),
  },
  {
    id: 'desert', title: 'Пустынный город', hint: 'Глиняные дома с плоскими крышами, резные решётки, купола и минареты',
    options: variant({
      buildings: {
        maxFloors: 3, roofs: { gable: 0, hip: 0, pyramid: 0, flat: 1 }, timber: 0, stone: 0.1, jetty: 0, chimneys: false, openings: 'pointed', lattice: 0.4, domes: 0.16, terraces: 0.35,
        wallColours: ['#e3c797', '#d9b780', '#ecd6ad', '#cfa870'], roofColours: ['#d8b27c', '#c99c66', '#5f9a98'], colourVariation: 0.5,
      },
      landmarks: { temple: 'minarets', stoneColour: '#e4cb9d', roofColour: '#3f8f93' },
      walls: { height: 10, towerRoof: 'open', stoneColour: '#d2b07a', roofColour: '#3f8f93' },
      roads: { main: 'flags', street: 'earth', mainColour: '#d8bf90', streetColour: '#cdab74', squareColour: '#e2cca0', countryColour: '#d0ae78', kerb: false, wear: 0.5 },
      environment: { trees: 0.3, flora: 'palms', goods: 'desert', grassColour: '#cdb078', fieldColours: ['#a9a158', '#c4ab62', '#8f9a4c'], roadColour: '#d9bc88', waterColour: '#2f8a92' },
    }),
  },
  {
    id: 'islands', title: 'Белые острова', hint: 'Белёные кубики домов, синие купола, арки и кипарисы',
    options: variant({
      buildings: {
        maxFloors: 2, roofs: { gable: 0, hip: 0.04, pyramid: 0, flat: 0.96 }, roofPitch: 24, timber: 0, stone: 0, jetty: 0, chimneys: false, openings: 'round', domes: 0.14, terraces: 0.3,
        wallColours: ['#fbfaf6', '#f6f4ee', '#fdfcf9', '#f2ece0'], roofColours: ['#3f78b5', '#3a6da8', '#4a86c0'], colourVariation: 0.15,
      },
      landmarks: { temple: 'domed', masonry: 'plaster', stoneColour: '#f7f5ef', roofColour: '#2f6fb0' },
      walls: { towerRoof: 'open', stoneColour: '#e2d9c6', roofColour: '#2f6fb0' },
      roads: { main: 'flags', street: 'flags', mainColour: '#e4dfd2', streetColour: '#e9e5da', squareColour: '#efeadf', countryColour: '#d6c7a4', kerb: false, wear: 0.1 },
      environment: { trees: 0.35, flora: 'cypress', goods: 'islands', grassColour: '#b3a86c', fieldColours: ['#c7b36a', '#9da05a', '#b7a25e'], roadColour: '#dccfae', waterColour: '#2179a8' },
    }),
  },
  {
    id: 'brick-port', title: 'Кирпичный порт', hint: 'Высокие узкие дома из кирпича, ступенчатые фронтоны, медные шпили',
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 4, roofs: { gable: 0.97, hip: 0.03, pyramid: 0, flat: 0 }, roofPitch: 57, timber: 0.06, stone: 0, brick: 0.82, jetty: 0, openings: 'round', gables: 'stepped', turrets: 0.03,
        wallColours: ['#e8dfca', '#dfd2b4', '#d8c3a5'], brickColours: ['#9a5a47', '#86483a', '#aa6c52', '#8e5f50'], roofColours: ['#9c4c36', '#7f4031', '#5a5450', '#a35a42', '#665c55'], colourVariation: 0.4,
      },
      landmarks: { masonry: 'brick', heightScale: 1.15, stoneColour: '#9c5a47', roofColour: '#5e8f80' },
      walls: { brick: true, height: 10, stoneColour: '#8f5342', roofColour: '#5e362b' },
      roads: { main: 'cobble', street: 'brick', mainColour: '#9a948b', streetColour: '#99705c', squareColour: '#c2b8a4', wear: 0.3 },
      environment: { goods: 'port', grassColour: '#7f9d5f', waterColour: '#3d6f7d' },
    }),
  },
  {
    id: 'gothic', title: 'Мрачная готика', hint: 'Тёмный камень, острые крыши, стрельчатые окна, кованые шпили и голые деревья',
    options: variant({
      buildings: {
        minFloors: 2, maxFloors: 5, roofs: { gable: 0.8, hip: 0.08, pyramid: 0.12, flat: 0 }, roofPitch: 64, roofCover: 'slate', timber: 0.45, stone: 0.45, jetty: 0.35, openings: 'pointed', turrets: 0.22, finials: 0.55, roofCurve: 0.25,
        wallColours: ['#8f8a84', '#7d7873', '#9c948a', '#6e6a68'], roofColours: ['#2f343c', '#3a3d46', '#282b32'], timberColour: '#221c1a',
      },
      landmarks: { heightScale: 1.5, stoneColour: '#77747a', roofColour: '#272b33' },
      walls: { height: 13, towerHeight: 21, towerRoof: 'spire', stoneColour: '#6c6a6e', roofColour: '#2a2d35' },
      roads: { mainColour: '#6f6e70', streetColour: '#666264', squareColour: '#7d7b7c', countryColour: '#7d7464', wear: 0.5 },
      environment: { trees: 0.5, flora: 'bare', goods: 'gothic', grassColour: '#5f6d4c', fieldColours: ['#8a8250', '#6f7446', '#7c6a48'], roadColour: '#8a7f6c', waterColour: '#2f4a55' },
    }),
  },
]

export const defaultOptions = (): StyleOptions => structuredClone(PRESETS[0]!.options)
