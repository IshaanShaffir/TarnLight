export type TemperatureUnit = "CELSIUS" | "FAHRENHEIT";
export type WindSpeedUnit = "MS" | "KMH" | "MPH";

export interface Preferences {
  temperatureUnit: TemperatureUnit;
  windSpeedUnit: WindSpeedUnit;
  use24Hour: boolean;
}

/** `|| 0` turns -0 into 0, so a hair below freezing never reads "-0°". */
const round = (n: number) => Math.round(n) || 0;

export function temperature(celsius: number, unit: TemperatureUnit): number {
  return round(unit === "FAHRENHEIT" ? (celsius * 9) / 5 + 32 : celsius);
}

/** For display: "−4°", with a true minus sign rather than a hyphen. */
export const degrees = (celsius: number, unit: TemperatureUnit) =>
  `${temperature(celsius, unit)}°`.replace("-", "\u2212");

/** A difference between two temperatures: scaled, but without the 32° offset. */
export function temperatureDelta(delta: number, unit: TemperatureUnit): number {
  return round(unit === "FAHRENHEIT" ? (delta * 9) / 5 : delta);
}

const WIND = {
  MS: { factor: 1, label: "m/s" },
  KMH: { factor: 3.6, label: "km/h" },
  MPH: { factor: 2.23694, label: "mph" },
} as const;

export function wind(metresPerSecond: number, unit: WindSpeedUnit) {
  return {
    value: round(metresPerSecond * WIND[unit].factor),
    label: WIND[unit].label,
  };
}

/** Distances follow the wind unit: people who think in mph think in miles. */
export function distance(metres: number, unit: WindSpeedUnit) {
  const miles = unit === "MPH";
  const value = metres / (miles ? 1609.34 : 1000);
  return {
    value: value < 10 ? Math.round(value * 10) / 10 : round(value),
    label: miles ? "mi" : "km",
  };
}

/** Heights follow the wind unit too: "8,839 ft" or "2,694 m". */
export function height(metres: number, unit: WindSpeedUnit) {
  const feet = unit === "MPH";
  const value = feet ? Math.round(metres / 3.048) * 10 : round(metres);
  return `${value.toLocaleString("en-US")} ${feet ? "ft" : "m"}`;
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const compass = (degrees: number) =>
  COMPASS[Math.round(degrees / 45) % 8];

export function clock(epoch: number, timeZone: string, use24Hour: boolean) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: use24Hour ? "2-digit" : "numeric",
    minute: "2-digit",
    hourCycle: use24Hour ? "h23" : "h12",
  }).format(epoch * 1000);
}

/** Whole hours on an axis or in a sentence: "16:00" or "4 PM". */
export function hourLabel(epoch: number, timeZone: string, use24Hour: boolean) {
  if (use24Hour) return clock(epoch, timeZone, true);
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h12",
  }).format(epoch * 1000);
}

export function dateKey(epoch: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(epoch * 1000);
}

export function weekday(
  epoch: number,
  timeZone: string,
  style: "short" | "long" = "short",
) {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: style }).format(
    epoch * 1000,
  );
}
