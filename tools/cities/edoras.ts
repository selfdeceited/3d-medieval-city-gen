import type { Recipe } from '../cities.ts'

const row = (...line: [number, number][]) => ({ kind: 'barrows', line, name: 'Barrowfield' })
/** The town of the horse lords: one round hill with a golden hall on top, a palisade, burial mounds by the road. */
export const edoras: Recipe = {
  file: 'edoras', view: [[150, 300, 95], [-10, 0, 42]], name: 'Edoras', hour: 11,
  brief: {
    site: 'plain', population: 900, seed: 7, epochs: 1, walls: 'full', towers: 'few', churches: false, castle: false, harbour: false, entries: 1, moats: 'walls', outskirts: 'none', works: false, compact: true,
    pins: [{ what: 'market', at: [0, 0], strength: 'must' }, { what: 'entry', side: 'ne', strength: 'must' }],
    hills: [
      { at: [0, 0], radius: 215, height: 48, long: 1.2, turn: 35, steep: 1, rough: 0.25, top: 'round', name: 'Edoras' },
      { at: [-20, -12], radius: 48, height: 9, long: 1.3, turn: 35, steep: 3, rough: 0, top: 'flat' },
    ],
    ridges: [{ line: [[-760, -330], [-420, -500], [0, -600], [420, -520], [760, -400]], width: 560, height: 240, top: 'sharp', steep: 1.3, rough: 0.9, name: 'White Mountains' }],
    rivers: [{ line: [[470, -760], [400, -420], [320, -160], [300, 60], [220, 260], [0, 380], [-300, 430], [-760, 520]], width: 12 }],
    squares: [[[-4, -22], [22, -4], [10, 22], [-18, 2]]],
    halls: [{ at: [-22, -14], size: [46, 20], form: 'great', turn: 35, name: 'Meduseld' }],
    greens: [row([66.6, 179.9], [192.6, 200.9], [189.5, 219.6], [63.5, 198.6]), row([62.5, 143.7], [194.4, 165.7], [191.3, 184.4], [59.4, 162.5])],
    arms: { field: 'green', ink: 'gold', charge: 'sheaf', division: 'plain' },
    roomy: 5,
  },
  look: {
    preset: 'fjord',
    options: {
      'buildings.roofCover': 'thatch', 'buildings.roofPitch': 48, 'buildings.roofColours': ['#b79a55', '#a88c4c', '#c2a763', '#97804a'], 'buildings.wallColours': ['#7d5f43', '#6b513b', '#8d6d4c', '#5d4a3a'], 'buildings.maxFloors': 1, 'buildings.stone': 0, 'buildings.base': 0, 'buildings.undercroft': 0.3, 'buildings.galleries': 0.2, 'buildings.rooftops': false, 'buildings.gables': 'horses', 'buildings.logs': 0.2,
      'landmarks.roofColour': '#d0a84a', 'landmarks.stoneColour': '#7a5a3c', 'environment.relief': 0.6, 'environment.trees': 0.15, 'environment.orchards': 0, 'environment.grassColour': '#a3a064', 'environment.fieldColours': ['#a3a064', '#b0a566', '#98985c'],
      'land.snow': 0.6, 'roads.main': 'flags', 'trades.civic': 0, 'things.kinds.stall': 0, 'walls.towerRoof': 'open', 'walls.towerHeight': 8.5, 'walls.height': 5,
    },
  },
}
