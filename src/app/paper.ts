/** Reads the picture and its depth: `at` gives points of the view, `isSky` the open sky. */
const NOISE = /* glsl */ `
float dice(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2(1.0, 0.0)), f.x), mix(dice(i + vec2(0.0, 1.0)), dice(i + vec2(1.0, 1.0)), f.x), f.y); }
float cloud(vec2 p) { return soft(p) * 0.5 + soft(p * 2.03 + 17.0) * 0.27 + soft(p * 4.1 + 41.0) * 0.15 + soft(p * 8.3 + 7.0) * 0.08; }
`
/**
 * The city drawn by hand: ink along the edges of things, thin paint, paper below.
 * An edge is where the land and the houses leave the plane they were in, so it does not depend on light or colour.
 * `page` is the place of the first pixel on the sheet and the size of the sheet, in pixels: big pictures are drawn in pieces.
 * `line` is the width of the pen in pixels, everything else on the sheet is measured in it.
 */
export const paperShader = (depth: string): string => /* glsl */ `
varying vec2 vUv; uniform sampler2D source; uniform vec2 texel; uniform vec4 page; uniform float line, lines, worn, fogged; uniform int grade;
${depth}
${NOISE}
float depthAt(vec2 uv) { return textureLod(depth, uv, 0.0).r; }
vec3 colourAt(vec2 uv) { return textureLod(source, uv, 0.0).rgb; }
vec3 hue(vec3 c) { return c / (dot(c, vec3(1.0)) + 0.25); }
void main() {
  vec2 at = gl_FragCoord.xy + page.xy, unit = at / line;
  // The hand is not a ruler: the pen strays a little and presses unevenly.
  vec2 stray = (vec2(soft(unit * 0.045), soft(unit * 0.045 + 91.0)) - 0.5) * line * 2.0;
  // Depth is known only in the middles of pixels; anything between them would look like a fold on every slope.
  vec2 uv = (floor(gl_FragCoord.xy + stray) + 0.5) * texel;
  float d = depthAt(uv), press = 0.72 + 0.5 * soft(unit * 0.07 + 300.0);
  bool sky = isSky(d);
  vec3 p = viewAt(uv, d), side = viewAt(uv + vec2(texel.x, 0.0), d);
  float fine = max(1e-4, distance(p, side)), outline = 0.0, fold = 0.0, stain = 0.0;
  vec3 here = colourAt(vUv + stray * texel), paint = here, tint = hue(here); float all = 1.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i % 4) * 0.7854, r = line * (i < 4 ? 0.55 : 1.1);
    vec2 way = floor(vec2(cos(a), sin(a)) * max(r, 1.0) + 0.5); r = length(way); way *= texel;
    float d1 = depthAt(uv + way), d2 = depthAt(uv - way);
    // On one plane the middle lies exactly between its neighbours, whatever the view.
    float off = abs(viewAt(uv, (d1 + d2) * 0.5).z - p.z), wide = fine * r;
    outline += smoothstep(0.45, 1.5, off / max(1.0, wide * 1.4));
    fold += smoothstep(0.5, 1.1, off / wide) * smoothstep(0.03, 0.12, off);
    vec3 c1 = colourAt(uv + way), c2 = colourAt(uv - way);
    if (i >= 4) stain += smoothstep(0.05, 0.14, distance(hue(c1), hue(c2)));
    // Paint runs over the small marks of stone and tiles, but not over an edge.
    vec3 b1 = colourAt(uv + way * 2.2), b2 = colourAt(uv - way * 2.2);
    float w1 = exp(-20.0 * dot(b1 - here, b1 - here)), w2 = exp(-20.0 * dot(b2 - here, b2 - here));
    paint += b1 * w1 + b2 * w2; all += w1 + w2;
  }
  paint /= all;
  float metres = fine * line, far2 = sky ? 0.0 : exp(-pow(fogged * -p.z, 2.0) * 0.6);
  float ink = clamp(outline / 4.6, 0.0, 1.0) * mix(1.0, 0.52, smoothstep(0.5, 2.2, metres));
  ink = max(ink, clamp(fold / 5.0, 0.0, 1.0) * 0.72 * (1.0 - smoothstep(0.3, 1.1, metres)));
  ink = max(ink, clamp(stain / 3.0, 0.0, 1.0) * 0.5 * (1.0 - 0.45 * smoothstep(0.35, 1.4, metres)));
  ink = clamp(ink * press * lines * (sky ? 0.8 : 0.25 + 0.75 * far2), 0.0, 1.0);

  float grain = cloud(unit * 0.55) * 0.6 + cloud(unit * vec2(0.09, 0.7) + 60.0) * 0.4, blot = cloud(unit * 0.008 + 5.0);
  vec3 sheet = mix(vec3(0.965, 0.905, 0.775), vec3(0.885, 0.79, 0.62), smoothstep(0.35, 0.8, blot) * 0.75) * (0.93 + 0.13 * grain);
  float l = dot(paint, vec3(0.299, 0.587, 0.114));
  vec3 ground, pen = vec3(0.105, 0.07, 0.05);
  if (grade == 5) {
    // Thin paint: few steps of light, colours a little dry, the paper shines through.
    float steps = 5.0, k = l * steps , flat2 = (floor(k) + smoothstep(0.3, 0.7, fract(k))) / steps;
    vec3 wash = mix(vec3(l), mix(paint, here, 0.35), 0.86) * mix(1.0, (flat2 + 0.06) / (l + 0.06), 0.55);
    wash = 1.0 - (1.0 - pow(clamp(wash, 0.0, 1.0), vec3(0.6))) * (0.82 + 0.3 * blot);
    ground = sheet * mix(vec3(1.0), min(wash * 1.12, 1.0), sky ? 0.3 : 0.86);
  } else {
    // An engraving: shade is made of strokes, the darker the closer.
    float dark = 1.0 - pow(clamp(l * 1.12, 0.0, 1.0), 0.75), gap = 4.6, bend = (soft(unit * 0.02) - 0.5) * 5.0;
    float s1 = abs(fract((unit.x + unit.y + bend) / gap / 1.414) - 0.5) * 2.0, s2 = abs(fract((unit.x - unit.y + bend) / gap / 1.414) - 0.5) * 2.0;
    float strokes = smoothstep(-0.14, 0.14, (dark - 0.36) * 1.15 - s1) + smoothstep(-0.14, 0.14, (dark - 0.62) * 1.5 - s2);
    ground = sheet * mix(1.0, 0.7, dark * dark);
    ground = mix(ground, pen, clamp(strokes, 0.0, 1.0) * (sky ? 0.25 : 0.62));
  }
  vec3 c = mix(ground, pen, ink * 0.95);
  vec2 q = min(at, page.zw - at);
  // Around a map on the screen the city goes on as it is.
  if (worn > 0.5 && min(q.x, q.y) > 0.0) {
    // An old sheet: the drawing ends short of its rim, and the rim is brown and uneven.
    float rim = min(page.z, page.w), near = min(q.x, q.y) / rim, rough = (cloud(at / rim * 8.0) - 0.5) * 0.035 + (cloud(at / rim * 45.0) - 0.5) * 0.02;
    c = mix(sheet, c, smoothstep(0.016, 0.04, near + rough));
    c *= mix(vec3(1.0), vec3(0.72, 0.55, 0.36), pow(1.0 - smoothstep(0.0, 0.05, near + rough * 0.5), 1.6));
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`
