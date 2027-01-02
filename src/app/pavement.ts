import * as THREE from 'three'
import { layerMetres, LAYERS, LAYER_SIZE, SLOPE } from '../build/environment/pavement.ts'
import { WATER_LEVEL } from '../core/ground.ts'
import { planHills } from '../core/land.ts'
import type { Flora, StyleOptions } from '../core/options.ts'
import { squareLooks, USUAL_BLEND, wayKey, wayOwn, type Ground } from '../core/paving.ts'
import type { Edits } from '../core/edits.ts'
import type { RoadData } from './protocol.ts'
import { MOST_SQUARES, type StreetMask } from '../core/streets.ts'

/** Mountains of the plan have no snow in these lands. */
const HOT: ReadonlySet<Flora> = new Set(['palms', 'cypress', 'jungle', 'bare'])

const EARTH = LAYERS.indexOf('earth'), TURF = LAYERS.indexOf('turf'), GRAVEL = LAYERS.indexOf('gravel'), FLAGS = LAYERS.indexOf('flags'), RUBBLE = LAYERS.indexOf('cobble'), PLANKS = LAYERS.indexOf('planks')
/** Looks of ways lie in rows of so many: below one with colour and paving is one with the rest. */
const ROW = 256
/** How far the softest edge spreads to each side, metres. */
const SPREAD = 4

const HEAD = /* glsl */ `
uniform sampler2D zones, around;
// Which squares lie where, and what every one looks like: colour with paving, then softness and whether roads run over it.
uniform sampler2D plots;
uniform highp sampler2D looks;
// The same for main roads and streets, of those that have something of their own.
uniform sampler2D owners;
uniform highp sampler2D trails;
uniform bool varied;
uniform highp sampler2DArray tiles;
uniform float metres[${LAYERS.length}];
uniform int kinds[4];
uniform vec3 tints[4];
uniform vec3 soil;
uniform float halfWidth, blend, kerb, wear, snowFrom, waterAt, banks;
varying vec3 vPlace;
varying vec3 vFacing;
varying vec3 vEast, vNorth;
vec2 slopeHere;
float roughHere;

vec4 tile(int kind, vec2 dx, vec2 dy) { float m = metres[kind]; return textureGrad(tiles, vec3(vPlace.xy / m, float(kind)), dx / m, dy / m); }
bool loose(int kind) { return kind == ${EARTH} || kind == ${GRAVEL}; }
// How far an edge of this softness spreads to each side, metres; up to the usual one it does not.
float spread(float softness) { return max(0.0, softness - ${USUAL_BLEND}) * ${(SPREAD / (1 - USUAL_BLEND)).toFixed(4)}; }
// How much of a surface lies at a distance d inside its edge: stones end one by one, gravel and earth fade out.
float cover(float d, float soft, bool isLoose, float height, float patches, float softness) {
  float uneven = min(1.0, softness * ${(1 / USUAL_BLEND).toFixed(1)}), wide = spread(softness);
  if (isLoose) return smoothstep(-0.03 - 0.52 * uneven - soft - wide, 0.03 + 0.42 * uneven + soft + wide, d + (patches - 0.5) * (2.2 * uneven + wide * 0.8) + (height - 0.5) * 0.5 * uneven);
  return smoothstep(-0.03 - soft - wide * 0.55, 0.03 + soft + wide * 0.55, d + (height - 0.6) * (0.22 * uneven + wide * 0.9) + (patches - 0.5) * wide * 0.8);
}
// The main road and the street that the ground here belongs to: most of the four texels around decide, so that borders between ways run smoothly.
ivec2 ownersAt(vec2 spot, vec2 stir) {
  ivec2 size = textureSize(owners, 0), most = size - 1, id[4];
  vec2 at = spot * vec2(size) - 0.5 + stir, f = fract(at);
  ivec2 o = ivec2(floor(at)), best = ivec2(0);
  vec4 share = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  for (int k = 0; k < 4; k++) { vec4 t = floor(texelFetch(owners, clamp(o + ivec2(k & 1, k >> 1), ivec2(0), most), 0) * 255.0 + 0.5); id[k] = ivec2(t.r + t.g * 256.0, t.b + t.a * 256.0); }
  vec2 top = vec2(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 sum = vec2(0.0);
    for (int j = 0; j < 4; j++) sum += vec2(equal(id[j], id[k])) * share[j];
    if (sum.x > top.x) { top.x = sum.x; best.x = id[k].x; }
    if (sum.y > top.y) { top.y = sum.y; best.y = id[k].y; }
  }
  return best;
}
vec4 trail(int id, int row) { return texelFetch(trails, ivec2(id % ${ROW}, id / ${ROW} * 2 + row), 0); }
// The two squares here and the distance to the edge between them; only texels with the same two are mixed.
vec3 plotAt(vec2 spot) {
  ivec2 size = textureSize(plots, 0), most = size - 1;
  vec2 at = spot * vec2(size) - 0.5, f = fract(at);
  ivec2 o = ivec2(floor(at));
  vec4 home = texelFetch(plots, clamp(ivec2(spot * vec2(size)), ivec2(0), most), 0);
  float sum = 0.0, all = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 step = ivec2(k & 1, k >> 1);
    vec4 t = texelFetch(plots, clamp(o + step, ivec2(0), most), 0);
    float w = (step.x == 1 ? f.x : 1.0 - f.x) * (step.y == 1 ? f.y : 1.0 - f.y);
    if (t.rg == home.rg) { sum += t.b * w; all += w; }
  }
  return vec3(floor(home.rg * 255.0 + 0.5), ((all > 0.0 ? sum / all : home.b) * 255.0 - 128.0) / 16.0);
}
`

const COLOUR = /* glsl */ `
vec2 dx = dFdx(vPlace.xy), dy = dFdy(vPlace.xy), spot = vec2(vMapUv.x, 1.0 - vMapUv.y);
float soft = 0.5 * length(max(abs(dx), abs(dy)));
vec4 zone = texture2D(zones, spot);
vec4 near = texture2D(around, spot);
float patches = texture(tiles, vec3(vPlace.xy / 31.0, ${EARTH}.0)).a, wide = texture(tiles, vec3(vPlace.yx / 113.0, ${EARTH}.0)).a;
float middle = (1.0 - zone.r) * 255.0 / 16.0, town = smoothstep(0.35, 0.65, near.g + (patches - 0.5) * 0.3);
float road = halfWidth - middle, street = (zone.g * 255.0 - 128.0) / 16.0, square = (zone.b * 255.0 - 128.0) / 16.0, toHouse = near.r * 8.0, way = (near.a * 255.0 - 128.0) / 16.0;
float dry = smoothstep(${(WATER_LEVEL + 0.15).toFixed(2)}, ${(WATER_LEVEL + 0.55).toFixed(2)}, vPlace.z);

// Open ground: the painted map with grass blades or bare soil on it.
vec4 ground = texture2D(map, vMapUv);
vec4 earth = tile(${EARTH}, dx, dy), turf = tile(${TURF}, dx, dy);
float green = smoothstep(0.0, 0.09, (ground.g - ground.r) / max(ground.g, 0.02) + (earth.a - 0.45) * 0.25);
vec4 open = mix(earth, turf, green);
vec3 colour = ground.rgb * open.b * 2.0;
slopeHere = (open.rg * 255.0 - 128.0) / 127.0 * ${SLOPE};
roughHere = 1.0;
vec3 dirt = soil * earth.b * 2.0;

// Steep land is bare rock, seen from its own side so that nothing stretches; mountain tops are white. In town a bank stays as green as the land around it, until it is almost upright.
vec3 facing = normalize(vFacing);
float steep = 1.0 - facing.z, tame = town * banks, rocky = smoothstep(0.16 + 0.26 * tame, 0.29 + 0.25 * tame, steep + (patches - 0.5) * 0.12 + (wide - 0.5) * 0.08) * dry;
if (rocky > 0.0) {
  vec2 sides = facing.xy * facing.xy / max(dot(facing.xy, facing.xy), 1e-4);
  vec4 cliff = texture(tiles, vec3(vPlace.yz / vec2(17.0, 11.0), ${EARTH}.0)) * sides.x + texture(tiles, vec3(vPlace.xz / vec2(17.0, 11.0), ${EARTH}.0)) * sides.y;
  float crack = texture(tiles, vec3(vPlace.xy / 5.0, ${EARTH}.0)).a, beds = 0.5 + 0.5 * sin(vPlace.z * 0.62 + (wide - 0.5) * 26.0 + (patches - 0.5) * 9.0 + cliff.a * 5.0);
  colour = mix(colour, vec3(0.25, 0.225, 0.195) * (0.5 + 0.62 * cliff.a + 0.42 * crack + 0.07 * beds), rocky);
  slopeHere = mix(slopeHere, ((cliff.rg * 255.0 - 128.0) / 127.0) * ${SLOPE} * 1.6, rocky);
  // In town what is almost upright is faced with rough stones.
  float faced = rocky * tame;
  if (faced > 0.0) {
    vec3 by = pow(abs(facing), vec3(6.0)), at = vPlace / metres[${RUBBLE}];
    by /= by.x + by.y + by.z;
    vec4 wall = texture(tiles, vec3(at.yz, ${RUBBLE}.0)) * by.x + texture(tiles, vec3(at.xz, ${RUBBLE}.0)) * by.y + texture(tiles, vec3(at.xy, ${RUBBLE}.0)) * by.z;
    colour = mix(colour, vec3(0.36, 0.33, 0.28) * wall.b * 2.0 * (0.8 + 0.4 * wide), faced);
    slopeHere = mix(slopeHere, vec2(0.0), faced);
  }
}
// Nobody paves a bank. Beside a named street, in the gaps between the houses, the paving ends on a gentler slope than on the street itself.
float even = 1.0 - smoothstep(0.17, 0.27, steep), aside = way > -7.9 ? smoothstep(0.0, 1.4, -max(way, road)) : 0.0, evenBeside = 1.0 - smoothstep(0.17 - 0.1 * aside, 0.27 - 0.13 * aside, steep);
float white = smoothstep(-16.0, 16.0, vPlace.z - snowFrom + (wide - 0.5) * 70.0 + (patches - 0.5) * 24.0) * smoothstep(0.5, 0.26, steep + (patches - 0.5) * 0.15);
colour = mix(colour, vec3(0.86, 0.9, 0.95), white);
slopeHere *= 1.0 - white * 0.8;

// Streets first, then country roads, main roads of the town and squares, each over the last. A square that lies on another one or beside it comes after that one.
vec3 plot = square > -${(3 + SPREAD).toFixed(1)} ? plotAt(spot) : vec3(0.0);
// What the main road and the street here have of their own: colour with paving, then softness and whether the colour counts. Below zero it is that of the city.
vec4 mainLook = vec4(0.0, 0.0, 0.0, -1.0), mainMore = vec4(-1.0, 0.0, 0.0, 0.0), laneLook = mainLook, laneMore = mainMore;
if (varied && max(road, max(way, street)) > -7.9) {
  ivec2 who = ownersAt(spot, (vec2(patches, earth.a) - 0.5) * 1.3);
  if (who.x > 0) { mainLook = trail(who.x, 0); mainMore = trail(who.x, 1); }
  if (who.y > 0) { laneLook = trail(who.y, 0); laneMore = trail(who.y, 1); }
}
float mainBlend = mainMore.r < 0.0 ? blend : mainMore.r, laneBlend = laneMore.r < 0.0 ? blend : laneMore.r;
vec3 mainTint = mainMore.g > 0.5 ? mainLook.rgb : tints[0], passing = way > road && laneMore.g > 0.5 ? laneLook.rgb : mainTint;
// Roads that run over a square go on under its fading edge, so that no soil shows between the two.
vec4 upper = texelFetch(looks, ivec2(int(plot.x), 1), 0), lower = plot.y > 0.0 ? texelFetch(looks, ivec2(int(plot.y), 1), 0) : upper;
float beneath = plot.x > 0.0 && max(upper.g, lower.g) > 0.5 ? smoothstep(-1.0, 1.0, square) * (1.0 + spread(max(mainBlend, laneBlend)) * 1.4 + spread(max(upper.r, lower.r)) * 1.4) : 0.0;
for (int pass = 0; pass < 5; pass++) {
  bool onSquare = pass > 2, country = pass == 1, onTop = pass == 4;
  if (onTop && plot.y == 0.0) break;
  int zoneId = pass == 0 ? 1 : country ? 3 : 0, kind = kinds[zoneId];
  vec3 tint = tints[zoneId];
  float other = max(road, way), softness = blend, d = onSquare ? square : pass == 0 ? (beneath > 0.0 ? max(street, way + beneath) : street) : road + beneath;
  if (!onSquare) {
    // Pavement between a way and the houses is that of the nearest way.
    bool lane = pass == 0 && (way > 0.0 || way > road), beside = pass > 0 || lane || road + (patches - 0.5) * 2.0 > -5.0;
    vec4 look = lane ? laneLook : mainLook, more = lane ? laneMore : mainMore;
    if (beside) { if (look.a >= 0.0) kind = int(look.a + 0.5); if (more.g > 0.5) tint = look.rgb; if (more.r >= 0.0) softness = more.r; }
  }
  if (onSquare) {
    if (plot.x == 0.0) break;
    int which = int(onTop || plot.y == 0.0 ? plot.x : plot.y);
    vec4 look = texelFetch(looks, ivec2(which, 0), 0), more = texelFetch(looks, ivec2(which, 1), 0);
    tint = look.rgb; kind = int(look.a + 0.5); softness = more.r;
    if (onTop) d = min(d, plot.z);
    if (more.g > 0.5) d = min(d, -other);
  }
  float reach = spread(softness);
  if (d < -3.0 - reach || dry <= 0.0 || country && near.b > 0.97 || pass == 2 && near.b < 0.08) continue;
  // Where a road runs out in the fields it grows narrow and patchy.
  if (country) d -= (1.0 - zone.a) * 1.3;
  // Where another way comes onto a square there is no kerb, and the stones of both are mixed.
  float joint = onSquare ? smoothstep(-1.2, 0.2, other) : 0.0;
  bool isLoose = loose(kind);
  vec4 t = tile(kind, dx, dy);
  float worn = clamp(wear * 1.5 - 0.25 + (patches - 0.5) * 1.6 + (wide - 0.5) + (onSquare ? 0.55 * smoothstep(-5.0, 0.0, other) : pass == 2 ? 0.4 * smoothstep(-5.0, 0.0, square) : 0.0), 0.0, 1.0) * wear;
  vec3 c = mix(tint, passing, onSquare && kind != ${PLANKS} ? 0.3 * smoothstep(-6.0, 0.5, other) : 0.0) * t.b * 2.0 * (0.86 + 0.28 * wide);
  vec2 s = (t.rg * 255.0 - 128.0) / 127.0 * ${SLOPE};
  float rough = isLoose ? 1.0 : 0.82;
  if (country || pass == 2) {
    // Two wheel tracks: ruts in earth, stones polished on pavement.
    float track = smoothstep(0.5, 0.12, abs(middle - 1.05 + (patches - 0.5) * 0.3));
    c *= 1.0 - track * (isLoose ? 0.24 : 0.1) * (0.4 + wear);
    // Grass comes up between the wheels on country roads.
    if (isLoose && country) { float strip = smoothstep(0.55, 0.15, middle) * smoothstep(0.35, 0.6, patches + turf.a * 0.3) * wear; c = mix(c, vec3(0.16, 0.2, 0.06) * turf.b * 2.0, strip * 0.7 * (1.0 - near.b)); }
  }
  // Dirt fills the joints and buries the low stones in worn places.
  float buried = isLoose ? worn * 0.45 : smoothstep(t.a - 0.12, t.a + 0.12, worn * 0.95);
  c = mix(c, dirt, buried * 0.85);
  s = mix(s, (earth.rg * 255.0 - 128.0) / 127.0 * ${SLOPE}, buried);
  rough = mix(rough, 1.0, buried);
  // A trodden verge outside the edge.
  float verge = (1.0 - smoothstep(0.0, 1.0, -d / 2.4 + (patches - 0.5) * 0.9)) * step(d, 0.4) * dry * (pass == 0 ? evenBeside : even) * (pass == 0 ? 0.55 : 0.8);
  if (pass == 0 || country) colour = mix(colour, dirt, verge * (country ? zone.a * (1.0 - near.b) : 1.0));
  float w = cover(d + joint * ((patches - 0.5) * 1.8 + (t.a - 0.6) * 0.5), soft, isLoose, t.a, patches, softness) * dry * (pass == 0 ? evenBeside : even);
  // Pavement of the town ends stone by stone on the way out.
  if (pass == 2) w *= smoothstep(0.4, 0.6, near.b + (t.a - 0.6) * 0.5 + (patches - 0.5) * 0.45);
  if (country) w *= smoothstep(0.1, 0.65, zone.a + (patches - 0.5) * 0.5 + (t.a - 0.5) * 0.2);
  colour = mix(colour, c, w);
  slopeHere = mix(slopeHere, s, w);
  roughHere = mix(roughHere, rough, w);
  if (pass > 1 && !onTop && kerb > 0.5 && !isLoose && kind != ${PLANKS} && reach < 0.6) {
    float edged = onSquare ? 1.0 - joint : smoothstep(0.65, 0.9, near.b) * (1.0 - smoothstep(-1.8, -0.7, square)) * (1.0 - smoothstep(0.1, 0.7, way));
    edged *= 1.0 - reach / 0.6;
    // Gutter inside, a row of long light stones outside.
    colour *= 1.0 - 0.3 * edged * smoothstep(0.45 + soft, 0.1, d) * smoothstep(-0.02 - soft, 0.02 + soft, d) * dry;
    float band = smoothstep(-0.34 - soft, -0.3 + soft, d) * smoothstep(0.02 + soft, -0.02 - soft, d) * dry * edged;
    vec4 k = tile(${FLAGS}, dx, dy);
    colour = mix(colour, mix(tint, vec3(0.62, 0.59, 0.53), 0.6) * k.b * 2.0, band);
    slopeHere = mix(slopeHere, (k.rg * 255.0 - 128.0) / 127.0 * ${SLOPE}, band);
  }
}
// Damp and dirt at the foot of the walls.
colour *= mix(0.62, 1.0, smoothstep(0.0, 1.5, toHouse + (patches - 0.5) * 0.5));
// Land just left by the water is dark and wet.
float washed = smoothstep(waterAt + 0.6, waterAt + 0.1, vPlace.z + (patches - 0.5) * 0.35);
colour *= 1.0 - 0.42 * washed;
roughHere = mix(roughHere, 0.45, washed);
diffuseColor.rgb *= colour;
`

const VERTEX_HEAD = 'varying vec3 vPlace, vFacing;\nvarying vec3 vEast, vNorth;'

const MASKS = ['zones', 'around', 'plots', 'owners'] as const
type MaskTextures = Record<(typeof MASKS)[number], THREE.Texture>
export interface RoadTextures { tiles: THREE.DataArrayTexture | null; town: MaskTextures; whole: MaskTextures; all: THREE.Texture[] }

/** Not yet on the GPU, so the caller can send them one by one. */
export function roadTextures({ tiles: data, town, all }: RoadData): RoadTextures {
  const mask = ({ nx, ny, zones, around, grounds, owners }: StreetMask): MaskTextures => {
    const texture = (pixels: Uint8Array, wide = nx, high = ny, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter) => {
      const t = new THREE.DataTexture(pixels as Uint8Array<ArrayBuffer>, wide, high, THREE.RGBAFormat)
      t.magFilter = t.minFilter = filter
      t.unpackAlignment = 1
      t.needsUpdate = true
      return t
    }
    return { zones: texture(zones), around: texture(around), plots: grounds ? texture(grounds, nx, ny, THREE.NearestFilter) : texture(new Uint8Array(4), 1, 1, THREE.NearestFilter), owners: owners ? texture(owners.ids, owners.nx, owners.ny, THREE.NearestFilter) : texture(new Uint8Array(4), 1, 1, THREE.NearestFilter) }
  }
  let tiles: THREE.DataArrayTexture | null = null
  if (data) {
    tiles = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, LAYER_SIZE, LAYER_SIZE, LAYERS.length)
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping
    tiles.magFilter = THREE.LinearFilter
    tiles.minFilter = THREE.LinearMipmapLinearFilter
    tiles.generateMipmaps = true
    tiles.anisotropy = 8
    tiles.needsUpdate = true
  }
  const a = mask(town), b = mask(all)
  return { tiles, town: a, whole: b, all: [...(tiles ? [tiles] : []), ...MASKS.map(k => a[k]), ...MASKS.map(k => b[k])] }
}

const looksOf = (rows: number) => new THREE.DataTexture(new Float32Array(ROW * rows * 8), ROW, rows * 2, THREE.RGBAFormat, THREE.FloatType)
const empty = (): Record<(typeof MASKS)[number], { value: THREE.Texture | null }> => ({ zones: { value: null }, around: { value: null }, plots: { value: null }, owners: { value: null } })

/** Everything drawn on the ground. Road settings are uniforms, so changing them needs no rebuild. */
export class Pavement {
  private readonly shared = {
    tiles: { value: null as THREE.DataArrayTexture | null }, metres: { value: layerMetres },
    kinds: { value: [0, 0, 0, 0] }, tints: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, soil: { value: new THREE.Color() },
    looks: { value: new THREE.DataTexture(new Float32Array((MOST_SQUARES + 1) * 8), MOST_SQUARES + 1, 2, THREE.RGBAFormat, THREE.FloatType) },
    trails: { value: looksOf(1) }, varied: { value: false },
    halfWidth: { value: 4 }, blend: { value: USUAL_BLEND }, kerb: { value: 1 }, wear: { value: 0.4 }, snowFrom: { value: 1e6 }, waterAt: { value: WATER_LEVEL }, banks: { value: 1 },
  }
  private readonly masks = { town: empty(), all: empty() }

  /** Distances to houses in town, for the shadows of lamplight. */
  get around(): THREE.Texture | null { return this.masks.town.around.value }
  get tiled(): boolean { return this.shared.tiles.value !== null }

  /** What tells roads from grass. */
  get zones() { const { town, all } = this.masks; return { town: { zones: town.zones.value, around: town.around.value }, all: { zones: all.zones.value, around: all.around.value } } }
  get halfWidth(): number { return this.shared.halfWidth.value }
  get snowFrom(): number { return this.shared.snowFrom.value }

  set level(z: number) { this.shared.waterAt.value = z }

  use({ tiles, town, whole }: RoadTextures): void {
    if (tiles) { this.shared.tiles.value?.dispose(); this.shared.tiles.value = tiles }
    for (const [to, from] of [[this.masks.town, town], [this.masks.all, whole]] as const) for (const k of MASKS) { to[k].value?.dispose(); to[k].value = from[k] }
  }

  /** With `cliffs` steep land in the town stays bare rock; `grounds` and `surfaces` are what the map brings for its squares and ways. */
  style({ roads, environment, land }: StyleOptions, { roadWidth, cliffs = false, squares, grounds, surfaces, country, peak = 0, land: ways }: { peak?: number;  roadWidth: number; cliffs?: boolean; squares: number; grounds?: readonly (Ground | null)[]; surfaces?: readonly (Ground | null)[]; country?: readonly boolean[]; land?: { streets: readonly unknown[]; main: number } }, edits: Pick<Edits, 'squares' | 'ways' | 'streets'>): void {
    const u = this.shared, looks = u.looks.value, cells = looks.image.data as Float32Array, colour = new THREE.Color(), plain = squareLooks({ roads }, 1, undefined, undefined)[0]!
    squareLooks({ roads }, Math.min(squares, MOST_SQUARES - 1), grounds, edits.squares).concat(plain).forEach((l, i) => { colour.set(l.colour); cells.set([colour.r, colour.g, colour.b, LAYERS.indexOf(l.paving)], (i + 1) * 4); cells.set([l.blend, l.roads ? 1 : 0, 0, 0], (MOST_SQUARES + 1 + i + 1) * 4) })
    looks.needsUpdate = true
    const ofMap = ways?.streets.length ?? 0, count = ofMap + (edits.streets?.ways.length ?? 0), own = Array.from({ length: count }, (_, i) => wayOwn(roads, i >= (ways?.main ?? 0) ? 'street' : country?.[i] ? 'country' : 'main', surfaces?.[i], edits.ways?.[wayKey(i, ofMap)]))
    u.varied.value = own.some(o => o.paving || o.colour || o.blend !== undefined)
    if (u.varied.value) {
      const rows = Math.ceil((count + 1) / ROW)
      if (u.trails.value.image.height !== rows * 2) { u.trails.value.dispose(); u.trails.value = looksOf(rows) }
      const to = u.trails.value.image.data as Float32Array
      own.forEach((o, i) => { const id = i + 1, at = (Math.floor(id / ROW) * 2 * ROW + (id % ROW)) * 4; if (o.colour) colour.set(o.colour); to.set([colour.r, colour.g, colour.b, o.paving ? LAYERS.indexOf(o.paving) : -1], at); to.set([o.blend ?? -1, o.colour ? 1 : 0, 0, 0], at + ROW * 4) })
      u.trails.value.needsUpdate = true
    }
    u.blend.value = roads.blend
    u.banks.value = cliffs ? 0 : 1
    ;(['main', 'street', 'square', 'country'] as const).forEach((z, i) => { u.kinds.value[i] = LAYERS.indexOf(roads[z]); u.tints.value[i]!.set(roads[`${z}Colour`]) })
    u.soil.value.set(environment.roadColour).lerp(new THREE.Color('#6d5639'), 0.5)
    u.halfWidth.value = (roadWidth * roads.width) / 2
    u.kerb.value = roads.kerb ? 1 : 0
    u.wear.value = roads.wear
    u.snowFrom.value = land.snow > 0 && (land.shape === 'foothill' || land.shape === 'valley') ? land.height * (1 - 0.72 * land.snow) : land.snow > 0 && peak && !HOT.has(environment.flora) ? peak * planHills(environment.relief) * (1 - 0.72 * land.snow) : 1e6
  }

  material(part: 'town' | 'all'): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: 1 })
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.shared, this.masks[part])
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position; vFacing = normal; vEast = normalMatrix * vec3(1.0, 0.0, 0.0); vNorth = normalMatrix * vec3(0.0, 1.0, 0.0);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <map_fragment>', COLOUR)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughHere;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vEast * slopeHere.x + vNorth * slopeHere.y);')
    }
    return m
  }
}
