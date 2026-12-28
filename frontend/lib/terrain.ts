/**
 * Ground heights for a square anywhere on Earth, from the open Terrain Tiles
 * dataset (https://registry.opendata.aws/terrain-tiles/).
 */

const TILE = 256;
const EARTH = 40_075_017;
const RAD = Math.PI / 180;

export interface Terrain {
  latitude: number;
  longitude: number;
  /** Length of a side, in metres. */
  size: number;
  /** Samples along a side. */
  grid: number;
  /** Metres above sea level, row by row from the north-west corner. */
  heights: Float32Array;
  lowest: number;
  highest: number;
}

/** Metres east and south of a centre point. Close enough over a few dozen kilometres. */
export function toLocal(
  latitude: number,
  longitude: number,
  centre: { latitude: number; longitude: number },
): [number, number] {
  return [
    (longitude - centre.longitude) *
      (EARTH / 360) *
      Math.cos(centre.latitude * RAD),
    (centre.latitude - latitude) * (EARTH / 360),
  ];
}

/** Position on the world map in pixels at a zoom level. */
function toPixel(latitude: number, longitude: number, zoom: number) {
  const world = TILE * 2 ** zoom;
  return [
    ((longitude + 180) / 360) * world,
    ((1 - Math.asinh(Math.tan(latitude * RAD)) / Math.PI) / 2) * world,
  ];
}

/** The map tiles covering a square, at the coarsest zoom with enough detail. */
function coverage(
  { latitude, longitude }: { latitude: number; longitude: number },
  size: number,
  detail: number,
  deepest: number,
) {
  const perPixel = (EARTH * Math.cos(latitude * RAD)) / TILE;
  const zoom = Math.min(
    deepest,
    Math.max(1, Math.ceil(Math.log2(perPixel / (size / detail)) - 0.05)),
  );
  const half = size / 2;
  const north = latitude + half / (EARTH / 360);
  const south = latitude - half / (EARTH / 360);
  const span = half / ((EARTH / 360) * Math.cos(latitude * RAD));
  const [left, top] = toPixel(north, longitude - span, zoom);
  const [right, bottom] = toPixel(south, longitude + span, zoom);
  const x0 = Math.floor((left - 1) / TILE);
  const y0 = Math.floor((top - 1) / TILE);
  const columns = Math.floor((right + 1) / TILE) - x0 + 1;
  const rows = Math.floor((bottom + 1) / TILE) - y0 + 1;
  const across = 2 ** zoom;
  const tiles = Array.from({ length: columns * rows }, (_, i) => ({
    x: (((x0 + (i % columns)) % across) + across) % across,
    y: y0 + Math.floor(i / columns),
  }));
  return {
    zoom,
    north,
    south,
    left,
    right,
    top,
    bottom,
    x0,
    y0,
    columns,
    rows,
    tiles,
  };
}

/**
 * What the ground looks like from space: Sentinel-2 cloudless by EOX, 2016 edition.
 * Null if it can't be had, since the mountain still works without it.
 */
export async function loadImagery(
  centre: { latitude: number; longitude: number },
  size: number,
  pixels: number,
  signal?: AbortSignal,
): Promise<HTMLCanvasElement | null> {
  const { zoom, left, right, top, bottom, x0, y0, columns, tiles } = coverage(
    centre,
    size,
    pixels * 0.6,
    14,
  );
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = pixels;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const scale = pixels / (right - left);
  const stretch = pixels / (bottom - top);
  try {
    await Promise.all(
      tiles.map(async ({ x, y }, i) => {
        const response = await fetch(
          `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${zoom}/${y}/${x}.jpg`,
          { signal },
        );
        if (!response.ok) throw new Error(`Imagery ${response.status}`);
        const tile = await createImageBitmap(await response.blob());
        context.drawImage(
          tile,
          ((x0 + (i % columns)) * TILE - left) * scale,
          ((y0 + Math.floor(i / columns)) * TILE - top) * stretch,
          // A hair over, so no seams show between tiles
          TILE * scale + 0.6,
          TILE * stretch + 0.6,
        );
      }),
    );
  } catch {
    signal?.throwIfAborted();
    return null;
  }
  return canvas;
}

async function loadTile(
  zoom: number,
  x: number,
  y: number,
  signal?: AbortSignal,
) {
  const response = await fetch(
    `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png`,
    { signal },
  );
  if (!response.ok) throw new Error(`Terrain tile ${response.status}`);
  // Heights are packed into the colours, so the browser mustn't adjust them.
  const bitmap = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: "none",
    premultiplyAlpha: "none",
  });
  const canvas = document.createElement("canvas");
  canvas.width = TILE;
  canvas.height = TILE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas");
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, TILE, TILE).data;
}

export async function loadTerrain(
  centre: { latitude: number; longitude: number },
  size: number,
  grid: number,
  signal?: AbortSignal,
): Promise<Terrain> {
  const { latitude, longitude } = centre;
  const { zoom, north, south, left, right, x0, y0, columns, rows, tiles } =
    coverage(centre, size, 560, 15);
  const images = await Promise.all(
    tiles.map(({ x, y }) => loadTile(zoom, x, y, signal)),
  );

  const width = columns * TILE;
  const raw = new Float32Array(width * rows * TILE);
  images.forEach((data, t) => {
    const ox = (t % columns) * TILE;
    const oy = Math.floor(t / columns) * TILE;
    for (let i = 0; i < TILE * TILE; i++)
      raw[(oy + Math.floor(i / TILE)) * width + ox + (i % TILE)] =
        data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768;
  });

  const heights = new Float32Array(grid * grid);
  let lowest = Infinity;
  let highest = -Infinity;
  for (let row = 0; row < grid; row++) {
    const lat = north + ((south - north) * (row + 0.5)) / grid;
    const py = toPixel(lat, longitude, zoom)[1] - y0 * TILE - 0.5;
    const iy = Math.floor(py);
    for (let column = 0; column < grid; column++) {
      const px =
        left + ((right - left) * (column + 0.5)) / grid - x0 * TILE - 0.5;
      const ix = Math.floor(px);
      const h = bicubic(raw, width, ix, iy, px - ix, py - iy);
      heights[row * grid + column] = h;
      if (h < lowest) lowest = h;
      if (h > highest) highest = h;
    }
  }
  return { latitude, longitude, size, grid, heights, lowest, highest };
}

/** Smooth interpolation, so magnified terrain has no visible facets. */
function bicubic(
  data: Float32Array,
  width: number,
  ix: number,
  iy: number,
  fx: number,
  fy: number,
) {
  const last = data.length / width - 1;
  const curve = (a: number, b: number, c: number, d: number, t: number) =>
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const row = (y: number) => {
    const o = Math.min(last, Math.max(0, y)) * width;
    const at = (x: number) => data[o + Math.min(width - 1, Math.max(0, x))];
    return curve(at(ix - 1), at(ix), at(ix + 1), at(ix + 2), fx);
  };
  return curve(row(iy - 1), row(iy), row(iy + 1), row(iy + 2), fy);
}

/** Height at a point given in metres east and south of the centre. */
export function heightAt(terrain: Terrain, x: number, z: number): number {
  const { heights, grid, size } = terrain;
  const limit = (n: number) => Math.min(grid - 1.001, Math.max(0, n));
  const px = limit((x / size + 0.5) * grid - 0.5);
  const pz = limit((z / size + 0.5) * grid - 0.5);
  const ix = Math.floor(px);
  const iz = Math.floor(pz);
  const fx = px - ix;
  const fz = pz - iz;
  const at = (c: number, r: number) => heights[r * grid + c];
  return (
    (at(ix, iz) * (1 - fx) + at(ix + 1, iz) * fx) * (1 - fz) +
    (at(ix, iz + 1) * (1 - fx) + at(ix + 1, iz + 1) * fx) * fz
  );
}
