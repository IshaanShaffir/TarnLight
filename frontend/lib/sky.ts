/**
 * Works out what the sky looks like at a place and time: where the sun and moon
 * are, and which colours the air, clouds and ground take on.
 */
import { condition, type Kind } from "./weather.ts";

export type Rgb = [number, number, number];

const RAD = Math.PI / 180;
const TILT = 23.4397 * RAD;

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const smoothstep = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const hex = (value: string): Rgb => [
  Number.parseInt(value.slice(1, 3), 16) / 255,
  Number.parseInt(value.slice(3, 5), 16) / 255,
  Number.parseInt(value.slice(5, 7), 16) / 255,
];
export const css = (c: Rgb) =>
  `rgb(${c.map((v) => Math.round(clamp(v) * 255)).join(" ")})`;

/** Altitude in degrees; hour angle in degrees, 0 when due south/north, negative before. */
export interface Body {
  altitude: number;
  hourAngle: number;
  /** Unit vector pointing at it: east, up, south. */
  direction: [number, number, number];
}

const daysSinceJ2000 = (epoch: number) => epoch / 86400 - 10957.5;

function sunLongitude(d: number) {
  const anomaly = RAD * (357.5291 + 0.98560028 * d);
  return (
    anomaly +
    RAD * (1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) +
    RAD * 102.9372 +
    Math.PI
  );
}

function moonCoordinates(d: number) {
  return {
    longitude:
      RAD * (218.316 + 13.176396 * d) +
      RAD * 6.289 * Math.sin(RAD * (134.963 + 13.064993 * d)),
    latitude: RAD * 5.128 * Math.sin(RAD * (93.272 + 13.22935 * d)),
  };
}

function locate(
  d: number,
  longitude: number,
  latitude: number,
  lat: number,
  lon: number,
): Body {
  const declination = Math.asin(
    Math.sin(latitude) * Math.cos(TILT) +
      Math.cos(latitude) * Math.sin(TILT) * Math.sin(longitude),
  );
  const ascension = Math.atan2(
    Math.sin(longitude) * Math.cos(TILT) - Math.tan(latitude) * Math.sin(TILT),
    Math.cos(longitude),
  );
  const hour = RAD * (280.16 + 360.9856235 * d + lon) - ascension;
  const phi = lat * RAD;
  const up =
    Math.sin(phi) * Math.sin(declination) +
    Math.cos(phi) * Math.cos(declination) * Math.cos(hour);
  const south =
    Math.sin(phi) * Math.cos(declination) * Math.cos(hour) -
    Math.cos(phi) * Math.sin(declination);
  return {
    altitude: Math.asin(up) / RAD,
    hourAngle: Math.atan2(Math.sin(hour), Math.cos(hour)) / RAD,
    direction: [-Math.cos(declination) * Math.sin(hour), up, south],
  };
}

export function sunPosition(epoch: number, lat: number, lon: number): Body {
  const d = daysSinceJ2000(epoch);
  return locate(d, sunLongitude(d), 0, lat, lon);
}

export function moonPosition(epoch: number, lat: number, lon: number): Body {
  const d = daysSinceJ2000(epoch);
  const moon = moonCoordinates(d);
  return locate(d, moon.longitude, moon.latitude, lat, lon);
}

/** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
export function moonPhase(epoch: number): number {
  const d = daysSinceJ2000(epoch);
  const turn = (moonCoordinates(d).longitude - sunLongitude(d)) / (2 * Math.PI);
  return turn - Math.floor(turn);
}

/** Clear-sky colours by sun altitude: [degrees, zenith, middle, horizon]. */
const AIR: [number, Rgb, Rgb, Rgb][] = [
  [-18, hex("#04060d"), hex("#090f1f"), hex("#152039")],
  [-10, hex("#0a1130"), hex("#18214c"), hex("#3b3a68")],
  [-4, hex("#142350"), hex("#43407a"), hex("#c96f62")],
  [0, hex("#1d3a72"), hex("#6d5c88"), hex("#f0935c")],
  [6, hex("#1f4f8f"), hex("#4a7cab"), hex("#eec18c")],
  [20, hex("#13509a"), hex("#3275b4"), hex("#a3cce4")],
  [60, hex("#0b4590"), hex("#2a6fb2"), hex("#8dc3e8")],
];

function airAt(altitude: number): [Rgb, Rgb, Rgb] {
  const next = AIR.findIndex(([a]) => a >= altitude);
  if (next === 0) return [AIR[0][1], AIR[0][2], AIR[0][3]];
  if (next === -1) {
    const last = AIR[AIR.length - 1];
    return [last[1], last[2], last[3]];
  }
  const a = AIR[next - 1];
  const b = AIR[next];
  const t = (altitude - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
}

export interface SkyInput {
  epoch: number;
  latitude: number;
  longitude: number;
  /** Percent. */
  cloud: number;
  code: number;
  windSpeed: number;
  windDirection: number;
  temperature: number;
}

export interface SkyState {
  zenith: Rgb;
  middle: Rgb;
  horizon: Rgb;
  ground: Rgb;
  cloudLit: Rgb;
  cloudShade: Rgb;
  /** Screen position: x across the width, y from horizon (0) to zenith (1). */
  sun: [number, number];
  moon: [number, number];
  phase: number;
  daylight: number;
  stars: number;
  cloud: number;
  drift: number;
  rain: number;
  snow: number;
  fog: number;
  frost: number;
  storm: number;
}

/** Heavier codes within a kind draw denser rain or snow. */
function intensity(code: number, kind: Kind): number {
  if (kind === "drizzle") return 0.25;
  if ([65, 67, 75, 82, 86, 95, 96, 99].includes(code)) return 1;
  if ([63, 73, 81].includes(code)) return 0.7;
  return 0.45;
}

function screenPosition(body: Body, latitude: number): [number, number] {
  // North of the equator the sun crosses left to right (facing south); south of it, right to left.
  const direction = latitude < 0 ? -1 : 1;
  return [
    0.53 + direction * (body.hourAngle / 90) * 0.2,
    // Stops short of the top, so a high sun stays clear of the search box.
    Math.sin(body.altitude * RAD) * 0.8,
  ];
}

export function skyAt(input: SkyInput): SkyState {
  const { epoch, latitude, longitude, code } = input;
  const { kind } = condition(code);
  const sun = sunPosition(epoch, latitude, longitude);
  const moon = moonPosition(epoch, latitude, longitude);

  const wet = kind === "rain" || kind === "snow" || kind === "thunder";
  const cloud = Math.max(
    input.cloud / 100,
    wet ? 0.85 : kind === "drizzle" ? 0.7 : 0,
  );
  const daylight = smoothstep(-8, 8, sun.altitude);
  const twilight = Math.exp(-(((sun.altitude - 1) / 5) ** 2));

  const [zenith, middle, horizon] = airAt(sun.altitude);
  const grey = (night: string, day: string) =>
    mix(hex(night), hex(day), daylight);
  const dullness = cloud ** 2 * (wet ? 0.92 : 0.78);
  const gloom = kind === "thunder" ? 0.55 : wet ? 0.8 : 1;
  const dull = (air: Rgb, overcast: Rgb): Rgb => {
    const c = mix(air, overcast, dullness);
    return mix([0, 0, 0], c, 1 - (1 - gloom) * daylight);
  };

  const cloudLit = mix(
    mix(grey("#2b3448", "#b4c3d1"), hex("#dd9272"), twilight * 0.75),
    hex("#6d7a88"),
    daylight * (1 - gloom),
  );
  const cloudShade = mix(
    mix(grey("#10151f", "#64788c"), hex("#54456a"), twilight * 0.6),
    hex("#303a46"),
    daylight * (1 - gloom),
  );

  const amount = intensity(code, kind);
  return {
    zenith: dull(zenith, grey("#0a0e16", "#4b5a69")),
    middle: dull(middle, grey("#10151f", "#5b6b7a")),
    horizon: dull(horizon, grey("#1b222e", "#9aa7b2")),
    ground: mix(
      mix(hex("#070a12"), hex("#0d1f29"), daylight),
      hex("#1c1520"),
      twilight * 0.5 * (1 - cloud * 0.6),
    ),
    cloudLit,
    cloudShade,
    sun: screenPosition(sun, latitude),
    moon: screenPosition(moon, latitude),
    phase: moonPhase(epoch),
    daylight,
    stars: (1 - smoothstep(-14, -4, sun.altitude)) * (1 - cloud * 0.9),
    cloud,
    // Wind direction is where it blows from, so a westerly (270°) pushes clouds rightwards.
    drift:
      -Math.sin(input.windDirection * RAD) *
      clamp(input.windSpeed / 15, 0, 1.6),
    rain:
      kind === "rain" || kind === "drizzle" || kind === "thunder" ? amount : 0,
    snow: kind === "snow" ? amount : 0,
    fog: kind === "fog" ? 1 : 0,
    frost: 1 - smoothstep(-3, 4, input.temperature),
    storm: kind === "thunder" ? 1 : 0,
  };
}

const PHASES = [
  "New moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent",
];
/** The four named moments last about a day each; the rest is waxing or waning. */
export function phaseName(phase: number) {
  const quarters = phase * 4;
  const nearest = Math.round(quarters);
  return Math.abs(quarters - nearest) < 0.14
    ? PHASES[(nearest * 2) % 8]
    : PHASES[Math.floor(quarters) * 2 + 1];
}

/** The same sky as a flat gradient, for thumbnails and as a no-WebGL fallback. */
export function skyGradient(sky: SkyState): string {
  const veil = sky.cloud * 0.35;
  const stops = [sky.zenith, sky.middle, sky.horizon].map((c) =>
    css(mix(c, sky.cloudShade, veil)),
  );
  return `linear-gradient(${stops[0]}, ${stops[1]} 55%, ${stops[2]})`;
}
