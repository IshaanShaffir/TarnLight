import { dateKey, type Preferences, temperatureDelta } from "./units.ts";

export interface Place {
  name: string;
  /** State, province or region, when known. */
  region?: string;
  countryCode: string;
  latitude: number;
  longitude: number;
}

export type Kind =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "thunder";

export interface Moment {
  time: number;
  temperature: number;
  feelsLike: number;
  humidity: number;
  code: number;
  cloud: number;
  pressure: number;
  visibility: number;
  windSpeed: number;
  windDirection: number;
  precipitation: number;
  /** Percent. The live reading has no forecast odds, so it borrows its hour's. */
  precipitationChance: number;
  uv: number;
  isDay: boolean;
}

export interface Day {
  /** Around midday, so it falls on the right date even when the clocks change. */
  time: number;
  code: number;
  high: number;
  low: number;
  sunrise: number;
  sunset: number;
  precipitationChance: number;
}

export interface Forecast {
  timeZone: string;
  /** The live reading, followed by the next 48 hourly forecasts. */
  moments: Moment[];
  days: Day[];
}

export interface Glance {
  temperature: number;
  code: number;
  cloud: number;
  isDay: boolean;
  timeZone: string;
}

/** WMO weather codes, as used by Open-Meteo. */
const CONDITIONS: Record<number, [Kind, string]> = {
  0: ["clear", "Clear"],
  1: ["clear", "Mostly clear"],
  2: ["partly", "Partly cloudy"],
  3: ["cloudy", "Overcast"],
  45: ["fog", "Fog"],
  48: ["fog", "Freezing fog"],
  51: ["drizzle", "Light drizzle"],
  53: ["drizzle", "Drizzle"],
  55: ["drizzle", "Heavy drizzle"],
  56: ["drizzle", "Freezing drizzle"],
  57: ["drizzle", "Freezing drizzle"],
  61: ["rain", "Light rain"],
  63: ["rain", "Rain"],
  65: ["rain", "Heavy rain"],
  66: ["rain", "Freezing rain"],
  67: ["rain", "Freezing rain"],
  71: ["snow", "Light snow"],
  73: ["snow", "Snow"],
  75: ["snow", "Heavy snow"],
  77: ["snow", "Snow grains"],
  80: ["rain", "Light showers"],
  81: ["rain", "Showers"],
  82: ["rain", "Violent showers"],
  85: ["snow", "Snow showers"],
  86: ["snow", "Heavy snow showers"],
  95: ["thunder", "Thunderstorm"],
  96: ["thunder", "Thunderstorm with hail"],
  99: ["thunder", "Thunderstorm with hail"],
};

export function condition(code: number): { kind: Kind; label: string } {
  const [kind, label] = CONDITIONS[code] ?? ["cloudy", "Cloudy"];
  return { kind, label };
}

export const isWet = (kind: Kind) =>
  kind === "drizzle" ||
  kind === "rain" ||
  kind === "snow" ||
  kind === "thunder";

async function getJson<T>(
  url: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, {
    signal,
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";

const SHARED_FIELDS =
  "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,visibility";

type Series = Record<string, number[]>;

export interface ForecastResponse {
  timezone: string;
  current: Record<string, number>;
  hourly: Series;
  daily: Series;
}

export function parseForecast(data: ForecastResponse): Forecast {
  const { current, hourly, daily } = data;

  const read = (
    get: (field: string) => number,
    chance: number,
    uv: number,
  ): Moment => ({
    time: get("time"),
    temperature: get("temperature_2m"),
    feelsLike: get("apparent_temperature"),
    humidity: get("relative_humidity_2m"),
    code: get("weather_code"),
    cloud: get("cloud_cover"),
    pressure: get("pressure_msl"),
    visibility: get("visibility"),
    windSpeed: get("wind_speed_10m"),
    windDirection: get("wind_direction_10m"),
    precipitation: get("precipitation"),
    precipitationChance: chance,
    uv,
    isDay: get("is_day") === 1,
  });

  const chance = (i: number) => hourly.precipitation_probability[i] ?? 0;
  const uv = (i: number) => hourly.uv_index[i] ?? 0;

  const now = read((f) => current[f], chance(0), uv(0));
  const upcoming = hourly.time
    .map((_, i) => read((f) => hourly[f][i], chance(i), uv(i)))
    .filter((moment) => moment.time > now.time);

  return {
    timeZone: data.timezone,
    moments: [now, ...upcoming],
    // Open-Meteo counts midnights with one fixed offset, an hour out after a clock change.
    days: daily.time.map((midnight, i) => ({
      time: midnight + 12 * 3600,
      code: daily.weather_code[i],
      high: daily.temperature_2m_max[i],
      low: daily.temperature_2m_min[i],
      sunrise: daily.sunrise[i],
      sunset: daily.sunset[i],
      precipitationChance: daily.precipitation_probability_max[i] ?? 0,
    })),
  };
}

export async function fetchForecast(
  place: Place,
  signal?: AbortSignal,
): Promise<Forecast> {
  return parseForecast(
    await getJson<ForecastResponse>(
      FORECAST_URL,
      {
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        current: SHARED_FIELDS,
        hourly: `${SHARED_FIELDS},precipitation_probability,uv_index`,
        daily:
          "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max",
        timezone: "auto",
        timeformat: "unixtime",
        wind_speed_unit: "ms",
        forecast_hours: "49",
        forecast_days: "7",
      },
      signal,
    ),
  );
}

/** Current conditions for several places in one request. */
export async function fetchGlances(
  places: Place[],
  signal?: AbortSignal,
): Promise<Glance[]> {
  if (places.length === 0) return [];
  type Item = { timezone: string; current: Record<string, number> };
  const data = await getJson<Item | Item[]>(
    FORECAST_URL,
    {
      latitude: places.map((p) => p.latitude).join(),
      longitude: places.map((p) => p.longitude).join(),
      current: "temperature_2m,weather_code,cloud_cover,is_day",
      timezone: "auto",
      timeformat: "unixtime",
    },
    signal,
  );
  return [data].flat().map(({ current, timezone }) => ({
    temperature: current.temperature_2m,
    code: current.weather_code,
    cloud: current.cloud_cover,
    isDay: current.is_day === 1,
    timeZone: timezone,
  }));
}

export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
  countryCode?: string,
): Promise<Place[]> {
  const data = await getJson<{
    results?: {
      name: string;
      admin1?: string;
      country_code?: string;
      latitude: number;
      longitude: number;
    }[];
  }>(
    GEOCODING_URL,
    {
      name: query,
      count: "6",
      language: "en",
      ...(countryCode && { countryCode }),
    },
    signal,
  );
  return (data.results ?? []).map((r) => ({
    name: r.name,
    region: r.admin1,
    countryCode: r.country_code ?? "",
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

/** Conditions at any instant within the forecast, blended between hours. */
export function momentAt(moments: Moment[], time: number): Moment {
  const next = moments.findIndex((m) => m.time >= time);
  if (next === 0) return moments[0];
  if (next === -1) return moments[moments.length - 1];
  const a = moments[next - 1];
  const b = moments[next];
  const t = (time - a.time) / (b.time - a.time);
  const nearest = t < 0.5 ? a : b;
  const blend = (key: "temperature" | "feelsLike" | "cloud" | "windSpeed") =>
    a[key] + (b[key] - a[key]) * t;
  return {
    ...nearest,
    time,
    temperature: blend("temperature"),
    feelsLike: blend("feelsLike"),
    cloud: blend("cloud"),
    windSpeed: blend("windSpeed"),
  };
}

/** One or two plain sentences on what the next day holds. */
export function outlook(
  { moments, days, timeZone }: Forecast,
  prefs: Preferences,
  formatHour: (epoch: number) => string,
): string {
  const ahead = moments.filter((m) => m.time <= moments[0].time + 24 * 3600);
  const wet = (m: Moment) => isWet(condition(m.code).kind);
  const name = (m: Moment) => {
    const { kind } = condition(m.code);
    return (
      { drizzle: "Drizzle", snow: "Snow", thunder: "Storms" }[kind as string] ??
      "Rain"
    );
  };
  const when = (epoch: number) =>
    dateKey(epoch, timeZone) === dateKey(moments[0].time, timeZone)
      ? `around ${formatHour(epoch)}`
      : `around ${formatHour(epoch)} tomorrow`;

  let first: string;
  if (wet(moments[0])) {
    const end = ahead.find((m) => !wet(m));
    first = end
      ? `${name(moments[0])} until ${when(end.time)}.`
      : `${name(moments[0])} on and off for the next 24 hours.`;
  } else {
    const start = ahead.find((m) => wet(m) && m.precipitationChance >= 40);
    first = start
      ? `${name(start)} likely ${when(start.time)}.`
      : "Dry for the next 24 hours.";
  }

  if (days.length < 2) return first;
  const change = temperatureDelta(
    days[1].high - days[0].high,
    prefs.temperatureUnit,
  );
  if (Math.abs(change) < 2) return `${first} Tomorrow feels much the same.`;
  return `${first} Tomorrow is ${Math.abs(change)}° ${change > 0 ? "warmer" : "colder"}.`;
}
