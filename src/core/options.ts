export type RoofType = 'gable' | 'hip' | 'pyramid' | 'flat'
export type RoofCover = 'tile' | 'slate' | 'thatch' | 'shingle'

/** Everything the user can change about the models. Plain JSON, so it can be sent to the worker and saved. */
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
    /** How far each upper storey hangs over the one below, metres 0..0.6. Free edges only. */
    jetty: number
    windows: boolean
    chimneys: boolean
    wallColours: string[]
    roofColours: string[]
    timberColour: string
    /** Random lightness and hue shift per house, 0..1. */
    colourVariation: number
  }
  landmarks: {
    /** Multiplies the height of the castle, cathedral and churches. */
    heightScale: number
    stoneColour: string
    roofColour: string
  }
  walls: {
    height: number
    towerHeight: number
    towerRoof: 'cone' | 'open'
    battlements: boolean
    stoneColour: string
    roofColour: string
  }
  environment: {
    /** 0 = flat map, 1 = strongest hills. */
    relief: number
    /** 0..1 */
    trees: number
    grassColour: string
    fieldColours: string[]
    roadColour: string
    waterColour: string
  }
}

export interface Preset { id: string; title: string; hint: string; options: StyleOptions }

const halfTimbered: StyleOptions = {
  seed: 1,
  buildings: {
    heightScale: 1, minFloors: 1, maxFloors: 4, centreBias: 0.7,
    roofs: { gable: 0.78, hip: 0.2, pyramid: 0.02, flat: 0 }, roofPitch: 48, roofCover: 'tile',
    timber: 0.65, stone: 0.12, jetty: 0.28, windows: true, chimneys: true,
    wallColours: ['#efe3c8', '#e9d6b0', '#f3ece0', '#dcc7a0', '#e6cdb0'],
    roofColours: ['#a5492f', '#b4573a', '#8f3f2c', '#9c5a3c', '#7d4a3a'],
    timberColour: '#4a3426', colourVariation: 0.45,
  },
  landmarks: { heightScale: 1, stoneColour: '#cbbfa8', roofColour: '#4d5a66' },
  walls: { height: 9, towerHeight: 14, towerRoof: 'cone', battlements: true, stoneColour: '#b3a892', roofColour: '#8f4632' },
  environment: {
    relief: 0.45, trees: 0.6, grassColour: '#86a05a', fieldColours: ['#c9b465', '#a9ad58', '#8f9a4c', '#b98f57', '#d2c078'],
    roadColour: '#c9b48f', waterColour: '#3f7f92',
  },
}

const variant = (over: {
  buildings?: Partial<StyleOptions['buildings']>; landmarks?: Partial<StyleOptions['landmarks']>
  walls?: Partial<StyleOptions['walls']>; environment?: Partial<StyleOptions['environment']>
}): StyleOptions => ({
  seed: 1,
  buildings: { ...halfTimbered.buildings, ...over.buildings },
  landmarks: { ...halfTimbered.landmarks, ...over.landmarks },
  walls: { ...halfTimbered.walls, ...over.walls },
  environment: { ...halfTimbered.environment, ...over.environment },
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
      environment: { grassColour: '#7f9a5c', roadColour: '#bfb39b' },
    }),
  },
]

export const defaultOptions = (): StyleOptions => structuredClone(PRESETS[0]!.options)
