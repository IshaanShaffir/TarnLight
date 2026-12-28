export const vertexShader = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

export const fragmentShader = `
precision highp float;

uniform vec2 resolution;
uniform float clock, travel, base, lift;
uniform vec2 look;
uniform vec3 zenith, middle, horizon, ground, cloudLit, cloudShade;
uniform vec2 sun, moon;
uniform sampler2D skyline;
uniform float real, focus, grand;
uniform float phase, daylight, stars, cloud, drift, rain, snow, fog, frost, flash;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amp * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    amp *= 0.5;
  }
  return sum;
}
float ridge(float x, float seed) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) {
    float i0 = floor(x), f = fract(x);
    float n = mix(hash(i0 + seed), hash(i0 + 1.0 + seed), f * f * (3.0 - 2.0 * f));
    sum += amp * n;
    x = x * 2.07 + 3.1;
    amp *= 0.48;
  }
  return sum;
}

// Heights along a real ridge: 16 bits split over two channels, blended by hand
float outline(float x, float layer) {
  float at = clamp((x / 5.2 + 0.5) * 1023.0, 0.0, 1022.0);
  float row = (layer + 0.5) / 4.0;
  vec4 a = texture2D(skyline, vec2((floor(at) + 0.5) / 1024.0, row));
  vec4 b = texture2D(skyline, vec2((floor(at) + 1.5) / 1024.0, row));
  vec2 bits = vec2(255.0 * 256.0, 255.0) / 65535.0;
  return mix(dot(a.rg, bits), dot(b.rg, bits), fract(at)) * 1.5 - 0.5;
}

float rainLayer(vec2 p, float scale, float speed, float seed) {
  p.x += p.y * (0.05 - drift * 0.22);
  p *= vec2(scale, scale * 0.09);
  float column = floor(p.x);
  float y = p.y + clock * speed + hash(column + seed) * 31.0;
  float drop = hash(vec2(column, floor(y)) + seed);
  float streak = smoothstep(0.0, 0.5, fract(y)) * smoothstep(1.0, 0.92, fract(y));
  float across = 1.0 - abs(fract(p.x) - 0.5) * 2.0;
  return streak * smoothstep(0.55, 1.0, across) * step(1.0 - rain * 0.6, drop);
}

float snowLayer(vec2 p, float scale, float speed, float seed) {
  p.y += clock * speed;
  p.x += sin(clock * 0.4 + seed + p.y * 3.0) * 0.03 - clock * drift * speed * 0.9;
  p *= scale;
  vec2 cell = floor(p);
  float r = hash(cell + seed);
  vec2 centre = vec2(0.25 + 0.5 * r, 0.25 + 0.5 * hash(cell + seed + 9.0));
  float size = 0.06 + 0.1 * hash(cell + seed + 4.0);
  return smoothstep(size, size * 0.3, length(fract(p) - centre)) * step(1.0 - snow * 0.75, r);
}

// On tall, narrow screens the text is on the left, so the sun and moon keep to the
// right and sit higher once they are up, beside the temperature.
vec2 inView(vec2 body, float aspect) {
  if (aspect > 0.72) return body;
  return vec2(0.78 + (body.x - 0.53) * 0.35, body.y * 0.5 + 0.27 * smoothstep(0.0, 0.16, body.y));
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  // Scrolling tilts the camera down, so the land rises
  uv.y -= lift;
  float aspect = resolution.x / resolution.y;
  float up = (uv.y - base) / (1.0 - base);
  // Work in units of sky height so the scene keeps its proportions on any screen.
  vec2 scene = vec2(uv.x * aspect / (1.0 - base), up);
  vec2 sunSeen = inView(sun, aspect);
  vec2 sunAt = vec2(sunSeen.x * aspect / (1.0 - base), sunSeen.y);
  vec2 moonSeen = inView(moon, aspect);
  vec2 moonAt = vec2(moonSeen.x * aspect / (1.0 - base), moonSeen.y);

  vec3 color = mix(horizon, middle, smoothstep(0.0, 0.42, up));
  color = mix(color, zenith, smoothstep(0.3, 1.0, up));

  // Stars
  if (stars > 0.01 && up > 0.0) {
    vec2 grid = scene * 46.0;
    vec2 cell = floor(grid);
    float r = hash(cell);
    vec2 offset = vec2(hash(cell + 3.0), hash(cell + 7.0)) * 0.7 + 0.15;
    float size = 0.03 + 0.07 * hash(cell + 11.0);
    float glow = smoothstep(size, 0.0, length(fract(grid) - offset)) * step(0.78, r);
    color += glow * stars * (0.55 + 0.45 * sin(clock * (0.6 + r) + r * 80.0)) * smoothstep(0.02, 0.35, up);
  }

  // Now and then, a shooting star
  float turn = floor(clock / 11.0);
  float burn = fract(clock / 11.0) * 11.0;
  if (stars > 0.5 && burn < 0.9 && up > 0.0) {
    vec2 from = vec2((0.35 + 0.55 * hash(turn)) * aspect / (1.0 - base), 0.6 + 0.35 * hash(turn + 5.0));
    vec2 way = normalize(vec2(hash(turn + 9.0) - 0.5, -0.32));
    vec2 rel = scene - from;
    float along = dot(rel, way) - burn * 0.75;
    float off = abs(dot(rel, vec2(-way.y, way.x)));
    color += smoothstep(-0.26, 0.0, along) * step(along, 0.0) * smoothstep(0.0035, 0.0, off)
           * smoothstep(0.9, 0.3, burn) * stars;
  }

  // Clouds, on a flat layer that recedes to the horizon
  float veil = 0.0;
  vec3 cloudColor = cloudShade;
  if (up > 0.0) {
    float depth = 1.0 / (up + 0.32);
    vec2 q = vec2((scene.x - 0.5 * aspect + look.x * 0.03) * depth * 0.9 + travel, depth * 2.1 + clock * 0.004);
    float shape = fbm(q * 1.35);
    float edge = mix(0.74, 0.2, cloud);
    veil = smoothstep(edge, edge + 0.3, shape) * smoothstep(0.02, 0.12, cloud);
    vec2 toSun = normalize(sunAt - scene + 0.0001) * vec2(1.0, -1.0);
    float relief = shape - fbm(q * 1.35 + toSun * 0.16);
    float light = clamp(0.42 + relief * 2.6 + (1.0 - veil) * 0.25, 0.0, 1.0);
    cloudColor = mix(cloudShade, cloudLit, light) + flash * vec3(0.55, 0.6, 0.75) * shape;
    veil *= smoothstep(0.0, 0.16, up);
    // A visible sun burns through thin cloud in front of it
    veil *= 1.0 - 0.75 * exp(-length(scene - sunAt) * 7.0) * smoothstep(-0.05, 0.05, sun.y) * (1.0 - smoothstep(0.6, 1.0, cloud));
  }

  // Moon, with its true phase
  vec2 m = (scene - moonAt) / 0.042;
  float moonUp = smoothstep(-0.05, 0.05, moon.y) * mix(1.0, 0.25, daylight);
  float limb = smoothstep(1.0, 0.94, length(m));
  if (limb > 0.0) {
    float terminator = cos(phase * 6.28318) * sqrt(max(0.0, 1.0 - m.y * m.y));
    float lit = phase < 0.5 ? smoothstep(-0.06, 0.06, m.x - terminator)
                            : smoothstep(-0.06, 0.06, -terminator - m.x);
    vec3 face = vec3(0.95, 0.94, 0.88) * (0.82 + 0.18 * fbm(m * 2.2 + 5.0));
    color = mix(color, face, limb * (0.04 + 0.96 * lit) * moonUp);
  }
  color += vec3(0.5, 0.58, 0.75) * exp(-length(m) * 0.5) * 0.28 * moonUp
         * (1.0 - daylight) * (0.5 - 0.5 * cos(phase * 6.28318));

  // Sun
  float away = length(scene - sunAt);
  float sunUp = smoothstep(-0.16, 0.02, sun.y);
  vec3 sunColor = mix(vec3(1.0, 0.5, 0.24), vec3(1.0, 0.93, 0.8), smoothstep(0.0, 0.35, sun.y));
  float clearness = 1.0 - cloud * 0.72;
  // Screened, not added: adding clips to white and leaves the disc darker than its glow
  color = 1.0 - (1.0 - min(color, 1.0)) * (1.0 - sunColor * exp(-away * 3.0) * 0.42 * sunUp * clearness);
  color = mix(color, sunColor, min(exp(-away * 10.0) * 1.1, 0.9) * sunUp * clearness);
  vec3 core = mix(sunColor, vec3(1.0, 0.98, 0.92), 0.6 + 0.35 * smoothstep(0.0, 0.4, sun.y));
  color = mix(color, core, smoothstep(0.044, 0.034, away) * sunUp * (1.0 - smoothstep(0.75, 1.0, cloud)));

  color = mix(color, cloudColor, veil * 0.94);
  color = 1.0 - (1.0 - min(color, 1.0)) * (1.0 - sunColor * exp(-away * 5.0) * 0.42 * sunUp * veil * (1.0 - cloud * 0.8));

  // Mountains, paler with distance
  float px = 1.5 / resolution.y;
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    float x = (scene.x + look.x * (0.012 + n * 0.022)) * (1.1 + n * 0.35) + n * 17.0;
    float tilt = look.y * n * 0.006 - lift * n * 0.12;
    float height = 0.0;
    if (real < 1.0) height = base + tilt + (0.12 - n * 0.055) + (ridge(x * (2.2 - n * 0.35), n * 31.0) - 0.48) * (0.2 - n * 0.032);
    if (real > 0.0) {
      float along = scene.x + look.x * (0.012 + n * 0.022) - focus;
      // A little roughness, finer than the map knows about
      float rough = (noise(vec2(along * 60.0, n * 31.0)) - 0.5) * 0.006;
      height = mix(height, base - 0.03 + tilt + (outline(along / grand, n) * grand + rough) * (1.0 - base), real);
    }
    vec3 rock = mix(mix(horizon, middle, 0.45) * 0.72, ground, 0.3 + n * 0.233);
    // Snow lies thickest along the ridges and breaks up into gullies below them
    float snowline = height - 0.012 - 0.07 * fbm(vec2(x * 11.0, uv.y * 9.0 + n));
    float cap = smoothstep(-0.006, 0.012, uv.y - snowline);
    rock = mix(rock, mix(rock, vec3(0.86, 0.9, 0.96) * (0.25 + 0.75 * daylight), 0.72), cap * frost * (1.0 - n * 0.3));
    rock = mix(rock, horizon, fog * (0.75 - n * 0.24));
    color = mix(color, rock, smoothstep(height + px, height - px, uv.y));
  }
  color = mix(color, ground, smoothstep(base * 0.62, 0.0, uv.y));

  // Weather in front of everything
  if (fog > 0.01) {
    float bank = fbm(vec2(scene.x * 1.4 + clock * 0.02, up * 3.0));
    color = mix(color, mix(horizon, middle, 0.35), fog * smoothstep(1.0, 0.0, abs(up - 0.05) * 1.3) * (0.35 + 0.6 * bank) * smoothstep(base * 0.55, base, uv.y));
  }
  float air = smoothstep(0.0, base * 0.9, uv.y);
  if (rain > 0.01) {
    float drops = rainLayer(scene, 70.0, 6.5, 1.0) * 0.5 + rainLayer(scene, 110.0, 8.0, 5.0) * 0.32 + rainLayer(scene, 170.0, 10.0, 9.0) * 0.2;
    color += mix(vec3(0.32, 0.4, 0.55), vec3(0.62, 0.7, 0.8), daylight) * drops * 0.62 * air;
  }
  if (snow > 0.01) {
    float flakes = snowLayer(scene, 9.0, 0.11, 1.0) + snowLayer(scene, 16.0, 0.085, 5.0) * 0.8 + snowLayer(scene, 28.0, 0.06, 9.0) * 0.6;
    color = mix(color, vec3(0.93, 0.95, 1.0), min(flakes, 1.0) * mix(0.55, 0.85, daylight) * air);
  }

  // Dither, so the long gradients don't band
  color += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(color, 1.0);
}
`;
