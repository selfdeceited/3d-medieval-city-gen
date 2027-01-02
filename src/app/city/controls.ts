import { tr } from '../../core/lang.ts'
import { TURRET_SIZE } from '../../core/crowns.ts'
import { PITCH, TOWER_HEIGHT, TOWER_SIZE } from '../../core/site.ts'
import { WALL_HEIGHT, WALL_THICK } from '../../core/walling.ts'
import { CHOICES, TEMPLE_STYLES } from '../../core/options.ts'
import { degreeTitle } from '../../core/fantasy.ts'
import { GROUP_TITLES, KINDS, type Kind, type KindGroup } from '../../core/trades.ts'
import { WARDS } from '../../core/wards.ts'
import { GRADES } from '../graphics.ts'
import { factor, metres, percent, share, type Control } from '../ui/rows.tsx'

const degree = (v: number): string => (v > 0 ? `${percent(v)}, ${degreeTitle(v)}` : degreeTitle(v))
/** Settings of the whole city by the name of their tab. */
export const GROUPS: Readonly<Record<string, readonly Control[]>> = {
  Fantasy: [
    { kind: 'few', path: 'fantasy.kind', label: tr('Character'), items: [['elven', tr('Elves'), 'leaf', tr('Elven')], ['dwarven', tr('Dwarves'), 'hammer', tr('Dwarven')], ['arcane', tr('Mages'), 'spark', tr('City of mages')]] },
    { kind: 'slider', path: 'fantasy.degree', label: tr('Strength'), step: 0.05, show: degree },
  ],
  Ruins: [
    share('ruins.houses', tr('Houses in ruins')), { kind: 'few', path: 'ruins.kind', label: tr('What happened'), items: [['old', tr('Abandoned'), 'leaf'], ['burnt', tr('Burnt down'), 'flame']] },
    share('ruins.walls', tr('Fallen city walls')),
  ],
  Walls: [
    share('buildings.wards', tr('Difference between districts')),
    factor('buildings.heightScale', tr('Floor height')),
    { kind: 'slider', path: 'buildings.minFloors', label: tr('Floors at the edge'), step: 1 },
    { kind: 'slider', path: 'buildings.maxFloors', label: tr('Floors by the square'), step: 1 },
    share('buildings.centreBias', tr('Rise towards the centre')),
    share('buildings.stone', tr('Stone houses')), share('buildings.brick', tr('Brick houses')),
    share('buildings.logs', tr('Log houses')), share('buildings.planks', tr('Plank houses')), share('buildings.base', tr('Stone ground floor')),
    { kind: 'colours', path: 'buildings.wallColours', label: tr('Walls') }, { kind: 'colours', path: 'buildings.brickColours', label: tr('Brick') }, { kind: 'colours', path: 'buildings.stoneColour', label: tr('Stone') },
    share('buildings.colourVariation', tr('Colour variation')),
  ],
  Trades: [share('trades.workshops', tr('Workshops')), share('trades.shops', tr('Shops')), factor('trades.civic', tr('Public buildings')), { kind: 'choice', path: 'trades.fronts', label: tr('Shop fronts'), items: CHOICES.fronts }],
  Roofs: [
    { kind: 'choice', path: 'buildings.ridges', label: tr('Roofs and the street'), items: CHOICES.ridges },
    share('buildings.courts', tr('Yards inside (flat roofs)')), share('buildings.vaults', tr('Vaults (flat roofs)')),
    { kind: 'slider', path: 'buildings.roofPitch', label: tr('Pitch'), step: 1, show: v => `${v}°` },
    { kind: 'choice', path: 'buildings.roofCover', label: tr('Covering'), items: CHOICES.cover },
    share('buildings.roofs.gable', tr('Gabled')), share('buildings.roofs.hip', tr('Hipped')),
    share('buildings.roofs.pyramid', tr('Pyramid')), share('buildings.roofs.flat', tr('Flat')),
    { kind: 'choice', path: 'buildings.gables', label: tr('Gables'), items: CHOICES.gables },
    { kind: 'slider', path: 'buildings.eaves', label: tr('Roof overhang'), step: 0.05, show: metres },
    share('buildings.roofCurve', tr('Curve of the slopes')), share('buildings.corners', tr('Upturned corners')), share('buildings.roofStones', tr('Stones on low roofs')), share('buildings.domes', tr('Domes on flat roofs')), share('buildings.terraces', tr('Awnings on flat roofs')),
    { kind: 'colours', path: 'buildings.roofColours', label: tr('Colours') },
  ],
  Facades: [
    { kind: 'few', path: 'buildings.openings', label: tr('Windows and doors'), items: [['square', tr('Straight'), 'square', tr('Rectangular')], ['round', tr('Arched'), 'arch'], ['pointed', tr('Pointed'), 'lancet']] },
    share('buildings.lowWindows', tr('Windows of the ground floor')), share('buildings.stairs', tr('Stairs outside')), share('buildings.undercroft', tr('Living rooms over a cellar')), share('buildings.bays', tr('Bays over the street')), share('buildings.galleries', tr('Galleries along the sides')), share('buildings.towers', tr('Family towers'), [0, 0.3]),
    share('buildings.bands', tr('Painted bands on the walls')), { kind: 'colours', path: 'buildings.bandColours', label: tr('Bands') }, share('buildings.carving', tr('Carved surrounds')), share('buildings.balconies', tr('Balconies')),
    share('buildings.lattice', tr('Carved screens')), share('buildings.turrets', tr('Corner turrets')), share('buildings.crowns', tr('Roof turrets')), factor('buildings.crownPitch', tr('Steepness of turret roofs')), share('buildings.finials', tr('Wrought-iron finials')),
    share('buildings.timber', tr('Timber-framed houses')),
    { kind: 'colours', path: 'buildings.timberColour', label: tr('Beams') }, { kind: 'few', path: 'buildings.framing', label: tr('Beam pattern'), items: [['braced', tr('With braces'), 'braced'], ['posts', tr('Posts only'), 'posts']] },
    { kind: 'slider', path: 'buildings.jetty', label: tr('Jettied floors'), step: 0.02, show: metres },
    { kind: 'check', path: 'buildings.windows', label: tr('Windows') },
    { kind: 'check', path: 'buildings.chimneys', label: tr('Chimneys') }, { kind: 'check', path: 'buildings.rooftops', label: tr('Dormers, turrets and mills on roofs') },
  ],
  'Castle and temples': [
    { kind: 'choice', path: 'landmarks.temple', label: tr('Temples'), items: CHOICES.temple }, { kind: 'choice', path: 'landmarks.masonry', label: tr('Masonry'), items: CHOICES.masonry },
    { kind: 'choice', path: 'landmarks.cathedral', label: tr('Cathedral'), items: CHOICES.cathedral }, { kind: 'choice', path: 'landmarks.castle', label: tr('Castle'), items: CHOICES.castle },
    factor('landmarks.heightScale', tr('Height')),
    { kind: 'colours', path: 'landmarks.stoneColour', label: tr('Stone') }, { kind: 'colours', path: 'landmarks.roofColour', label: tr('Roofs') },
  ],
  'Walls and towers': [
    { kind: 'slider', path: 'walls.height', label: tr('Wall height'), step: 0.5, show: metres }, factor('walls.thickness', tr('Wall thickness')),
    { kind: 'slider', path: 'walls.towerHeight', label: tr('Tower height'), step: 0.5, show: metres },
    { kind: 'choice', path: 'walls.towerRoof', label: tr('Tower tops'), items: CHOICES.towerRoof }, { kind: 'choice', path: 'walls.towerPlan', label: tr('Shape of the towers'), items: CHOICES.towerPlan }, factor('walls.towerPitch', tr('Steepness of tower roofs')),
    { kind: 'check', path: 'walls.battlements', label: tr('Battlements') }, { kind: 'choice', path: 'walls.merlons', label: tr('Shape of the battlements'), items: CHOICES.merlon }, { kind: 'choice', path: 'walls.material', label: tr('Wall material'), items: CHOICES.rampart },
    { kind: 'colours', path: 'walls.stoneColour', label: tr('Stone') }, { kind: 'colours', path: 'walls.roofColour', label: tr('Spires') },
  ],
  Fences: [
    { kind: 'choice', path: 'fences.kind', label: tr('Kind of fence'), items: [['map', tr('As on the map')], ...CHOICES.fence, ['none', tr('No fences')]] },
    factor('fences.height', tr('Fence height')), share('fences.round', tr('Rounded corners')),
  ],
  Roads: [
    { kind: 'choice', path: 'roads.main', label: tr('Main roads'), items: CHOICES.paving }, { kind: 'colours', path: 'roads.mainColour', label: tr('Colour of main roads') },
    { kind: 'slider', path: 'roads.width', label: tr('Width of main roads'), step: 0.05, show: percent },
    { kind: 'choice', path: 'roads.street', label: tr('Streets'), items: CHOICES.paving }, { kind: 'colours', path: 'roads.streetColour', label: tr('Colour of streets') },
    { kind: 'choice', path: 'roads.square', label: tr('Square'), items: CHOICES.paving }, { kind: 'colours', path: 'roads.squareColour', label: tr('Colour of the square') },
    { kind: 'choice', path: 'roads.country', label: tr('Outside the town'), items: CHOICES.paving }, { kind: 'colours', path: 'roads.countryColour', label: tr('Colour outside the town') },
    share('roads.blend', tr('Softness of road edges')), share('roads.squareBlend', tr('Softness of square edges')),
    share('roads.wear', tr('Wear and dirt')), { kind: 'check', path: 'roads.kerb', label: tr('Kerb') },
  ],
  Weather: [
    { kind: 'choice', path: 'weather.kind', label: tr('Weather'), items: CHOICES.weather }, share('weather.power', tr('Strength of weather and clouds')),
    share('weather.wind', tr('Wind')), { kind: 'side', path: 'weather.from', label: tr('Wind from') },
  ],
  Night: [factor('night.lamps', tr('Light of lamps and fires')), share('night.dark', tr('Darkness')), { kind: 'choice', path: 'night.lighthouse', label: tr('Lighthouses'), items: CHOICES.lighthouse }],
  Greenery: [
    share('environment.trees', tr('Trees')), share('environment.orchards', tr('Orchards and vineyards')), { kind: 'choice', path: 'environment.flora', label: tr('Kind of trees'), items: CHOICES.flora },
    { kind: 'colours', path: 'environment.grassColour', label: tr('Grass') }, { kind: 'colours', path: 'environment.fieldColours', label: tr('Fields') },
    { kind: 'colours', path: 'environment.roadColour', label: tr('Bare ground') }, { kind: 'colours', path: 'environment.waterColour', label: tr('Water') },
  ],
}
/** Of the picture; they belong to this computer. */
export const GRAPHICS: readonly Control[] = [
  { kind: 'check', path: 'motion', label: tr('Motion: water, wind, rain') }, { kind: 'check', path: 'clouds', label: tr('Clouds and their shadows') },
  { kind: 'check', path: 'corners', label: tr('Soft shadows in corners') }, { kind: 'check', path: 'glow', label: tr('Glow and sun rays') }, { kind: 'check', path: 'mirror', label: tr('City reflected in the water') }, { kind: 'check', path: 'plants', label: tr('Leafy trees and grass') },
  { kind: 'few', path: 'shadows', label: tr('Shadow sharpness'), items: [['2048', tr('Low'), 'coarse'], ['4096', tr('Medium##shadows'), 'middle'], ['8192', tr('High'), 'fine']] }, { kind: 'check', path: 'sharp', label: tr('Full screen resolution') },
  { kind: 'choice', path: 'grade', label: tr('Picture filter'), items: GRADES },
]
/** Of the filters that draw with a pen. */
export const PEN: readonly Control[] = [{ kind: 'slider', path: 'lines', label: tr('Outline'), step: 0.05, range: [0, 1.5], show: percent }, { kind: 'check', path: 'worn', label: tr('Old sheet edges') }]
const kindsIn = (g: KindGroup) => (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].group === g).map(k => [k, KINDS[k].title] as const)
/** Surface of one square. */
export const SQUARE: Control[] = [
  { kind: 'choice', path: 'paving', label: tr('Paving'), items: CHOICES.paving }, { kind: 'colours', path: 'colour', label: tr('Colour of the paving') },
  share('blend', tr('Softness of the edge'), [0, 1]), { kind: 'check', path: 'roads', label: tr('Roads run over it') },
]
/** Surface of one road or street. */
export const WAY = SQUARE.slice(0, 3)
/** Of one house. */
export const HOUSE: readonly Control[] = [
  { kind: 'choice', path: 'kind', label: tr('Use'), items: kindsIn('home'), groups: (['workshop', 'shop', 'civic', 'landmark'] as const).map(g => ({ title: GROUP_TITLES[g], items: kindsIn(g) })) },
  { kind: 'choice', path: 'ruin', label: tr('State of the building'), items: [['none', tr('Whole')], ...CHOICES.ruin] },
  { kind: 'slider', path: 'floors', label: tr('Floors'), range: [1, 8], step: 1 },
  { kind: 'choice', path: 'walls', label: tr('Wall material'), items: CHOICES.walls },
  { kind: 'choice', path: 'roof', label: tr('Roof shape'), items: CHOICES.roof },
  { kind: 'choice', path: 'cover', label: tr('Roof covering'), items: CHOICES.cover },
  { kind: 'choice', path: 'openings', label: tr('Windows and doors'), items: CHOICES.openings }, { kind: 'choice', path: 'gables', label: tr('Gables'), items: CHOICES.gables },
  { kind: 'choice', path: 'turret', label: tr('Turret on the roof'), items: CHOICES.turret }, { kind: 'slider', path: 'turretSize', label: tr('Turret size'), range: TURRET_SIZE, step: 0.05, show: percent },
  { kind: 'slider', path: 'turretPitch', label: tr('Steepness of its roof'), range: PITCH, step: 0.05, show: percent },
  { kind: 'choice', path: 'style', label: tr('Temple style'), items: TEMPLE_STYLES },
  { kind: 'choice', path: 'temple', label: tr('Temple shape'), items: CHOICES.cathedral.slice(1) }, { kind: 'choice', path: 'castle', label: tr('Castle shape'), items: CHOICES.castle.slice(1) },
  { kind: 'slider', path: 'fantasy', label: tr('Fantasy strength'), range: [0, 1], step: 0.05, show: degree },
  { kind: 'colours', path: 'wallColour', label: tr('Wall colour') }, { kind: 'colours', path: 'roofColour', label: tr('Roof colour') },
]
/** Of a house that is a tower: the same fields by other names. */
export const LONE: Readonly<Record<string, string>> = { floors: tr('Height, floors'), turret: tr('Tower top'), turretSize: tr('Tower size') }
/** Of one tower of a wall. */
export const TOWER: readonly Control[] = [
  factor('height', tr('Height'), TOWER_HEIGHT), factor('size', tr('Width'), TOWER_SIZE),
  { kind: 'choice', path: 'roof', label: tr('Tower top'), items: CHOICES.towerRoof }, factor('pitch', tr('Steepness of its roof'), PITCH),
]
/** Of one wall, and of one fence. */
export const WALL: readonly Control[] = [
  factor('height', tr('Height'), WALL_HEIGHT), factor('thick', tr('Thickness'), WALL_THICK),
  { kind: 'choice', path: 'material', label: tr('Material'), items: CHOICES.rampart }, { kind: 'choice', path: 'top', label: tr('Battlements'), items: [...CHOICES.merlon, ['none', tr('None##battlements')]] },
  share('round', tr('Roundness'), [0, 1]),
]
export const FENCE: readonly Control[] = [{ kind: 'choice', path: 'kind', label: tr('Kind of fence'), items: CHOICES.fence }, factor('height', tr('Height'), WALL_HEIGHT), share('round', tr('Rounded corners'), [0, 1])]
/** The only fields that a church, a cathedral or a castle obeys. */
export const GRAND = new Set(['kind', 'ruin', 'fantasy', 'wallColour', 'roofColour'])
/** Of a district. */
export const DISTRICT: readonly Control[] = [
  { kind: 'choice', path: 'ward', label: tr('Character'), items: WARDS },
  { kind: 'slider', path: 'minFloors', label: tr('Floors at the edge'), range: [1, 6], step: 1 }, { kind: 'slider', path: 'maxFloors', label: tr('Floors by the square'), range: [1, 8], step: 1 },
  share('stone', tr('Stone houses'), [0, 1]), share('timber', tr('Timber-framed houses'), [0, 1]),
  share('brick', tr('Brick houses'), [0, 1]), share('logs', tr('Log houses'), [0, 1]), share('planks', tr('Plank houses'), [0, 1]), { kind: 'choice', path: 'openings', label: tr('Windows and doors'), items: CHOICES.openings },
  { kind: 'slider', path: 'fantasy', label: tr('Fantasy strength'), range: [0, 1], step: 0.05, show: degree },
  share('workshops', tr('Workshops'), [0, 0.6]), share('shops', tr('Shops'), [0, 0.6]),
  factor('things', tr('Objects by the buildings'), [0, 2]),
  share('ruins', tr('Houses in ruins'), [0, 1]), { kind: 'choice', path: 'ruin', label: tr('What happened'), items: CHOICES.ruin },
  { kind: 'choice', path: 'roof', label: tr('Roof shape##district'), items: [['', tr('Same as the city')], ...CHOICES.roof] },
  { kind: 'choice', path: 'roofCover', label: tr('Roof covering##district'), items: CHOICES.cover },
  { kind: 'colours', path: 'wallColours', label: tr('Walls') }, { kind: 'colours', path: 'roofColours', label: tr('Roofs') },
]
