import assert from "node:assert/strict";
import { test } from "node:test";
import type { Terrain } from "./terrain.ts";
import {
  joinPieces,
  type Point,
  planWalk,
  positionAt,
  searchTrails,
  splitRegion,
  stepAt,
  trailsNear,
} from "./trails.ts";
import {
  conditionsAt,
  hazardsAlong,
  parseTrailForecast,
  snowLine,
  walkOutlook,
} from "./trailWeather.ts";

/** A plain slope rising 1 m for every 10 m east. */
const slope: Terrain = {
  latitude: 0,
  longitude: 0,
  size: 10_000,
  grid: 100,
  heights: Float32Array.from(
    { length: 10_000 },
    (_, i) => 1000 + (((i % 100) + 0.5) * 100 - 5000) / 10,
  ),
  lowest: 505,
  highest: 1495,
};

test("a route's pieces join up in any order or direction", () => {
  const a: Point[] = [
    [0, 0],
    [0, 0.01],
  ];
  const b: Point[] = [
    [0, 0.03],
    [0, 0.02],
  ];
  const c: Point[] = [
    [0, 0.02],
    [0, 0.01],
  ];
  const side: Point[] = [
    [1, 1],
    [1, 1.001],
  ];
  const line = joinPieces([side, a, b, c]).map((p) => p[1]);
  assert.deepEqual(line, [0, 0.01, 0.02, 0.03]);
});

test("a walk starts at the bottom, climbs, and comes back", () => {
  // Drawn downhill, so it has to be turned round.
  const walk = planWalk(
    [
      [0, 0.018],
      [0, 0],
    ],
    slope,
  );
  assert.ok(Math.abs(walk.length - 2000) < 30);
  assert.ok(Math.abs(walk.climb - 200) < 12, `${walk.climb}`);
  assert.ok(walk.steps[0][1] < walk.steps[walk.top][1]);
  assert.equal(walk.returns, true);

  const last = walk.steps.length - 1;
  assert.equal(positionAt(walk, -5).index, 0);
  const halfway = positionAt(walk, walk.out[last] / 2);
  assert.ok(Math.abs(halfway.index - last / 2) < 2 && !halfway.returning);
  const down = positionAt(walk, (walk.out[last] + walk.duration) / 2);
  assert.ok(down.returning && Math.abs(down.index - last / 2) < 2);
  assert.equal(positionAt(walk, walk.duration + 1).index, 0);
  assert.ok(stepAt(walk, 10.5)[1] > stepAt(walk, 10)[1]);
});

const level = (elevation: number, temperature: number, snow: number) => ({
  timezone: "UTC",
  elevation,
  hourly: {
    time: [0, 3600, 7200],
    temperature_2m: [temperature, temperature + 2, temperature + 4],
    wind_direction_10m: [350, 10, 10],
    snow_depth: [snow, snow, snow],
  },
});

test("weather blends between hours and heights", () => {
  // Out of order on purpose.
  const forecast = parseTrailForecast([
    level(2000, 0, 0.3),
    level(1000, 10, 0),
  ]);
  assert.equal(conditionsAt(forecast, 0, 1000).temperature, 10);
  assert.equal(conditionsAt(forecast, 1800, 1500).temperature, 6);
  assert.equal(conditionsAt(forecast, 0, 5000).temperature, 0);
  assert.equal(conditionsAt(forecast, 99_999, 1000).temperature, 14);
  // North by way of 0°, not back round through south.
  assert.equal(conditionsAt(forecast, 1800, 1000).windDirection, 0);
  const line = snowLine(forecast, 0);
  assert.ok(line > 1000 && line < 1300, `${line}`);
  assert.equal(snowLine(parseTrailForecast([level(1000, 10, 0)]), 0), Infinity);
});

test("the day's outlook follows you up the hill", () => {
  const walk = planWalk(
    [
      [0, 0],
      [0, 0.027],
    ],
    slope,
  );
  const hours = Array.from({ length: 24 }, (_, i) => i * 3600);
  /** Freezing at 1,200 m, so rain at the bottom is snow at the top. */
  const at = (elevation: number, rainFrom: number, code: number) => ({
    timezone: "UTC",
    elevation,
    hourly: {
      time: hours,
      temperature_2m: hours.map(() => (elevation > 1100 ? -2 : 4)),
      precipitation: hours.map((_, h) => (h >= rainFrom ? 1 : 0)),
      freezing_level_height: hours.map(() => 1400),
      weather_code: hours.map(() => code),
      wind_gusts_10m: hours.map(() => 5),
    },
  });
  const day = (rainFrom: number, code = 61) =>
    parseTrailForecast([at(1000, rainFrom, code), at(1300, rainFrom, code)]);
  const tell = (forecast: ReturnType<typeof day>) =>
    walkOutlook(
      forecast,
      walk,
      6 * 3600,
      { temperatureUnit: "CELSIUS", windSpeedUnit: "KMH", use24Hour: true },
      (epoch) => `${Math.floor(epoch / 3600)}h`,
      (metres) => `${metres} m`,
    );

  assert.match(
    tell(day(99)),
    /^Dry the whole way\. \u22122° at the high point/,
  );
  assert.match(tell(day(0)), /^Rain from the start\./);
  assert.match(tell(day(0, 95)), /^Thunderstorms from the start\. \u22122°/);
  const hazards = hazardsAlong(day(0), walk, 6 * 3600);
  assert.equal(hazards[0], "rain");
  assert.equal(hazards[walk.top], "snow");
});

/** Answers fetch from a table of address starts, and keeps what was asked. */
function fakeServers(answers: Record<string, unknown>) {
  const asked: { url: string; body: string }[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    asked.push({ url, body: String(init?.body ?? "") });
    const key = Object.keys(answers).find((start) => url.startsWith(start));
    return new Response(JSON.stringify(key ? answers[key] : {}), {
      status: key ? 200 : 404,
    });
  }) as typeof fetch;
  return asked;
}

test("search opens named paths as paths, not as unrelated routes", async () => {
  const asked = fakeServers({
    "https://hiking.waymarkedtrails.org": {
      results: [
        { type: "relation", id: 11, name: "Knox Mountain Loop" },
        { type: "wayset", id: 22, name: "Knox Mountain Apex Trail" },
        { id: 33, name: "Knox Mountain Ridge" },
      ],
    },
    "https://photon.komoot.io": {
      features: [
        {
          properties: {
            osm_id: 44,
            osm_key: "highway",
            osm_value: "track",
            name: "Knox Mountain Fire Road",
            state: "British Columbia",
          },
          geometry: { coordinates: [-119.46, 49.9] },
        },
      ],
    },
  });
  const found = await searchTrails("Knox Mountain");
  const ids = Object.fromEntries(found.map((r) => [r.name, "id" in r && r.id]));
  assert.equal(ids["Knox Mountain Loop"], "r11");
  assert.equal(ids["Knox Mountain Apex Trail"], "w22");
  assert.equal(ids["Knox Mountain Ridge"], "r33");
  assert.equal(ids["Knox Mountain Fire Road"], "w44");
  const photon = new URL(
    asked.find((a) => a.url.includes("photon"))?.url ?? "",
  );
  for (const kind of ["track", "bridleway", "cycleway"])
    assert.ok(
      photon.searchParams.getAll("osm_tag").includes(`highway:${kind}`),
    );
});

test("signed routes near a place aren't crowded out by paths", async () => {
  const centre = { lat: 49.9, lon: -119.46 };
  const asked = fakeServers({
    "https://overpass-api.de": {
      elements: [
        {
          type: "relation",
          id: 1,
          tags: { name: "Myra Canyon Trestles" },
          center: centre,
        },
        ...Array.from({ length: 900 }, (_, i) => ({
          type: "way",
          id: 100 + i,
          tags: { name: `Path ${i}` },
          center: centre,
        })),
      ],
    },
  });
  const trails = await trailsNear(49.9, -119.46);
  assert.equal(trails[0].name, "Myra Canyon Trestles");
  assert.equal(trails.length, 901);
  const query = new URLSearchParams(asked[0].body).get("data") ?? "";
  const outs = [...query.matchAll(/out tags center (\d+)/g)];
  assert.equal(outs.length, 2, "routes and paths are capped apart");
  assert.ok(query.indexOf("relation") < query.indexOf("way["));
  assert.ok(query.includes("path|footway|bridleway|track|cycleway"));
});

test("a region after the name is searched apart from it", async () => {
  assert.deepEqual(splitRegion("spectrum lake BC"), {
    name: "spectrum lake",
    region: "British Columbia",
  });
  assert.equal(splitRegion("Mount Hood, Oregon").region, "Oregon");
  assert.equal(splitRegion("Mount Washington").name, "Mount Washington");
  assert.equal(splitRegion("Grand Canyon USA").name, "Grand Canyon");

  const asked = fakeServers({
    "https://hiking.waymarkedtrails.org": { results: [] },
    "https://photon.komoot.io": {
      features: [
        { name: "Spectrum Lake", state: "Ontario", country: "Canada" },
        {
          name: "Spectrum Lake",
          state: "British Columbia",
          country: "Canada",
        },
      ].map((properties, i) => ({
        properties: { ...properties, osm_id: i, osm_key: "natural" },
        geometry: { coordinates: [-118.5, 50.1] },
      })),
    },
  });
  const found = await searchTrails("spectrum lake BC");
  assert.equal(found[0].detail, "British Columbia, Canada");
  const urlOf = (host: string) =>
    new URL(asked.find((a) => a.url.includes(host))?.url ?? "");
  const routes = urlOf("waymarked");
  assert.equal(routes.searchParams.get("query"), "spectrum lake");
  const photon = urlOf("photon");
  assert.equal(photon.searchParams.get("q"), "spectrum lake British Columbia");
});

test("places still come up when Photon is down", async () => {
  fakeServers({
    "https://hiking.waymarkedtrails.org": {
      results: [
        { id: 1, name: "Specht" },
        { id: 2, name: "Spectacle Lake Trail" },
      ],
    },
    "https://geocoding-api.open-meteo.com": {
      results: [
        {
          name: "Spectrum Lake",
          admin1: "British Columbia",
          country: "Canada",
          latitude: 50.13,
          longitude: -118.43,
        },
      ],
    },
  });
  const found = await searchTrails("spectrum lake BC");
  assert.deepEqual(
    found.map((r) => [r.type, r.name, r.detail]),
    [["place", "Spectrum Lake", "British Columbia, Canada"]],
  );
});

test("near spellings show only when nothing matches", async () => {
  fakeServers({
    "https://hiking.waymarkedtrails.org": {
      results: [{ id: 1, name: "Specht" }],
    },
  });
  const found = await searchTrails("spectrum lake");
  const names = found.map((r) => r.name);
  assert.deepEqual(names, ["Specht"]);
});
