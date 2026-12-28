/** The forecast at several heights along a trail, so the summit gets its own weather. */

import type { Rgb } from "./sky.ts";
import type { Terrain } from "./terrain.ts";
import { positionAt, stepAt, type Walk } from "./trails.ts";
import { degrees, type Preferences, wind } from "./units.ts";

export interface Conditions {
  /** Epoch seconds. */
  time: number;
  /** °C, mm an hour, m/s, percent, metres. */
  temperature: number;
  dewPoint: number;
  rain: number;
  chance: number;
  wind: number;
  gusts: number;
  windDirection: number;
  cloud: number;
  lowCloud: number;
  highCloud: number;
  freezingLevel: number;
  snowDepth: number;
  visibility: number;
  code: number;
}

export interface TrailForecast {
  timeZone: string;
  /** Lowest first, each with one entry an hour. */
  levels: { elevation: number; hours: Conditions[] }[];
}

const FIELDS = {
  temperature: "temperature_2m",
  dewPoint: "dew_point_2m",
  rain: "precipitation",
  chance: "precipitation_probability",
  wind: "wind_speed_10m",
  gusts: "wind_gusts_10m",
  windDirection: "wind_direction_10m",
  cloud: "cloud_cover",
  lowCloud: "cloud_cover_low",
  highCloud: "cloud_cover_high",
  freezingLevel: "freezing_level_height",
  snowDepth: "snow_depth",
  visibility: "visibility",
  code: "weather_code",
} as const;

export interface TrailForecastResponse {
  timezone: string;
  elevation: number;
  hourly: Record<string, (number | null)[]>;
}

export function parseTrailForecast(
  data: TrailForecastResponse[],
): TrailForecast {
  return {
    timeZone: data[0].timezone,
    levels: data
      .map(({ elevation, hourly }) => ({
        elevation,
        hours: hourly.time.map((time, i) => {
          const hour = { time: time as number } as Conditions;
          for (const [key, field] of Object.entries(FIELDS))
            hour[key as keyof typeof FIELDS] =
              hourly[field]?.[i] ?? (key === "visibility" ? 24_000 : 0);
          return hour;
        }),
      }))
      .sort((a, b) => a.elevation - b.elevation),
  };
}

export async function fetchTrailForecast(
  walk: Walk,
  terrain: Terrain,
  signal?: AbortSignal,
): Promise<TrailForecast> {
  const heights = walk.steps.map((s) => s[1]);
  const low = Math.min(...heights);
  const high = heights[walk.top];
  // One place for each height worth telling apart
  const count = Math.min(4, Math.max(2, Math.ceil((high - low) / 400) + 1));
  const places = Array.from({ length: count }, (_, i) => {
    const want = low + ((high - low) * i) / (count - 1);
    const step = walk.steps.reduce((best, s) =>
      Math.abs(s[1] - want) < Math.abs(best[1] - want) ? s : best,
    );
    const degree = 40_075_017 / 360;
    return {
      latitude: terrain.latitude - step[2] / degree,
      longitude:
        terrain.longitude +
        step[0] / (degree * Math.cos((terrain.latitude * Math.PI) / 180)),
      elevation: Math.round(step[1]),
    };
  });
  const list = (key: keyof (typeof places)[number]) =>
    places.map((p) => p[key].toFixed(4)).join(",");
  const query = new URLSearchParams({
    latitude: list("latitude"),
    longitude: list("longitude"),
    elevation: list("elevation"),
    hourly: Object.values(FIELDS).join(","),
    wind_speed_unit: "ms",
    timeformat: "unixtime",
    timezone: "auto",
    forecast_days: "4",
  });
  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?${query}`,
    { signal },
  );
  if (!response.ok) throw new Error(`Forecast ${response.status}`);
  return parseTrailForecast(await response.json());
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function blend(a: Conditions, b: Conditions, t: number): Conditions {
  const result = {} as Conditions;
  for (const key of Object.keys(a) as (keyof Conditions)[])
    result[key] = mix(a[key], b[key], t);
  // The short way round the compass
  const turn = ((b.windDirection - a.windDirection + 540) % 360) - 180;
  result.windDirection = (a.windDirection + turn * t + 360) % 360;
  result.code = t < 0.5 ? a.code : b.code;
  return result;
}

/** Conditions at any time and height, blended between the nearest forecasts. */
export function conditionsAt(
  { levels }: TrailForecast,
  time: number,
  elevation: number,
): Conditions {
  const atTime = levels.map(({ hours }) => {
    const i = Math.min(
      hours.length - 2,
      Math.max(0, Math.floor((time - hours[0].time) / 3600)),
    );
    const t = Math.min(1, Math.max(0, (time - hours[i].time) / 3600));
    return blend(hours[i], hours[i + 1], t);
  });
  const above = levels.findIndex((level) => level.elevation >= elevation);
  if (above === 0) return atTime[0];
  if (above === -1) return atTime[atTime.length - 1];
  const [low, high] = [levels[above - 1].elevation, levels[above].elevation];
  return blend(
    atTime[above - 1],
    atTime[above],
    (elevation - low) / (high - low || 1),
  );
}

/** Height where the ground turns white, or Infinity when nothing has snow on it. */
export function snowLine(forecast: TrailForecast, time: number): number {
  const DEEP = 0.04;
  const depths = forecast.levels.map(({ elevation }) => ({
    elevation,
    depth: conditionsAt(forecast, time, elevation).snowDepth,
  }));
  const first = depths.findIndex((d) => d.depth >= DEEP);
  if (first === -1) {
    // A little snow at the top means more of it just above
    const top = depths[depths.length - 1];
    return top.depth > 0.005 ? top.elevation + 150 : Infinity;
  }
  if (first === 0) return depths[0].elevation - 400;
  const [a, b] = [depths[first - 1], depths[first]];
  return mix(
    a.elevation,
    b.elevation,
    (DEEP - a.depth) / (b.depth - a.depth || 1),
  );
}

/** What each colour on the trail means, worst last. */
export const HAZARDS = [
  { key: "dry", label: "Dry", color: [1, 0.79, 0.44] },
  { key: "rain", label: "Rain", color: [0.4, 0.69, 1] },
  { key: "snow", label: "Snow or ice", color: [0.86, 0.92, 1] },
  { key: "wind", label: "Strong wind", color: [0.85, 0.6, 1] },
  { key: "storm", label: "Thunderstorm", color: [1, 0.42, 0.36] },
] as const satisfies { key: string; label: string; color: Rgb }[];
export type Hazard = (typeof HAZARDS)[number]["key"];

/** Snow falls a little way below the height where the air reaches freezing. */
export const meltLine = ({ freezingLevel }: Conditions) => freezingLevel - 250;

export function hazardAt(c: Conditions, elevation: number): Hazard {
  if (c.code >= 95) return "storm";
  // About 60 km/h, when walking gets hard
  if (c.gusts >= 17) return "wind";
  if (c.snowDepth >= 0.04 || (c.rain >= 0.15 && elevation > meltLine(c)))
    return "snow";
  return c.rain >= 0.15 ? "rain" : "dry";
}

/** What you'd meet at each step, at the time you'd get there. */
export function hazardsAlong(
  forecast: TrailForecast,
  { steps, out }: Walk,
  start: number,
): Hazard[] {
  return steps.map(([, elevation], i) =>
    hazardAt(conditionsAt(forecast, start + out[i], elevation), elevation),
  );
}

/** The day's walk in a sentence or two, most important first. */
export function walkOutlook(
  forecast: TrailForecast,
  walk: Walk,
  start: number,
  prefs: Preferences,
  clock: (epoch: number) => string,
  height: (metres: number) => string,
): string {
  let gusts = 0;
  let storm: number | null = null;
  let wet: { time: number; snow: boolean } | null = null;
  let fog: number | null = null;
  let snowFrom = Infinity;
  for (let elapsed = 0; elapsed <= walk.duration; elapsed += 900) {
    const time = start + elapsed;
    const [, elevation] = stepAt(walk, positionAt(walk, elapsed).index);
    const c = conditionsAt(forecast, time, elevation);
    gusts = Math.max(gusts, c.gusts);
    if (c.code >= 95) storm ??= time;
    if (c.rain >= 0.15) wet ??= { time, snow: elevation > meltLine(c) };
    if (c.visibility < 1000 && c.rain < 0.15) fog ??= time;
    if (c.snowDepth >= 0.04) snowFrom = Math.min(snowFrom, elevation);
  }
  const top = start + walk.out[walk.top];
  const summit = conditionsAt(forecast, top, walk.steps[walk.top][1]);
  const parts: string[] = [];
  const from = (time: number) =>
    time === start ? "from the start" : `from about ${clock(time)}`;
  if (storm) parts.push(`Thunderstorms ${from(storm)}.`);
  // A storm's own rain goes without saying
  if (wet && (!storm || wet.time < storm))
    parts.push(`${wet.snow ? "Snow" : "Rain"} ${from(wet.time)}.`);
  if (fog) parts.push(`Fog ${from(fog)}.`);
  if (snowFrom < Infinity)
    parts.push(
      snowFrom <= Math.min(...walk.steps.map((s) => s[1])) + 60
        ? "Snow on the ground the whole way."
        : `Snow on the ground above ${height(snowFrom)}.`,
    );
  if (gusts >= 13) {
    const { value, label } = wind(gusts, prefs.windSpeedUnit);
    parts.push(`Gusts to ${value} ${label}.`);
  }
  if (!parts.length) parts.push("Dry the whole way.");
  return `${parts.slice(0, 3).join(" ")} ${degrees(summit.temperature, prefs.temperatureUnit)} at the high point around ${clock(top)}.`;
}
