import type { Recipe } from '../cities.ts'

/** The port on the Chionthar: a crescent of houses around the harbour, the old walled town on the height above it, a fortress in the middle of the long bridge. Laid out anew from what the books tell. */
export const baldur: Recipe = {
  file: 'baldurs-gate', view: [[-430, -680, 190], [40, -20, 0]], name: 'Baldur’s Gate', hour: 15, churches: true,
  brief: {
    site: 'plain', facing: 'w', population: 14000, seed: 4, epochs: 1, walls: 'land', castle: true, harbour: true, entries: 2, works: false, moats: 'none', outskirts: 'none', relief: 'flat',
    pins: [{ what: 'market', at: [30, 250] }, { what: 'harbour', at: [60, -90] }],
    nuclei: [{ kind: 'market', name: 'The Wide' }, { kind: 'harbour', at: [100, -40], share: 0.9, name: 'Heapside' }, { kind: 'harbour', at: [-400, -150], share: 0.7, name: 'Bloomridge' }, { kind: 'harbour', at: [480, -180], share: 0.7, name: 'Brampton' }],
    rivers: [{ line: [[4000, -700], [1500, -560], [900, -470], [400, -430], [0, -440], [-500, -480], [-1200, -600], [-4000, -900]], width: 240 }],
    backwaters: [{ at: [0, -270], radius: 190 }],
    hills: [{ at: [0, 310], radius: 320, height: 38, long: 1.5, turn: 0, top: 'flat', steep: 1.4 }, { at: [1000, 110], radius: 200, height: 40, rough: 0.7, steep: 1.3, top: 'flat', name: 'Dusthawk Hill' }],
    isles: [{ at: [-150, -400], radius: 52 }, { at: [860, -470], radius: 62 }],
    castles: [
      { line: [[-370, 270], [-230, 250], [-200, 400], [-320, 430], [-385, 380]], yards: 1, gate: [-215, 320], name: 'High Hall' },
      { line: [[-180, -425], [-125, -430], [-115, -385], [-150, -365], [-185, -385]], yards: 1, name: 'Seatower of Balduran' },
      { line: [[828, -500], [892, -500], [896, -440], [824, -440]], yards: 1, name: 'Wyrm’s Rock' },
    ],
    avenues: [
      { line: [[60, 4000], [50, 900], [30, 540], [30, 300]], width: 11 }, { line: [[20, 210], [10, 60], [30, -60]], width: 11 },
      { line: [[30, -50], [200, -70], [360, -130], [520, -170], [670, -190], [790, -215], [858, -290], [860, -470], [866, -650], [960, -860], [1700, -4000]], width: 13 },
      { line: [[30, -50], [-160, -50], [-300, -120], [-430, -190], [-600, -240], [-900, -200], [-4000, 200]], width: 9 }, { line: [[30, 260], [-200, 320]], width: 9 }, { line: [[60, 260], [240, 280], [380, 300]], width: 8 },
      { line: [[790, -215], [820, 60], [860, 300], [600, 560], [50, 740]], width: 9 },
    ],
    outline: [[[-520, -330], [-610, -180], [-560, 40], [-460, 180], [-430, 400], [-300, 500], [0, 530], [300, 500], [440, 390], [470, 190], [590, 50], [690, -120], [680, -300], [420, -290], [200, -290], [190, -200], [130, -120], [0, -75], [-130, -120], [-195, -230], [-210, -330]]],
    squares: [[[-50, 205], [110, 215], [105, 300], [-45, 292]], [[0, -70], [70, -72], [70, -25], [0, -22]]],
    halls: [
      { at: [200, 400], size: [56, 56], form: 'dome', name: 'High House of Wonders' }, { at: [40, 345], size: [34, 46], form: 'townhall', name: 'Hall of the Wide' }, { at: [290, 230], size: [46, 50], form: 'barracks', name: 'Citadel of the Watch' },
      { at: [-90, 420], size: [46, 52], form: 'court', name: 'Manorborn Palace' }, { at: [110, -40], size: [30, 40], form: 'customs', name: 'Counting House' }, { at: [300, -60], size: [18, 24], form: 'inn', name: 'Elfsong Tavern' },
      { at: [-250, -60], size: [18, 24], form: 'inn', name: 'Blushing Mermaid' }, { at: [380, -240], size: [30, 30], form: 'temple', name: 'Water Queen’s House' }, { at: [-110, 40], size: [30, 30], form: 'round', name: 'Sorcerous Sundries' },
    ],
    greens: [{ kind: 'park', line: [[-190, 430], [-120, 450], [-130, 500], [-200, 490]], name: 'Manorborn Gardens' }, { kind: 'cemetery', line: [[-780, -60], [-690, -70], [-680, 40], [-770, 50]], name: 'Tumbledown Graveyard' }],
    suburbs: [
      { line: [[-60, 540], [170, 540], [170, 700], [-60, 700]], name: 'Blackgate' }, { line: [[520, 420], [700, 360], [760, 520], [600, 640]], name: 'Norchapel' }, { line: [[760, -90], [900, -90], [900, 40], [780, 60]], name: 'Little Calimshan' },
      { line: [[730, -310], [930, -320], [930, -170], [730, -170]], name: 'Twin Songs' }, { line: [[760, -640], [980, -640], [1020, -840], [800, -840]], name: 'Rivington' }, { line: [[-820, -260], [-640, -290], [-640, -170], [-820, -130]], name: 'Tumbledown' },
    ],
    bridges: [{ at: [-215, -345], width: 5 }, { at: [859, -375], width: 13, name: 'Wyrm’s Crossing' }, { at: [862, -570], width: 13, name: 'Wyrm’s Crossing' }],
    docks: [[-330, -320]], wharves: [[[195, -290], [188, -215], [165, -160]], [[-160, -150], [-188, -215], [-195, -270]], [[240, -290], [420, -290], [660, -300]], [[-500, -335], [-380, -325], [-230, -325]]], chains: [],
    labels: [{ at: [0, -230], name: 'Gray Harbor' }, { at: [-700, -520], name: 'Chionthar' }],
    names: [{ of: 'gate', at: [30, 530], name: 'Black Dragon Gate' }, { of: 'gate', at: [690, -190], name: 'Basilisk Gate' }, { of: 'gate', at: [-600, -230], name: 'Cliffgate' }],
  },
  look: {
    options: { 'buildings.roofColours': ['#4d5a6b', '#5b6673', '#8f4b38', '#a05a42', '#54606a'], 'walls.stoneColour': '#b3ab9a', 'walls.roofColour': '#4d5a6b', 'walls.towerHeight': 15, 'landmarks.stoneColour': '#c9c1ae', 'landmarks.roofColour': '#3f6a78' },
  },
  // Ships at anchor; the keel lies along `turn`.
  places: { x0: [
    { kind: 'carrack', at: [60, -215], turn: 0.5 }, { kind: 'carrack', at: [-60, -250], turn: 2.1 }, { kind: 'cog', at: [0, -160], turn: 1.2 }, { kind: 'cog', at: [115, -260], turn: 2.8 }, { kind: 'galley', at: [20, -330], turn: 3.1 },
    { kind: 'cog', at: [300, -400], turn: 3 }, { kind: 'barge', at: [-90, -190], turn: 0.3 }, { kind: 'barge', at: [480, -360], turn: 0.1 }, { kind: 'cog', at: [-420, -440], turn: 0.1 },
  ] },
  cover: 'tile',
  // The oldest wall, between the height and the harbour; the gate in it gave the city its name.
  shops: [[859, -375], [862, -570]],
  walls: [{ line: [[-462, 175], [-340, 95], [-170, 62], [10, 55], [180, 62], [350, 100], [470, 188]] }],
}
