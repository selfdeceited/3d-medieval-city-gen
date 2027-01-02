import type { Recipe } from '../cities.ts'

const rows = [-22, 7, 36, 65, 94, 122].flatMap(x => [[x, -44], [x, 44]] as const), stalls = [20, 29, 38, 62, 71, 80].flatMap(x => [[x, -14], [x, 14]] as const)
const pillar = (radius: number, high: number, at: number) => ({ shape: 'tube', radius, high, at: [0, 0, at], sides: 16, skin: 'plain', colour: '#f2ede2' })
/** The port in the marsh: canals as many as streets, two palaces that face each other over the great square, no walls. Laid out anew from what the books tell. */
export const illian: Recipe = {
  file: 'illian', view: [[-430, -330, 170], [0, -10, 0]], name: 'Illian', hour: 15,
  brief: {
    site: 'bay', facing: 'sw', population: 12000, seed: 12, epochs: 1, walls: 'none', castle: false, harbour: true, entries: 2, relief: 'flat', works: false, density: 1.5, houses: 1.1, courts: 0.45, compact: true, moats: 'none', churches: false, outskirts: 'none',
    pins: [{ what: 'market', at: [50, 0] }, { what: 'harbour', at: [-330, 90] }],
    nuclei: [{ kind: 'market', name: 'Square of Tammaz' }, { kind: 'harbour', at: [-260, 120], share: 0.7, name: 'Great Harbor' }, { kind: 'harbour', at: [-330, -330], share: 0.5, name: 'Perfumed Quarter' }],
    seas: [[[-4000, 1500], [-1300, 1180], [-800, 880], [-600, 640], [-490, 430], [-400, 260], [-345, 110], [-345, -40], [-400, -160], [-480, -260], [-510, -360], [-450, -450], [-330, -510], [-180, -550], [-20, -575], [150, -590], [340, -620], [600, -690], [950, -820], [1400, -1000], [4000, -1400], [4000, -4000], [-4000, -4000]]],
    canals: [
      { line: [[-470, 400], [-330, 430], [-150, 450], [60, 440], [250, 390], [390, 280], [465, 120], [475, -70], [430, -270], [360, -430], [330, -610]], width: 24 },
      { line: [[-390, 235], [-250, 225], [-100, 235], [60, 225], [200, 180], [285, 90], [310, -20], [295, -150], [235, -270], [175, -390], [150, -585]], width: 18 },
      { line: [[-340, 0], [-230, -45], [-120, -110], [-10, -145], [110, -155], [220, -150], [295, -150]], width: 16 },
      { line: [[-10, -145], [-50, -260], [-95, -380], [-130, -560]], width: 12 },
      { line: [[60, 225], [45, 330], [60, 440]], width: 12 }, { line: [[310, -20], [390, 10], [472, 20]], width: 12 }, { line: [[-230, -45], [-300, -160], [-310, -290], [-240, -400], [-95, -380]], width: 12 },
    ],
    avenues: [
      { line: [[260, 4000], [240, 1000], [215, 640], [180, 420], [160, 300], [140, 190], [110, 70]], width: 12 },
      { line: [[4000, 420], [1200, 160], [700, 60], [480, -40], [380, -60], [300, -70], [150, -50]], width: 11 },
      { line: [[-20, 50], [-90, 110], [-200, 120], [-325, 130]], width: 10 }, { line: [[60, -50], [50, -150], [60, -280], [40, -420], [30, -550]], width: 9 }, { line: [[50, -290], [-70, -300], [-190, -300], [-270, -260], [-380, -270], [-440, -310]], width: 8 },
    ],
    outline: [[[-460, 385], [-330, 412], [-150, 432], [60, 422], [240, 374], [372, 268], [446, 116], [456, -70], [412, -266], [342, -424], [312, -600], [150, -575], [-20, -560], [-180, -535], [-330, -495], [-435, -440], [-492, -358], [-465, -265], [-385, -160], [-330, -40], [-330, 110], [-385, 255]]],
    squares: [[[-34, -56], [134, -56], [134, 56], [-34, 56]], [[-320, -300], [-275, -292], [-280, -335], [-322, -340]]],
    halls: [
      { at: [-80, 0], size: [72, 92], turn: 0, form: 'palace', name: 'King’s Palace' }, { at: [176, 0], size: [68, 87], turn: 180, form: 'palace', name: 'Great Hall of the Council' },
      { at: [-400, -350], size: [16, 20], form: 'inn', name: 'Easing the Badger' }, { at: [-200, 175], size: [30, 40], form: 'customs', name: 'Harbor House' }, { at: [390, 120], size: [34, 40], form: 'guild', name: 'Merchants’ Hall' },
    ],
    marshes: [[[-4000, 4000], [4000, 4000], [4000, -4000], [-4000, -4000]]],
    wharves: [[[-470, 395], [-400, 250], [-350, 130]], [[-345, -40], [-400, -160], [-480, -260], [-505, -350]], [[-330, -505], [-180, -545], [-20, -570], [140, -585]]],
    moles: [{ line: [[-505, -400], [-560, -470], [-640, -440], [-700, -360]], width: 10 }],
    greens: [{ kind: 'park', line: [[-150, 290], [-60, 290], [-60, 370], [-150, 370]], name: 'Palace Gardens' }, { kind: 'park', line: [[345, -160], [405, -170], [385, -250], [335, -230]] }],
    labels: [{ at: [700, 560], name: 'The Drowned Lands' }, { at: [-620, 40], name: 'Harbor of Illian' }],
    names: [{ of: 'street', at: [240, 1000], name: 'North Causeway' }, { of: 'street', at: [700, 60], name: 'Maredo Causeway' }],
  },
  look: {
    preset: 'southern',
    options: {
      'buildings.wallColours': ['#efe9dc', '#e6dcc8', '#f3efe6', '#ddd3c4', '#e9dfd2'], 'buildings.roofColours': ['#b0603f', '#a8573c', '#b56a48', '#9c5138', '#6f7f6a', '#6a7586', '#b58a52'], 'buildings.roofCover': 'tile', 'buildings.stone': 0.35, 'buildings.minFloors': 2, 'buildings.towers': 0.03, 'buildings.roofs.gable': 0.42, 'buildings.roofs.hip': 0.46, 'buildings.roofs.pyramid': 0.04, 'buildings.roofs.flat': 0.08,
      'landmarks.stoneColour': '#f1ece0', 'landmarks.roofColour': '#5f7f83',
    },
  },
  models: [{ id: 'tammaz-column', title: 'White column', sort: 'thing', parts: [{ shape: 'box', size: [5, 5, 1], skin: 'plain', colour: '#f2ede2' }, pillar(2, 0.8, 1), { ...pillar(1.6, 17, 1.8), top: 1.35 }, pillar(2, 0.7, 18.8), { shape: 'box', size: [4.4, 4.4, 0.8], at: [0, 0, 19.5], skin: 'plain', colour: '#f2ede2' }] }],
  places: { s0: [...rows.map(at => ({ kind: 'own:tammaz-column', at })), ...stalls.map(at => ({ kind: 'clothstall', at })), { kind: 'statue', at: [50, 0] }], x0: [{ kind: 'carrack', at: [-520, 120], turn: 0.6 }, { kind: 'galley', at: [-560, -40], turn: 1.4 }, { kind: 'cog', at: [-470, -60], turn: 2.4 }, { kind: 'carrack', at: [-620, -260], turn: 2.2 }, { kind: 'cog', at: [-610, 260], turn: 0.9 }, { kind: 'galley', at: [-300, -640], turn: 0.2 }] },
}
