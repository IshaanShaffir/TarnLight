import assert from "node:assert/strict";
import { test } from "node:test";
import { moonPhase, phaseName, skyAt, sunPosition } from "./sky.ts";
import {
  clock,
  degrees,
  distance,
  hourLabel,
  temperature,
  temperatureDelta,
  weekday,
  wind,
} from "./units.ts";
import {
  type Forecast,
  type Moment,
  momentAt,
  outlook,
  parseForecast,
} from "./weather.ts";

const utc = (iso: string) => Date.parse(iso) / 1000;

test("temperatures convert, round and never read -0", () => {
  assert.equal(temperature(100, "FAHRENHEIT"), 212);
  assert.equal(temperature(-40, "FAHRENHEIT"), -40);
  assert.ok(Object.is(temperature(-0.3, "CELSIUS"), 0));
  assert.equal(degrees(-4, "CELSIUS"), "\u22124°");
  assert.equal(temperatureDelta(5, "FAHRENHEIT"), 9);
});

test("wind and distance follow the chosen unit", () => {
  assert.deepEqual(wind(10, "KMH"), { value: 36, label: "km/h" });
  assert.deepEqual(wind(10, "MPH"), { value: 22, label: "mph" });
  assert.deepEqual(distance(1609.34, "MPH"), { value: 1, label: "mi" });
  assert.deepEqual(distance(24000, "KMH"), { value: 24, label: "km" });
});

test("times are shown in the city's zone, and midnight is 00:00", () => {
  const midnightTokyo = utc("2026-01-01T15:00:00Z");
  assert.equal(clock(midnightTokyo, "Asia/Tokyo", true), "00:00");
  assert.equal(hourLabel(midnightTokyo, "Asia/Tokyo", false), "12 AM");
  assert.equal(weekday(midnightTokyo, "Asia/Tokyo"), "Fri");
  assert.equal(weekday(midnightTokyo, "America/New_York"), "Thu");
});

test("the sun is where it should be", () => {
  // Equinox noon on the equator at Greenwich: almost overhead.
  assert.ok(sunPosition(utc("2026-03-20T12:07:00Z"), 0, 0).altitude > 88);
  // London, winter solstice noon: 90 - 51.5 - 23.4 = 15 degrees.
  const london = sunPosition(utc("2026-12-21T12:00:00Z"), 51.5, -0.12);
  assert.ok(Math.abs(london.altitude - 15) < 0.7, String(london.altitude));
  // Morning is before the meridian, and night is below the horizon.
  assert.ok(sunPosition(utc("2026-06-21T08:00:00Z"), 51.5, 0).hourAngle < 0);
  assert.ok(sunPosition(utc("2026-12-21T00:00:00Z"), 51.5, 0).altitude < -50);
});

test("moon phase matches known dates", () => {
  // Full moon 2024-01-25, new moon 2024-01-11.
  assert.ok(Math.abs(moonPhase(utc("2024-01-25T17:54:00Z")) - 0.5) < 0.03);
  const fresh = moonPhase(utc("2024-01-11T11:57:00Z"));
  assert.ok(Math.min(fresh, 1 - fresh) < 0.03);
  assert.equal(phaseName(0.99), "New moon");
  assert.equal(phaseName(0.5), "Full moon");
  assert.equal(phaseName(0.26), "First quarter");
  assert.equal(phaseName(0.8), "Waning crescent");
});

test("sky state reflects conditions", () => {
  const base = {
    epoch: utc("2026-06-21T12:00:00Z"),
    latitude: 51.5,
    longitude: 0,
    cloud: 0,
    code: 0,
    windSpeed: 5,
    windDirection: 270,
    temperature: 20,
  };
  const day = skyAt(base);
  assert.equal(day.stars, 0);
  assert.ok(day.drift > 0, "a westerly pushes clouds to the right");
  assert.ok(skyAt({ ...base, epoch: utc("2026-12-21T00:00:00Z") }).stars > 0.9);
  assert.ok(skyAt({ ...base, code: 65 }).rain === 1);
  assert.ok(skyAt({ ...base, code: 73, temperature: -5 }).snow > 0.5);
});

const start = utc("2026-01-05T12:00:00Z");
const moment = (hour: number, over: Partial<Moment> = {}): Moment => ({
  time: start + hour * 3600,
  temperature: 10,
  feelsLike: 10,
  humidity: 50,
  code: 0,
  cloud: 0,
  pressure: 1000,
  visibility: 10000,
  windSpeed: 1,
  windDirection: 0,
  precipitation: 0,
  precipitationChance: 0,
  uv: 0,
  isDay: true,
  ...over,
});
const forecast = (moments: Moment[], highs = [10, 10]): Forecast => ({
  timeZone: "UTC",
  moments,
  days: highs.map((high, i) => ({
    time: start + i * 86400,
    code: 0,
    high,
    low: 0,
    sunrise: 0,
    sunset: 0,
    precipitationChance: 0,
  })),
});
const prefs = {
  temperatureUnit: "CELSIUS",
  windSpeedUnit: "MS",
  use24Hour: true,
} as const;
const say = (f: Forecast) =>
  outlook(f, prefs, (t) => hourLabel(t, f.timeZone, true));

test("momentAt blends between hours and clamps at the ends", () => {
  const list = [moment(0), moment(1, { temperature: 20, code: 61 })];
  assert.equal(momentAt(list, start + 900).temperature, 12.5);
  assert.equal(momentAt(list, start + 900).code, 0);
  assert.equal(momentAt(list, start + 2700).code, 61);
  assert.equal(momentAt(list, start - 99).temperature, 10);
  assert.equal(momentAt(list, start + 99999).temperature, 20);
});

test("outlook describes what is coming", () => {
  const rain = { code: 61, precipitationChance: 80 };
  assert.equal(
    say(forecast([moment(0), moment(1), moment(4, rain)], [10, 5])),
    "Rain likely around 16:00. Tomorrow is 5° colder.",
  );
  assert.equal(
    say(forecast([moment(0, rain), moment(2, rain), moment(3)])),
    "Rain until around 15:00. Tomorrow feels much the same.",
  );
  assert.equal(
    say(forecast([moment(0), moment(14, { ...rain, code: 73 })], [10, 13])),
    "Snow likely around 02:00 tomorrow. Tomorrow is 3° warmer.",
  );
  assert.match(say(forecast([moment(0), moment(30, rain)])), /^Dry for/);
});

test("each day keeps its own name in the week the clocks go back", () => {
  const time = Array.from(
    { length: 7 },
    (_, i) => utc("2026-10-21T23:00:00Z") + i * 86400,
  );
  const series = new Proxy(
    { time },
    {
      get: (target, key) => (key === "time" ? target.time : time.map(() => 0)),
    },
  ) as never;
  const { days, timeZone } = parseForecast({
    timezone: "Europe/Lisbon",
    current: { time: time[0] },
    hourly: series,
    daily: series,
  } as never);
  assert.deepEqual(
    days.map((day) => weekday(day.time, timeZone)),
    ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"],
  );
});
