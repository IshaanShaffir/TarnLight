/** Trails from OpenStreetMap, anywhere in the world, and how long they take to walk. */
import { FAMOUS } from "./famousTrails.ts";
import { heightAt, type Terrain, toLocal } from "./terrain.ts";

/** Two independent, free copies of OpenStreetMap's query service. */
const SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
/** The one that answered last, so a trail doesn't wait on a server that's down. */
let preferred = 0;
/** Longer routes are cut to about a day's walk. */
const LONGEST = 24_000;
/** Further than this, few people would go there and back in a day. */
const THERE_AND_BACK = 14_000;
const SPACING = 25;
/** Ways people walk as trails, not only those mapped as paths. */
const TRAIL_HIGHWAYS = "path|footway|bridleway|track|cycleway";

export type Point = [latitude: number, longitude: number];

export interface TrailSummary {
  /** "r123" for a signed route, "w123" for a named path. */
  id: string;
  name: string;
  kind: "route" | "path";
  latitude: number;
  longitude: number;
}

export interface Landmark {
  name: string;
  kind: "peak" | "waterfall" | "hut" | "camp";
  latitude: number;
  longitude: number;
}

export interface TrailLine {
  id: string;
  name: string;
  points: Point[];
  /** Metres left out, if the route was too long to show whole. */
  cut: number;
  landmarks: Landmark[];
}

interface Element {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  geometry?: { lat: number; lon: number }[];
  members?: {
    type: string;
    role: string;
    geometry?: ({ lat: number; lon: number } | null)[];
  }[];
}

async function overpass(query: string, signal?: AbortSignal) {
  let problem: unknown;
  for (let attempt = 0; attempt < SERVERS.length * 2; attempt++) {
    // Both were busy or down, so give them a moment
    if (attempt === SERVERS.length)
      await new Promise((resolve) => setTimeout(resolve, 2500));
    signal?.throwIfAborted();
    const server = (preferred + attempt) % SERVERS.length;
    try {
      const response = await fetch(SERVERS[server], {
        method: "POST",
        body: new URLSearchParams({ data: `[out:json][timeout:25];${query}` }),
        signal,
      });
      if (!response.ok) throw new Error(`Trail lookup ${response.status}`);
      const { elements } = (await response.json()) as { elements: Element[] };
      preferred = server;
      return elements;
    } catch (error) {
      problem = error;
    }
  }
  signal?.throwIfAborted();
  throw problem;
}

const nameOf = (tags: Record<string, string> = {}) =>
  (tags["name:en"] ?? tags.name ?? "").replace(/\s*--\s*/g, ", ");

export async function trailsNear(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<TrailSummary[]> {
  const near = (radius: number) =>
    `(around:${radius},${latitude},${longitude})`;
  // Routes go out first and apart from the paths: Overpass lists ways before
  // relations, so one cap on both let busy areas lose every signed route.
  const found = await overpass(
    `relation["route"~"^(hiking|foot)$"]["name"]${near(15000)};out tags center 300;` +
      `way["highway"~"^(${TRAIL_HIGHWAYS})$"]["name"]["footway"!~"^(sidewalk|crossing)$"]${near(10000)};out tags center 3000;`,
    signal,
  );
  const names = new Set<string>();
  const trails: TrailSummary[] = [];
  for (const kind of ["relation", "way"] as const)
    for (const { type, id, tags, center } of found) {
      const name = nameOf(tags);
      if (type !== kind || !center || names.has(name)) continue;
      names.add(name);
      trails.push({
        id: `${type[0]}${id}`,
        name,
        kind: type === "relation" ? "route" : "path",
        latitude: center.lat,
        longitude: center.lon,
      });
    }
  const away = (t: TrailSummary) =>
    Math.hypot(...toLocal(t.latitude, t.longitude, { latitude, longitude }));
  // Signed routes are the ones people come for, so they lead.
  return trails.sort(
    (a, b) =>
      Number(a.kind === "path") - Number(b.kind === "path") ||
      away(a) - away(b),
  );
}

export type SearchResult =
  | { type: "trail"; id: string; name: string; detail: string }
  | {
      type: "place";
      name: string;
      detail: string;
      latitude: number;
      longitude: number;
    };

interface WaymarkedResult {
  type?: string;
  id: number;
  name?: string;
  ref?: string;
}

interface GeoName {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

/** Named trails that aren't signed routes come as ways or sets of ways. */
const isPath = (type?: string) => type === "way" || type === "wayset";

const COUNTRY = /,?\s*\b(canada|usa|united states)$/i;
const PROVINCES =
  "AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|" +
  "NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|" +
  "QC Quebec|SK Saskatchewan|YT Yukon";
const STATES =
  "AK Alaska|AZ Arizona|CA California|CO Colorado|ID Idaho|MT Montana|NM New Mexico|" +
  "NV Nevada|NH New Hampshire|NY New York|OR Oregon|UT Utah|VT Vermont|WA Washington|WY Wyoming";
const REGIONS = Object.fromEntries(
  `${PROVINCES}|${STATES}`
    .split("|")
    .map((region) => [region.slice(0, 2).toLowerCase(), region.slice(3)]),
);

/**
 * "Spectrum Lake BC" names a trail and where it is. Trail names rarely hold the
 * region, so it is searched apart and used to put local results first.
 */
export function splitRegion(query: string) {
  const text = query.trim().replace(COUNTRY, "");
  const words = text.split(/[\s,]+/);
  const flat = text.toLowerCase().replace(/\s+/g, " ");
  for (let take = Math.min(4, words.length - 1); take > 0; take--) {
    const tail = words.slice(-take).join(" ").toLowerCase();
    const named = Object.values(REGIONS).find(
      (region) => region.toLowerCase() === tail,
    );
    // "Mount Washington" is a mountain, but "Mount Hood, Oregon" is in Oregon
    const after = [",", ", "].some((comma) => flat.endsWith(comma + tail));
    const region = REGIONS[tail] ?? (named && (take > 1 || after) && named);
    if (region) return { name: words.slice(0, -take).join(" "), region };
  }
  return { name: text, region: null };
}

/**
 * Signed routes come from Waymarked Trails and everything else from Photon. Both
 * search OpenStreetMap, so either one alone is still useful if the other is down.
 */
export async function searchTrails(
  query: string,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const ask = async (url: string) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Search ${response.status}`);
    return response.json();
  };
  const { name: wanted, region } = splitRegion(query);
  const routes = ask(
    `https://hiking.waymarkedtrails.org/api/v1/list/search?${new URLSearchParams({ query: wanted, limit: "10" })}`,
  ).then((data: { results: WaymarkedResult[] }) =>
    data.results.map(
      ({ type, id, name, ref }): SearchResult => ({
        type: "trail",
        id: `${isPath(type) ? "w" : "r"}${id}`,
        name: name ?? ref ?? "Unnamed route",
        detail: isPath(type) ? "Path" : "Signed route",
      }),
    ),
  );
  const kinds =
    "highway:path highway:footway highway:bridleway highway:track highway:cycleway highway:steps natural:peak natural:volcano natural:water place boundary:national_park leisure:nature_reserve";
  const others = ask(
    `https://photon.komoot.io/api/?${new URLSearchParams([
      ["q", region ? `${wanted} ${region}` : wanted],
      ["limit", "12"],
      ["lang", "en"],
      ...kinds.split(" ").map((kind) => ["osm_tag", kind]),
    ])}`,
  ).then(
    (data: {
      features: {
        properties: Record<string, string | undefined> & { osm_id: number };
        geometry: { coordinates: [number, number] };
      }[];
    }) =>
      data.features.flatMap(({ properties: p, geometry }): SearchResult[] => {
        if (!p.name) return [];
        const detail = [p.county, p.state, p.country]
          .filter((part) => part && part !== p.name)
          .slice(-2)
          .join(", ");
        const [longitude, latitude] = geometry.coordinates;
        return p.osm_key === "highway"
          ? [{ type: "trail", id: `w${p.osm_id}`, name: p.name, detail }]
          : [{ type: "place", name: p.name, detail, latitude, longitude }];
      }),
  );
  // Photon is one free server and is sometimes down, so places also come from
  // Open-Meteo's place names, which cover towns, lakes and peaks.
  const country = region && (PROVINCES.includes(region) ? "CA" : "US");
  const named = ask(
    `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({
      name: wanted,
      count: "8",
      language: "en",
      ...(country ? { countryCode: country } : {}),
    })}`,
  ).then((data: { results?: GeoName[] }) =>
    (data.results ?? []).map(
      ({ name, admin1, country, latitude, longitude }): SearchResult => ({
        type: "place",
        name,
        detail: [admin1, country].filter(Boolean).join(", "),
        latitude,
        longitude,
      }),
    ),
  );
  const found = await Promise.allSettled([routes, others, named]);
  signal?.throwIfAborted();
  if (found.every((f) => f.status === "rejected"))
    throw new Error("Search isn't responding");
  const [fromRoutes, fromPhoton, fromNames] = found.map((f) =>
    f.status === "fulfilled" ? f.value : [],
  );
  const places = fromPhoton.length ? fromPhoton : fromNames;
  const plain = (name: string) =>
    name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const asked = plain(wanted);
  const words = asked.split(/\s+/);
  /** 0 for the very name, 1 if it starts that way, 2 if it has every word. */
  const distanceFrom = (name: string) => {
    const n = plain(name);
    if (n === asked) return 0;
    if (n.startsWith(asked)) return 1;
    return words.every((word) => n.includes(word)) ? 2 : 3;
  };
  /** Results from another region go after local ones that match as well. */
  const elsewhere = (detail: string) =>
    region !== null && detail.includes(",") && !detail.includes(region);
  const seen = new Set<string>();
  const results = [...fromRoutes, ...places].filter((result) => {
    // One trail is often many pieces with the same name
    const key = `${result.type}${result.name}${result.detail}`;
    return !seen.has(key) && seen.add(key);
  });
  // Route search adds near spellings, which only help when nothing matches
  const matching = results.filter((r) => distanceFrom(r.name) < 3);
  const shown = matching.length ? matching : results;
  return shown.sort(
    (a, b) =>
      distanceFrom(a.name) - distanceFrom(b.name) ||
      Number(elsewhere(a.detail)) - Number(elsewhere(b.detail)),
  );
}

const metres = (a: Point, b: Point) =>
  Math.hypot(...toLocal(b[0], b[1], { latitude: a[0], longitude: a[1] }));

/**
 * Routes arrive as separate pieces, in any order and direction. Joins the pieces
 * that touch and returns the longest line.
 */
export function joinPieces(pieces: Point[][]): Point[] {
  const left = pieces.filter((piece) => piece.length > 1);
  let best: Point[] = [];
  let longest = -1;
  while (left.length) {
    let line = left.shift() as Point[];
    for (let i = 0; i < left.length; i++) {
      const piece = left[i];
      const start = line[0];
      const end = line[line.length - 1];
      const first = piece[0];
      const last = piece[piece.length - 1];
      if (metres(end, first) < 30) line = [...line, ...piece.slice(1)];
      else if (metres(end, last) < 30)
        line = [...line, ...piece.slice(0, -1).reverse()];
      else if (metres(start, last) < 30)
        line = [...piece.slice(0, -1), ...line];
      else if (metres(start, first) < 30)
        line = [...piece.slice(1).reverse(), ...line];
      else continue;
      left.splice(i, 1);
      i = -1;
    }
    const length = line
      .slice(1)
      .reduce((sum, point, i) => sum + metres(line[i], point), 0);
    if (length > longest) {
      longest = length;
      best = line;
    }
  }
  return best;
}

export async function fetchTrail(
  id: string,
  signal?: AbortSignal,
): Promise<TrailLine> {
  const number = Number(id.slice(1));
  if (!/^[rw]\d+$/.test(id)) throw new Error("Not a trail");
  // The famous ones come with the app, so they open whatever the servers are doing.
  if (
    FAMOUS.some((famous) => famous.id === id) &&
    typeof window !== "undefined"
  ) {
    const saved = await fetch(`/famous/${id}.json`, { signal });
    if (saved.ok) return saved.json();
  }
  const landmarks =
    `node["natural"~"^(peak|volcano)$"]["name"](around.w:4000);node["waterway"="waterfall"]["name"](around.w:800);` +
    `node["tourism"~"^(alpine_hut|wilderness_hut|camp_site)$"]["name"](around.w:800);`;
  const elements = await overpass(
    (id[0] === "r"
      ? // Long routes are often split into stages, each a route of its own
        `relation(${number})->.a;.a out geom;rel(r.a)->.b;.b out geom;(way(r.a);way(r.b);)->.w;`
      : // A path's name is shared by the pieces around it
        `way(${number})->.w;.w out geom;way["highway"]["name"](around.w:6000)(if:t["name"]==w.set(t["name"]));out geom 300;`) +
      `(${landmarks});out 250;`,
    signal,
  );
  const toPoints = (geometry: ({ lat: number; lon: number } | null)[] = []) =>
    geometry.flatMap((p): Point[] => (p ? [[p.lat, p.lon]] : []));
  const [main] = elements;
  if (!main) throw new Error("Trail not found");
  const seen = new Set<number>();
  const pieces =
    main.type === "relation"
      ? elements.flatMap((e) =>
          (e.members ?? [])
            .filter(
              (m) => m.type === "way" && !/alternat|excursion/.test(m.role),
            )
            .map((m) => toPoints(m.geometry)),
        )
      : elements
          .filter((e) => e.type === "way" && !seen.has(e.id) && seen.add(e.id))
          .map((e) => toPoints(e.geometry));
  const whole = joinPieces(pieces);
  if (whole.length < 2) throw new Error("This route has no path to follow");

  const points = [whole[0]];
  let length = 0;
  let cut = 0;
  for (let i = 1; i < whole.length; i++) {
    const step = metres(whole[i - 1], whole[i]);
    if (length + step > LONGEST) cut += step;
    else {
      length += step;
      points.push(whole[i]);
    }
  }

  return {
    id,
    name: nameOf(main.tags) || "Unnamed trail",
    points,
    cut,
    landmarks: elements
      .filter((e) => e.type === "node")
      .map(({ tags = {}, lat = 0, lon = 0 }) => ({
        name: nameOf(tags),
        latitude: lat,
        longitude: lon,
        kind: tags.natural
          ? "peak"
          : tags.waterway
            ? "waterfall"
            : tags.tourism === "camp_site"
              ? "camp"
              : "hut",
      })),
  };
}

/** The square of land to show: the trail with room around it. */
export function frameFor(points: Point[]) {
  const lats = points.map((p) => p[0]);
  const lons = points.map((p) => p[1]);
  const centre = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lons) + Math.max(...lons)) / 2,
  };
  const reach = Math.max(
    ...points.map((p) => Math.hypot(...toLocal(p[0], p[1], centre))),
  );
  return { centre, size: Math.max(6000, reach * 2 * 1.55) };
}

/** A point on the trail: metres east, above the sea, and south of the centre. */
export type Step = [x: number, height: number, z: number];

export interface Walk {
  steps: Step[];
  /** Metres between steps. */
  spacing: number;
  length: number;
  climb: number;
  /** Index of the highest step. */
  top: number;
  /** You come back the way you went, unless it's a loop or a long one-way route. */
  returns: boolean;
  /** Seconds from the start to each step going out, then to each on the way back. */
  out: number[];
  back: number[];
  duration: number;
}

/** 4 km/h, plus an hour for each 500 m up, plus time to rest. */
function seconds(distance: number, rise: number) {
  const walking =
    distance / 4000 + Math.max(0, rise) / 500 + Math.max(0, -rise) / 3500;
  return walking * 3600 * 1.15;
}

export function planWalk(points: Point[], terrain: Terrain): Walk {
  const line = points.map((p) => toLocal(p[0], p[1], terrain));
  const flat: [number, number][] = [line[0]];
  let owed = SPACING;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const length = Math.hypot(bx - ax, bz - az);
    let at = owed;
    for (; at <= length; at += SPACING)
      flat.push([
        ax + ((bx - ax) * at) / length,
        az + ((bz - az) * at) / length,
      ]);
    owed = at - length;
  }
  if (flat.length < 2) flat.push(line[line.length - 1]);

  const ground = flat.map(([x, z]) => heightAt(terrain, x, z));
  // Paths follow the slope more gently than the terrain grid does
  const smooth = ground.map((_, i) => {
    const near = ground.slice(Math.max(0, i - 3), i + 4);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
  let steps = flat.map(([x, z], i): Step => [x, smooth[i], z]);
  const ends = steps[steps.length - 1];
  const loop = Math.hypot(ends[0] - steps[0][0], ends[2] - steps[0][2]) < 300;
  if (!loop && ends[1] < steps[0][1]) steps = steps.reverse();

  const heights = steps.map((s) => s[1]);
  const length = (steps.length - 1) * SPACING;
  const returns = !loop && length < THERE_AND_BACK;
  const out = [0];
  const back = new Array<number>(steps.length).fill(0);
  let climb = 0;
  for (let i = 1; i < steps.length; i++) {
    const rise = heights[i] - heights[i - 1];
    climb += Math.max(0, rise);
    out.push(out[i - 1] + seconds(SPACING, rise));
  }
  back[steps.length - 1] = out[steps.length - 1];
  for (let i = steps.length - 2; i >= 0; i--)
    back[i] = back[i + 1] + seconds(SPACING, heights[i] - heights[i + 1]);
  return {
    steps,
    spacing: SPACING,
    length,
    climb,
    top: heights.indexOf(heights.reduce((a, b) => Math.max(a, b))),
    returns,
    out,
    back,
    duration: returns ? back[0] : out[out.length - 1],
  };
}

/** Where you'd be this long after setting off, as a fractional step index. */
export function positionAt(walk: Walk, elapsed: number) {
  const last = walk.steps.length - 1;
  if (elapsed <= 0) return { index: 0, returning: false };
  const returning = elapsed > walk.out[last];
  if (returning && !walk.returns) return { index: last, returning: false };
  if (elapsed >= walk.duration) return { index: 0, returning: true };
  const times = returning ? walk.back : walk.out;
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (times[middle] <= elapsed === !returning) low = middle;
    else high = middle;
  }
  const part = (elapsed - times[low]) / (times[high] - times[low] || 1);
  return { index: low + Math.min(1, Math.max(0, part)), returning };
}

export function stepAt({ steps }: Walk, index: number): Step {
  const i = Math.min(steps.length - 2, Math.max(0, Math.floor(index)));
  const t = index - i;
  const [a, b] = [steps[i], steps[i + 1]];
  return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as Step;
}
