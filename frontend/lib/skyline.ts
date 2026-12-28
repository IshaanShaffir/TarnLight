/** Real mountain skylines: what the horizon looks like from a spot on the ground. */
import { heightAt, loadTerrain, type Terrain, toLocal } from "./terrain.ts";

/** Points along each ridge. */
export const SAMPLES = 1024;
/** Ridges at different distances, furthest first. */
export const LAYERS = 4;
/** How far a skyline reaches either side of its summit, in heights of sky. */
export const REACH = 2.6;

/**
 * Each layer in turn, as fractions of the sky's height above eye level. Heights are
 * packed into 16 bits, covering -0.5 to 1.
 */
export type Skyline = Uint16Array;
export const pack = (height: number) =>
  Math.round(((Math.min(1, Math.max(-0.5, height)) + 0.5) / 1.5) * 65535);
export const unpack = (value: number) => (value / 65535) * 1.5 - 0.5;

export interface Spot {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS = 6_371_000;
/** How tall the main summit stands in the sky. */
const TALL = 0.42;

interface Land {
  near: Terrain;
  far: Terrain;
}
const ground = ({ near, far }: Land, x: number, z: number) =>
  heightAt(
    Math.max(Math.abs(x), Math.abs(z)) < near.size * 0.48 ? near : far,
    x,
    z,
  );

type Point = [x: number, z: number];

/** How steeply you look up from one point to another, or null if something's in the way. */
function slopeTo(land: Land, from: Point, to: Point, clear = true) {
  const eye = ground(land, ...from) + 30;
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const far = Math.hypot(dx, dz);
  const slope = (ground(land, ...to) - eye) / far;
  for (let i = 1; clear && i < 40; i++) {
    const t = i / 42;
    const h = ground(land, from[0] + dx * t, from[1] + dz * t);
    if ((h - eye) / (far * t) > slope + 0.01) return null;
  }
  return slope;
}

const around = (centre: Point, radius: number, count: number): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * 2 * Math.PI;
    return [centre[0] + Math.sin(a) * radius, centre[1] - Math.cos(a) * radius];
  });

/** Uphill from here until there's no more up. */
function climb(land: Land, from: Point): Point {
  let at = from;
  for (let i = 0; i < 30; i++) {
    let next = at;
    for (const p of around(at, 160, 8))
      if (ground(land, ...p) > ground(land, ...next)) next = p;
    if (next === at) break;
    at = next;
  }
  return at;
}

/** Somewhere to stand and something to look at. */
function chooseView(land: Land): { from: Point; to: Point } {
  const home: Point = [0, 0];
  const here = ground(land, 0, 0);
  const rings = [1500, 3000, 4500].flatMap((r) => around(home, r, 16));
  const higher = rings.filter((p) => ground(land, ...p) > here).length;
  let best = { from: home, to: [0, -5000] as Point, score: -Infinity };
  const consider = (from: Point, to: Point) => {
    const slope = slopeTo(land, from, to);
    if (slope === null) return;
    // A high mountain further off beats a steep hill close by
    const rise = Math.max(0, ground(land, ...to) - ground(land, ...from));
    const score = slope * rise;
    if (score > best.score) best = { from, to, score };
  };
  // On a peak, step back and look at it. Anywhere else, look up at what's around.
  if (higher < rings.length * 0.2)
    for (const r of [4000, 6500, 9000])
      for (const from of around(home, r, 24)) consider(from, home);
  else
    for (let r = 1500; r < 16_000; r *= 1.12)
      for (const to of around(home, r, 48)) consider(home, climb(land, to));
  return best;
}

export function drawSkyline(land: Land, from: Point, to: Point): Skyline {
  const eye = ground(land, ...from) + 30;
  const bearing = Math.atan2(to[0] - from[0], -(to[1] - from[1]));
  const away = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const slope = Math.max(0.01, slopeTo(land, from, to, false) ?? 0);
  // Zoomed so the summit fills its share of the sky, but plains stay plains
  const zoom = Math.min(4.5, Math.max(0.7, TALL / slope));
  const edge = land.far.size * 0.49;
  const skyline = new Uint16Array(SAMPLES * LAYERS);
  for (let i = 0; i < SAMPLES; i++) {
    const angle = bearing + ((i / (SAMPLES - 1)) * 2 - 1) * (REACH / zoom);
    const [sin, cos] = [Math.sin(angle), -Math.cos(angle)];
    const tallest = new Array<number>(LAYERS).fill(-1);
    for (let d = 150; d < edge * 1.3; d *= 1.009) {
      const x = from[0] + sin * d;
      const z = from[1] + cos * d;
      if (Math.max(Math.abs(x), Math.abs(z)) > edge) break;
      // The ground curves away from you
      const drop = (d * d) / (2 * EARTH_RADIUS);
      const up = ((ground(land, x, z) - drop - eye) / d) * zoom;
      const layer =
        d < away * 0.45 ? 3 : d < away * 1.35 ? 2 : d < away * 2.6 ? 1 : 0;
      if (up > tallest[layer]) tallest[layer] = up;
    }
    for (let l = 0; l < LAYERS; l++) {
      // Walls close by would shut out the sky, so they're held down a little
      const over = Math.max(0, tallest[l] - TALL * 1.1);
      skyline[l * SAMPLES + i] = pack(tallest[l] - over * 0.7);
    }
  }
  return skyline;
}

/** The view from a place, or towards it if it's a summit. */
export async function skylineFrom(
  centre: Spot,
  signal?: AbortSignal,
  view?: { from: Spot; to: Spot },
): Promise<Skyline> {
  const [near, far] = await Promise.all([
    loadTerrain(centre, 22_000, 640, signal),
    loadTerrain(centre, 90_000, 512, signal),
  ]);
  const land = { near, far };
  const local = (p: Spot) => toLocal(p.latitude, p.longitude, centre);
  const { from, to } = view
    ? { from: local(view.from), to: local(view.to) }
    : chooseView(land);
  return drawSkyline(land, from, to);
}
