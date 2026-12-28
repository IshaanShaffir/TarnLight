/**
 * Everything drawn on the mountain. The land is always 9 units wide, whatever its real
 * size: x east, y up from the lowest ground, z south. Colours are display colours, as in the home page's sky.
 */

const noise = /* glsl */ `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return v;
}
vec3 screen(vec3 a, vec3 b) { return 1.0 - (1.0 - min(a, 1.0)) * (1.0 - b); }
`;

/** Shared by the backdrop and the haze, so distant ground melts into the sky. */
const air = /* glsl */ `
uniform vec3 zenith, middle, horizon, sunColor;
uniform vec3 sunDirection;
uniform float cloud;
vec3 airColor(vec3 dir) {
  float up = max(dir.y, 0.0);
  vec3 c = mix(horizon, middle, smoothstep(0.0, 0.3, up));
  c = mix(c, zenith, smoothstep(0.22, 0.95, up));
  float toSun = max(dot(dir, sunDirection), 0.0);
  float shown = smoothstep(-0.12, 0.03, sunDirection.y) * (1.0 - cloud * 0.8);
  c = screen(c, sunColor * (0.34 * pow(toSun, 9.0) + 0.3 * pow(toSun, 60.0)) * shown);
  return c;
}
`;

export const skyVertex = /* glsl */ `
varying vec3 direction;
void main() {
  direction = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const skyFragment = /* glsl */ `
varying vec3 direction;
uniform vec3 moonDirection, cloudLit, cloudShade;
uniform float clock, stars, daylight, highCloud, flash;
uniform vec2 wind;
${noise}
${air}
void main() {
  vec3 dir = normalize(direction);
  vec3 color = airColor(dir);
  if (stars > 0.01 && dir.y > 0.0) {
    vec3 a = abs(dir);
    vec2 face = a.y > max(a.x, a.z) ? dir.xz / a.y : a.x > a.z ? dir.yz / a.x + 7.0 : dir.xy / a.z + 13.0;
    vec2 cell = face * 95.0;
    vec2 id = floor(cell);
    float seed = hash(id);
    if (seed > 0.93) {
      vec2 at = fract(cell) - 0.5 - (vec2(hash(id + 3.0), hash(id + 9.0)) - 0.5) * 0.7;
      float size = 0.05 + 0.13 * pow(hash(id + 5.0), 6.0);
      float twinkle = 0.75 + 0.25 * sin(clock * (1.0 + seed * 3.0) + seed * 90.0);
      color += smoothstep(size, 0.0, length(at)) * twinkle * stars * smoothstep(0.0, 0.2, dir.y);
    }
  }
  // Moon, lit from wherever the sun really is
  float m = dot(dir, moonDirection);
  if (m > 0.99) {
    vec3 side = normalize(cross(moonDirection, vec3(0, 1, 0.001)));
    vec3 over = cross(side, moonDirection);
    vec2 p = vec2(dot(dir, side), dot(dir, over)) / 0.026;
    float r = length(p);
    float shown = smoothstep(-0.02, 0.04, moonDirection.y) * mix(1.0, 0.35, daylight) * (1.0 - cloud * 0.85);
    if (r < 1.0) {
      vec3 n = normalize(side * p.x + over * p.y - moonDirection * sqrt(1.0 - r * r));
      float lit = smoothstep(-0.05, 0.2, dot(n, sunDirection));
      color = mix(color, vec3(0.96, 0.94, 0.87) * (0.8 + 0.2 * fbm(p * 2.5 + 4.0)), smoothstep(1.0, 0.92, r) * (0.05 + 0.95 * lit) * shown);
    }
    color += vec3(0.5, 0.58, 0.75) * exp(-r * 0.55) * 0.22 * shown * (1.0 - daylight);
  }
  // Sun
  float s = acos(clamp(dot(dir, sunDirection), -1.0, 1.0));
  float bright = smoothstep(-0.04, 0.0, sunDirection.y) * (1.0 - smoothstep(0.6, 0.95, cloud));
  color = mix(color, mix(sunColor, vec3(1.0, 0.98, 0.93), 0.75), smoothstep(0.03, 0.024, s) * bright);
  // High, thin cloud painted on the dome
  if (dir.y > 0.015 && highCloud > 0.02) {
    vec2 p = dir.xz / (dir.y + 0.12) * 1.1 - wind * clock * 0.012;
    float shape = fbm(p + 0.6 * fbm(p * 1.7));
    float veil = smoothstep(0.72 - highCloud * 0.62, 1.05 - highCloud * 0.55, shape) * smoothstep(0.015, 0.2, dir.y);
    color = mix(color, mix(cloudShade, cloudLit, 0.35 + shape * 0.8), veil * 0.8);
  }
  gl_FragColor = vec4(color + flash * 0.25 + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 0.0);
}
`;

/** Works out which ground the sun (red) and moon (green) can reach, and stores it. */
export const shadowFragment = /* glsl */ `
varying vec2 at;
uniform sampler2D ground;
uniform vec3 sunDirection, moonDirection;
uniform float size, relief;
float reach(vec3 light) {
  if (light.y < -0.02) return 0.0;
  vec2 way = normalize(light.xz + 1e-5) / size;
  float rise = max(light.y, 0.004) / max(length(light.xz), 1e-4);
  float start = texture2D(ground, at).r + 0.006;
  float open = 1.0;
  float d = size / 700.0;
  for (int i = 0; i < 72; i++) {
    vec2 p = at + way * d;
    float ray = start + rise * d;
    if (ray > relief || p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) break;
    open = min(open, 0.5 + 26.0 * (ray - texture2D(ground, p).r) / (d + 0.12));
    if (open <= 0.0) break;
    d += size / 700.0 + d * 0.045;
  }
  return clamp(open, 0.0, 1.0) * smoothstep(-0.02, 0.03, light.y);
}
void main() { gl_FragColor = vec4(reach(sunDirection), reach(moonDirection), 0.0, 1.0); }
`;

export const flatVertex = /* glsl */ `
varying vec2 at;
void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const terrainVertex = /* glsl */ `
varying vec3 world;
void main() {
  world = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const terrainFragment = /* glsl */ `
varying vec3 world;
uniform sampler2D surface, light, photo, speckle;
uniform vec3 moonDirection, walker, ambient;
uniform float clock, size, lowest, treeLine, snowLine, wet, rainTop, haze, daylight, moonlight, headlamp, lowCloud, flash, photographed, metres, edge;
uniform vec2 wind;
// Ready-made noise: far cheaper than working it out for every pixel
float fbm(vec2 p) { return texture2D(speckle, p / 32.0).r; }
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 screen(vec3 a, vec3 b) { return 1.0 - (1.0 - min(a, 1.0)) * (1.0 - b); }
${air}
void main() {
  vec2 at = world.xz / size + 0.5;
  vec4 s = texture2D(surface, at);
  vec3 n = vec3(s.x * 2.0 - 1.0, 0.0, s.y * 2.0 - 1.0);
  n.y = sqrt(max(0.02, 1.0 - dot(n.xz, n.xz)));
  float open = s.z;
  float height = lowest + world.y * metres;
  float away = length(world - cameraPosition);
  float fine = smoothstep(9.0, 2.0, away);

  float grain = fbm(world.xz * 7.0);
  float close = fbm(world.xz * 38.0 + world.y * 9.0);
  float steep = 1.0 - n.y;

  // What grows here, by height and steepness
  vec3 rock = mix(vec3(0.42, 0.42, 0.43), vec3(0.66, 0.64, 0.61), 0.35 + 0.65 * smoothstep(0.2, 0.75, grain));
  rock *= 0.86 + 0.24 * fbm(vec2(world.y * 26.0, (world.x + world.z) * 5.0));
  vec3 meadow = mix(vec3(0.27, 0.35, 0.2), vec3(0.42, 0.43, 0.25), grain);
  vec3 alpine = mix(vec3(0.44, 0.42, 0.33), vec3(0.54, 0.51, 0.45), grain);
  vec3 forest = mix(vec3(0.07, 0.15, 0.12), vec3(0.16, 0.26, 0.17), close * 0.9);
  float patchy = height + (grain - 0.5) * 420.0;
  vec3 base = mix(meadow, alpine, smoothstep(treeLine - 350.0, treeLine + 250.0, patchy));
  float trees = (1.0 - smoothstep(treeLine - 260.0, treeLine + 40.0, patchy)) * smoothstep(0.33, 0.5, grain + 0.22 * (1.0 - open) + steep * 0.35);
  base = mix(base, forest, trees * smoothstep(0.62, 0.4, steep));
  base = mix(base, rock, smoothstep(0.24, 0.46, steep + (close - 0.5) * 0.16));
  if (height < 1.0) base = mix(vec3(0.05, 0.16, 0.24), vec3(0.09, 0.24, 0.32), grain);

  // The real colours, from space. Up close, painted grain stands in for the detail it lacks.
  if (photographed > 0.0) {
    vec3 seen = texture2D(photo, at).rgb;
    float bright = dot(seen, vec3(0.3, 0.59, 0.11));
    seen = mix(vec3(bright), seen, 0.78) * 1.12 + 0.035;
    // Seen from above, a cliff is a few smeared pixels, so it gets rock of the same shade
    seen = mix(seen, rock * (0.35 + bright * 1.1) * mix(vec3(1.0), seen / (bright + 0.05), 0.35), smoothstep(0.3, 0.55, steep) * 0.75);
    seen *= 0.84 + 0.32 * mix(grain, close, 0.35 + 0.4 * fine);
    base = mix(base, seen, photographed);
    trees = mix(trees, smoothstep(0.3, 0.12, bright), photographed);
  }

  // Darker where rain is falling on it
  float soaked = wet * (1.0 - smoothstep(rainTop - 120.0, rainTop + 120.0, height));
  base *= 1.0 - 0.32 * soaked;

  float cover = smoothstep(snowLine - 130.0, snowLine + 130.0, height + (grain - 0.5) * 260.0 + (close - 0.5) * 90.0);
  cover *= smoothstep(0.62, 0.36, steep + (close - 0.5) * 0.2) * (1.0 - 0.35 * trees);
  base = mix(base, vec3(0.93, 0.95, 0.98), cover);

  // Small bumps, so close-ups aren't smooth
  vec2 bump = vec2(fbm(world.xz * 50.0 + 3.0), fbm(world.xz * 50.0 + 11.0)) - 0.47;
  n = normalize(n + vec3(bump.x, 0.0, bump.y) * 0.35 * fine * (1.0 - cover * 0.8));

  vec4 lit = texture2D(light, at);
  float shade = 1.0 - lowCloud * 0.75 * smoothstep(0.42, 0.62, fbm(world.xz * 0.55 - wind * clock * 0.02));
  float direct = max(dot(n, sunDirection), 0.0) * lit.r * (1.0 - cloud * 0.82) * shade;
  float byMoon = max(dot(n, moonDirection), 0.0) * lit.g * moonlight;
  vec3 warm = mix(sunColor, vec3(1.0, 0.97, 0.92), 0.35);
  vec3 total = warm * direct * 1.5
    + ambient * (0.45 + 0.55 * n.y) * (0.35 + 0.65 * open)
    + vec3(0.3, 0.38, 0.55) * byMoon * 0.5
    + vec3(0.75, 0.8, 1.0) * flash * (0.4 + 0.6 * n.y);
  // Your headlamp
  vec3 lamp = walker - world;
  float spread = length(lamp);
  total += vec3(1.0, 0.78, 0.48) * headlamp * exp(-spread * spread * 90.0) * 1.5;

  vec3 color = pow(base, vec3(2.2)) * total;
  color = color / (1.0 + color * 0.35);
  color = pow(color, vec3(1.0 / 2.2));

  vec3 dir = normalize(world - cameraPosition);
  vec3 distant = airColor(normalize(vec3(dir.x, 0.03, dir.z)));
  distant = mix(distant, vec3(dot(distant, vec3(0.3, 0.59, 0.11))), 0.3);
  float thickness = 1.0 - exp(-away * haze * (0.55 + 0.9 * exp(-max(world.y, 0.0) * 1.6)));
  color = mix(color, distant, thickness);
  // The land dissolves before its edge, so there's no cut-off square
  float rim = length(world.xz) / edge;
  color = mix(color, distant, smoothstep(0.6, 0.96, rim));
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 0.0);
}
`;

/** Low cloud and valley fog, drawn as real volumes the peaks can poke through. */
export const cloudFragment = /* glsl */ `
precision highp sampler3D;
varying vec2 at;
uniform sampler2D depth;
uniform sampler3D shape;
uniform mat4 unproject;
uniform vec3 eye, cloudLit, cloudShade, sunDirection, sunColor;
uniform vec2 wind;
uniform float clock, size, base, top, lowCloud, fog, fogTop, flash, clearing;
uniform vec3 focus;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float density(vec3 p) {
  float rim = 1.0 - smoothstep(1.3, 2.4, length(p.xz) / (size * 0.5));
  if (rim <= 0.0) return 0.0;
  vec3 drift = vec3(wind.x, 0.0, wind.y) * clock * 0.028;
  float total = 0.0;
  if (lowCloud > 0.02 && p.y > base && p.y < top) {
    vec3 q = (p - drift) / vec3(3.4, 2.1, 3.4);
    float n = texture(shape, q).r * 0.68 + texture(shape, q * 3.1 + 0.37).r * 0.32;
    float t = (p.y - base) / (top - base);
    float body = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.45, t);
    total += smoothstep(0.78 - lowCloud * 0.36, 0.98 - lowCloud * 0.32, n) * body * 5.5;
  }
  if (fog > 0.01 && p.y < fogTop) {
    vec3 q = (p - drift * 0.35) / vec3(2.6, 1.0, 2.6);
    float n = texture(shape, q).r * 0.7 + texture(shape, q * 2.7).r * 0.3;
    total += fog * smoothstep(0.25, 0.62, n) * smoothstep(fogTop, fogTop * 0.45, p.y) * 5.0;
  }
  return total * rim;
}
void main() {
  float z = texture2D(depth, at).r;
  vec4 far = unproject * vec4(at * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  vec3 ray = far.xyz / far.w - eye;
  float reach = min(length(ray), size * 2.4);
  ray = normalize(ray);
  float low = fog > 0.01 ? 0.0 : base;
  float high = lowCloud > 0.02 ? top : fogTop;
  float a = (low - eye.y) / ray.y, b = (high - eye.y) / ray.y;
  float near = max(min(a, b), 0.0), end = min(max(a, b), reach);
  if (end <= near || (fog <= 0.01 && lowCloud <= 0.02)) { gl_FragColor = vec4(0.0); return; }
  const int STEPS = 28;
  float stride = min((end - near) / float(STEPS), 0.42);
  float t = near + stride * hash(gl_FragCoord.xy);
  float through = 1.0;
  vec3 color = vec3(0.0);
  float toSun = max(dot(ray, sunDirection), 0.0);
  vec3 forward = normalize(focus - eye);
  for (int i = 0; i < STEPS; i++) {
    if (t > end || through < 0.03) break;
    vec3 p = eye + ray * t;
    // Cloud gathers around and beyond the trail, but stays thin in front of it
    float ahead = dot(p - eye, forward) / clearing;
    float open = smoothstep(0.85, 1.7, ahead) * 0.96 + 0.04;
    float d = density(p) * smoothstep(0.5, 2.2, t) * open;
    if (d > 0.01) {
      float shadow = density(p + sunDirection * 0.2);
      float glow = exp(-shadow * 0.32) * (0.75 + 0.6 * pow(toSun, 6.0));
      vec3 c = mix(cloudShade, cloudLit, clamp(glow, 0.0, 1.0)) + sunColor * pow(toSun, 14.0) * 0.28 * glow * smoothstep(-0.05, 0.1, sunDirection.y);
      c += vec3(0.7, 0.78, 1.0) * flash * 0.8;
      float hold = exp(-d * stride);
      color += c * (1.0 - hold) * through;
      through *= hold;
    }
    t += stride;
  }
  // Leave the mountain readable through even the thickest cloud
  float cover = min(1.0 - through, 0.86);
  gl_FragColor = vec4(through < 0.999 ? color / (1.0 - through) : vec3(0.0), cover);
}
`;

export const finishFragment = /* glsl */ `
varying vec2 at;
uniform sampler2D scene, clouds;
uniform vec2 pixel;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec4 c = vec4(0.0);
  // The clouds are drawn small and grainy; this softens them back up
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec4 s = texture2D(clouds, at + vec2(x, y) * pixel);
    c += vec4(s.rgb * s.a, s.a) * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
  }
  // The trail leaves its mark in the alpha, and cloud thins out over it
  vec4 land = texture2D(scene, at);
  c *= 1.0 - 0.75 * land.a;
  vec3 color = land.rgb * (1.0 - c.a) + c.rgb;
  vec2 v = at - 0.5;
  color *= 1.0 - dot(v, v) * 0.35;
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
`;

/** Rain and snow share this. Each flake checks its own height, so it can rain below and snow above. */
export const fallVertex = /* glsl */ `
attribute vec4 seed;
uniform vec3 focus;
uniform vec2 wind, viewport;
uniform float clock, size, ceiling, snowing, meltLine, amount, blend;
varying vec2 corner;
varying float strength;
void main() {
  corner = position.xy;
  float speed = snowing > 0.5 ? 0.13 + 0.09 * seed.w : 1.5 + 0.5 * seed.w;
  vec3 velocity = vec3(wind.x * 0.02, -speed, wind.y * 0.02) * (snowing > 0.5 ? vec3(0.7, 1.0, 0.7) : vec3(1.0));
  vec3 box = vec3(size * 0.82, ceiling, size * 0.82);
  vec3 p = seed.xyz * box + velocity * clock;
  if (snowing > 0.5) p.xz += vec2(sin(clock * 0.9 + seed.w * 40.0), cos(clock * 0.7 + seed.x * 40.0)) * 0.05;
  p = mod(p, box);
  p.xz -= box.xz * 0.5;
  float side = smoothstep(meltLine - 0.12, meltLine + 0.12, p.y);
  strength = snowing > 0.5 ? side : 1.0 - side;
  strength *= step(seed.w * 0.98, amount) * smoothstep(ceiling, ceiling * 0.8, p.y);
  strength *= 1.0 - smoothstep(0.32, 0.41, length(p.xz) / size);
  vec4 view = viewMatrix * vec4(p, 1.0);
  float pixel = -view.z * blend;
  strength *= smoothstep(0.7, 1.8, -view.z);
  if (snowing > 0.5) view.xy += position.xy * max(0.006 + 0.009 * seed.x, pixel * (0.8 + 0.8 * seed.x));
  else {
    vec3 along = normalize((viewMatrix * vec4(velocity, 0.0)).xyz);
    vec2 across = normalize(vec2(-along.y, along.x) + 1e-5);
    view.xyz += along * position.y * 0.11;
    view.xy += across * position.x * max(0.002, pixel * 0.8);
  }
  gl_Position = strength < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
}
`;

export const fallFragment = /* glsl */ `
varying vec2 corner;
varying float strength;
uniform float snowing;
uniform vec3 tint;
void main() {
  float a = snowing > 0.5 ? smoothstep(1.0, 0.25, length(corner)) * 0.85
                          : (1.0 - abs(corner.x)) * smoothstep(-1.0, 1.0, -corner.y) * 0.75;
  gl_FragColor = vec4(tint, a * strength);
}
`;

/** Wind, as streaks that rise and fall with the ridges underneath. */
export const windVertex = /* glsl */ `
attribute vec4 seed;
uniform sampler2D ground;
uniform vec2 wind;
uniform float clock, size, blend, power;
varying float strength;
varying float across;
vec3 path(float s, vec2 way, vec2 start) {
  vec2 p = start + way * s;
  p += vec2(-way.y, way.x) * sin(s * 1.7 + seed.w * 30.0) * 0.06;
  float land = texture2D(ground, p / size + 0.5).g;
  return vec3(p.x, land + 0.05 + 0.34 * seed.y * seed.y + 0.02 * sin(s * 4.0 + seed.w * 9.0), p.y);
}
void main() {
  float speed = length(wind);
  vec2 way = wind / max(speed, 0.01);
  float run = 3.2, tail = 0.35 + 0.05 * speed;
  float life = fract(seed.w * 7.31 + clock * (0.06 + speed * 0.022) / run * 1.6);
  vec2 start = (vec2(seed.x, seed.z) - 0.5) * size * 0.74 - way * run * 0.5;
  float s = life * (run + tail) - tail * (1.0 - position.x);
  vec3 a = path(s, way, start), b = path(s + 0.02, way, start);
  vec4 va = viewMatrix * vec4(a, 1.0), vb = viewMatrix * vec4(b, 1.0);
  vec2 dir = normalize(vb.xy / -vb.z - va.xy / -va.z + 1e-6);
  va.xy += vec2(-dir.y, dir.x) * position.y * -va.z * blend * 1.15;
  across = position.y;
  strength = position.x * sin(life * 3.14159) * power * (0.35 + 0.65 * seed.w);
  strength *= 1.0 - smoothstep(0.3, 0.4, length(a.xz) / size);
  strength *= smoothstep(0.4, 1.4, -va.z);
  gl_Position = projectionMatrix * va;
}
`;

export const windFragment = /* glsl */ `
varying float strength;
varying float across;
uniform vec3 tint;
void main() { gl_FragColor = vec4(tint, strength * (1.0 - across * across) * 0.7); }
`;

/** The trail: a ribbon of steady width on screen, coloured by the weather along it. */
export const trailVertex = /* glsl */ `
attribute vec3 before, after, tint;
attribute float side, along;
uniform vec2 viewport;
uniform float width, lift;
varying float vSide, vAlong;
varying vec3 vTint;
void main() {
  vSide = side; vAlong = along; vTint = tint;
  mat4 m = projectionMatrix * viewMatrix;
  vec4 p = m * vec4(position, 1.0), a = m * vec4(before, 1.0), b = m * vec4(after, 1.0);
  vec2 way = (b.xy / b.w - a.xy / a.w) * viewport;
  way = length(way) > 1e-4 ? normalize(way) : vec2(1.0, 0.0);
  p.xy += vec2(-way.y, way.x) * side * width / viewport * p.w * 2.0;
  p.z -= lift * p.w;
  gl_Position = p;
}
`;

export const trailFragment = /* glsl */ `
varying float vSide, vAlong;
varying vec3 vTint;
uniform float drawn, clock, hidden, walked, length_, glow;
void main() {
  if (vAlong > drawn) discard;
  float edge = abs(vSide);
  float core = smoothstep(0.62, 0.38, edge);
  float km = vAlong * length_;
  // Light runs up the trail to show which way it goes
  float pulse = exp(-pow((fract(km * 0.35 - clock * 0.22) - 0.5) * 9.0, 2.0));
  float tip = exp(-pow((drawn - vAlong) * length_ * 9.0, 2.0)) * step(drawn, 0.999);
  vec3 color = mix(vTint, vec3(1.0), clamp(pulse * 0.4 + tip, 0.0, 1.0));
  if (hidden > 0.5) {
    // The part behind a mountain shows as faint dashes
    if (fract(km * 11.0) > 0.5) discard;
    gl_FragColor = vec4(color, core * 0.3);
    return;
  }
  float halo = smoothstep(1.0, 0.3, edge) * (0.3 + 0.3 * glow + tip * 0.4);
  vec3 lit = mix(vec3(0.03, 0.06, 0.09), color, core);
  gl_FragColor = vec4(mix(color * 0.6, lit, max(core, 1.0 - glow)), max(core, halo) * mix(0.72, 1.0, step(vAlong, walked)));
}
`;

export const walkerVertex = /* glsl */ `
varying vec2 corner;
uniform vec3 walker;
uniform vec2 viewport;
void main() {
  corner = position.xy;
  vec4 p = projectionMatrix * viewMatrix * vec4(walker, 1.0);
  p.xy += position.xy * 30.0 / viewport * p.w * 2.0;
  p.z -= 0.004 * p.w;
  gl_Position = p;
}
`;

export const walkerFragment = /* glsl */ `
varying vec2 corner;
uniform float clock, headlamp;
void main() {
  float r = length(corner);
  float beat = fract(clock * 0.5);
  float ring = smoothstep(0.07, 0.0, abs(r - 0.3 - beat * 0.65)) * (1.0 - beat) * 0.8;
  float body = smoothstep(0.27, 0.23, r);
  float rim = smoothstep(0.36, 0.32, r) - body;
  float glow = exp(-r * 3.4) * headlamp * 0.8 * smoothstep(1.0, 0.6, r);
  vec3 color = mix(vec3(1.0, 0.79, 0.44), vec3(1.0), body);
  color = mix(color, vec3(0.04, 0.08, 0.12), rim);
  gl_FragColor = vec4(color, max(max(ring, glow), max(body, rim * 0.9)));
}
`;
