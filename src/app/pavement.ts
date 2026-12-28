import * as THREE from 'three'
import { layerMetres, LAYERS, LAYER_SIZE, SLOPE } from '../build/environment/pavement.ts'
import { WATER_LEVEL } from '../core/ground.ts'
import type { StyleOptions } from '../core/options.ts'
import type { RoadData } from './protocol.ts'
import type { StreetMask } from '../core/streets.ts'

const EARTH = LAYERS.indexOf('earth'), TURF = LAYERS.indexOf('turf'), GRAVEL = LAYERS.indexOf('gravel'), FLAGS = LAYERS.indexOf('flags'), RUBBLE = LAYERS.indexOf('cobble')

const HEAD = /* glsl */ `
uniform sampler2D zones, around;
uniform highp sampler2DArray tiles;
uniform float metres[${LAYERS.length}];
uniform int kinds[4];
uniform vec3 tints[4];
uniform vec3 soil;
uniform float halfWidth, kerb, wear, snowFrom, waterAt, banks;
varying vec3 vPlace;
varying vec3 vFacing;
varying vec3 vEast, vNorth;
vec2 slopeHere;
float roughHere;

vec4 tile(int kind, vec2 dx, vec2 dy) { float m = metres[kind]; return textureGrad(tiles, vec3(vPlace.xy / m, float(kind)), dx / m, dy / m); }
bool loose(int kind) { return kind == ${EARTH} || kind == ${GRAVEL}; }
// How much of a surface lies at a distance d inside its edge: stones end one by one, gravel and earth fade out.
float cover(float d, float soft, bool isLoose, float height, float patches) {
  return isLoose ? smoothstep(-0.55 - soft, 0.45 + soft, d + (patches - 0.5) * 2.2 + (height - 0.5) * 0.5) : smoothstep(-0.03 - soft, 0.03 + soft, d + (height - 0.6) * 0.22);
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

// Steep land is bare rock, seen from its own side so that nothing stretches; mountain tops are white.
vec3 facing = normalize(vFacing);
float steep = 1.0 - facing.z, rocky = smoothstep(0.16, 0.29, steep + (patches - 0.5) * 0.12 + (wide - 0.5) * 0.08) * dry;
if (rocky > 0.0) {
  vec2 sides = facing.xy * facing.xy / max(dot(facing.xy, facing.xy), 1e-4);
  vec4 cliff = texture(tiles, vec3(vPlace.yz / vec2(17.0, 11.0), ${EARTH}.0)) * sides.x + texture(tiles, vec3(vPlace.xz / vec2(17.0, 11.0), ${EARTH}.0)) * sides.y;
  float crack = texture(tiles, vec3(vPlace.xy / 5.0, ${EARTH}.0)).a, beds = 0.5 + 0.5 * sin(vPlace.z * 0.62 + (wide - 0.5) * 26.0 + (patches - 0.5) * 9.0 + cliff.a * 5.0);
  colour = mix(colour, vec3(0.25, 0.225, 0.195) * (0.5 + 0.62 * cliff.a + 0.42 * crack + 0.07 * beds), rocky);
  slopeHere = mix(slopeHere, ((cliff.rg * 255.0 - 128.0) / 127.0) * ${SLOPE} * 1.6, rocky);
  // In town such a bank is faced with rough stones.
  float faced = rocky * town * banks;
  if (faced > 0.0) {
    vec3 by = pow(abs(facing), vec3(6.0)), at = vPlace / metres[${RUBBLE}];
    by /= by.x + by.y + by.z;
    vec4 wall = texture(tiles, vec3(at.yz, ${RUBBLE}.0)) * by.x + texture(tiles, vec3(at.xz, ${RUBBLE}.0)) * by.y + texture(tiles, vec3(at.xy, ${RUBBLE}.0)) * by.z;
    colour = mix(colour, vec3(0.36, 0.33, 0.28) * wall.b * 2.0 * (0.8 + 0.4 * wide), faced);
    slopeHere = mix(slopeHere, vec2(0.0), faced);
  }
}
// Nobody paves a bank.
float even = 1.0 - smoothstep(0.17, 0.27, steep);
float white = smoothstep(-16.0, 16.0, vPlace.z - snowFrom + (wide - 0.5) * 70.0 + (patches - 0.5) * 24.0) * smoothstep(0.5, 0.26, steep + (patches - 0.5) * 0.15);
colour = mix(colour, vec3(0.86, 0.9, 0.95), white);
slopeHere *= 1.0 - white * 0.8;

// Streets first, then country roads, main roads of the town and squares, each over the last.
for (int pass = 0; pass < 4; pass++) {
  bool onSquare = pass == 3, country = pass == 1;
  int zoneId = pass == 0 ? 1 : onSquare ? 2 : country ? 3 : 0, kind = kinds[zoneId];
  float d = pass == 0 ? street : onSquare ? square : road;
  if (d < -3.0 || dry <= 0.0 || country && near.b > 0.97 || pass == 2 && near.b < 0.08) continue;
  // Where a road runs out in the fields it grows narrow and patchy.
  if (country) d -= (1.0 - zone.a) * 1.3;
  // Where another way comes onto a square there is no kerb, and the stones of both are mixed.
  float other = max(road, way), joint = onSquare ? smoothstep(-1.2, 0.2, other) : 0.0;
  bool isLoose = loose(kind);
  vec4 t = tile(kind, dx, dy);
  float worn = clamp(wear * 1.5 - 0.25 + (patches - 0.5) * 1.6 + (wide - 0.5) + (onSquare ? 0.55 * smoothstep(-5.0, 0.0, other) : pass == 2 ? 0.4 * smoothstep(-5.0, 0.0, square) : 0.0), 0.0, 1.0) * wear;
  vec3 c = mix(tints[zoneId], tints[0], onSquare ? 0.3 * smoothstep(-6.0, 0.5, other) : 0.0) * t.b * 2.0 * (0.86 + 0.28 * wide);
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
  float verge = (1.0 - smoothstep(0.0, 1.0, -d / 2.4 + (patches - 0.5) * 0.9)) * step(d, 0.4) * dry * even * (pass == 0 ? 0.55 : 0.8);
  if (pass == 0 || country) colour = mix(colour, dirt, verge * (country ? zone.a * (1.0 - near.b) : 1.0));
  float w = cover(d + joint * ((patches - 0.5) * 1.8 + (t.a - 0.6) * 0.5), soft, isLoose, t.a, patches) * dry * even;
  // Pavement of the town ends stone by stone on the way out.
  if (pass == 2) w *= smoothstep(0.4, 0.6, near.b + (t.a - 0.6) * 0.5 + (patches - 0.5) * 0.45);
  if (country) w *= smoothstep(0.1, 0.65, zone.a + (patches - 0.5) * 0.5 + (t.a - 0.5) * 0.2);
  colour = mix(colour, c, w);
  slopeHere = mix(slopeHere, s, w);
  roughHere = mix(roughHere, rough, w);
  if (pass > 1 && kerb > 0.5 && !isLoose) {
    float edged = onSquare ? 1.0 - joint : smoothstep(0.65, 0.9, near.b) * (1.0 - smoothstep(-1.8, -0.7, square)) * (1.0 - smoothstep(0.1, 0.7, way));
    // Gutter inside, a row of long light stones outside.
    colour *= 1.0 - 0.3 * edged * smoothstep(0.45 + soft, 0.1, d) * smoothstep(-0.02 - soft, 0.02 + soft, d) * dry;
    float band = smoothstep(-0.34 - soft, -0.3 + soft, d) * smoothstep(0.02 + soft, -0.02 - soft, d) * dry * edged;
    vec4 k = tile(${FLAGS}, dx, dy);
    colour = mix(colour, mix(tints[zoneId], vec3(0.62, 0.59, 0.53), 0.6) * k.b * 2.0, band);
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

interface MaskTextures { zones: THREE.Texture; around: THREE.Texture }
export interface RoadTextures { tiles: THREE.DataArrayTexture | null; town: MaskTextures; whole: MaskTextures; all: THREE.Texture[] }

/** Not yet on the GPU, so the caller can send them one by one. */
export function roadTextures({ tiles: data, town, all }: RoadData): RoadTextures {
  const mask = ({ nx, ny, zones, around }: StreetMask): MaskTextures => {
    const texture = (pixels: Uint8Array, format: THREE.PixelFormat) => {
      const t = new THREE.DataTexture(pixels as Uint8Array<ArrayBuffer>, nx, ny, format)
      t.magFilter = t.minFilter = THREE.LinearFilter
      t.unpackAlignment = 1
      t.needsUpdate = true
      return t
    }
    return { zones: texture(zones, THREE.RGBAFormat), around: texture(around, THREE.RGBAFormat) }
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
  return { tiles, town: a, whole: b, all: [...(tiles ? [tiles] : []), a.zones, a.around, b.zones, b.around] }
}

/** Everything drawn on the ground. Road settings are uniforms, so changing them needs no rebuild. */
export class Pavement {
  private readonly shared = {
    tiles: { value: null as THREE.DataArrayTexture | null }, metres: { value: layerMetres },
    kinds: { value: [0, 0, 0, 0] }, tints: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, soil: { value: new THREE.Color() },
    halfWidth: { value: 4 }, kerb: { value: 1 }, wear: { value: 0.4 }, snowFrom: { value: 1e6 }, waterAt: { value: WATER_LEVEL }, banks: { value: 1 },
  }
  private readonly masks = { town: { zones: { value: null as THREE.Texture | null }, around: { value: null as THREE.Texture | null } }, all: { zones: { value: null as THREE.Texture | null }, around: { value: null as THREE.Texture | null } } }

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
    for (const [to, from] of [[this.masks.town, town], [this.masks.all, whole]] as const) for (const k of ['zones', 'around'] as const) { to[k].value?.dispose(); to[k].value = from[k] }
  }

  /** With `cliffs` steep land in the town stays bare rock. */
  style({ roads, environment, land }: StyleOptions, roadWidth: number, cliffs = false): void {
    const u = this.shared
    u.banks.value = cliffs ? 0 : 1
    ;(['main', 'street', 'square', 'country'] as const).forEach((z, i) => { u.kinds.value[i] = LAYERS.indexOf(roads[z]); u.tints.value[i]!.set(roads[`${z}Colour`]) })
    u.soil.value.set(environment.roadColour).lerp(new THREE.Color('#6d5639'), 0.5)
    u.halfWidth.value = (roadWidth * roads.width) / 2
    u.kerb.value = roads.kerb ? 1 : 0
    u.wear.value = roads.wear
    u.snowFrom.value = land.snow > 0 && (land.shape === 'foothill' || land.shape === 'valley') ? land.height * (1 - 0.72 * land.snow) : 1e6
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
