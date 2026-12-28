import assert from "node:assert/strict";
import { test } from "node:test";
import type { Terrain } from "./terrain.ts";
import {
  joinPieces,
  type Point,
  planWalk,
  positionAt,
  stepAt,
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
