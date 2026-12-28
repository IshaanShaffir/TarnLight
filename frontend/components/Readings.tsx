import type { ReactNode } from "react";
import {
  clock,
  compass,
  dateKey,
  degrees,
  distance,
  type Preferences,
  wind,
} from "@/lib/units";
import type { Forecast, Moment } from "@/lib/weather";
import { Icon } from "./Icon";

const uvLevel = (uv: number) =>
  uv < 3
    ? "Low"
    : uv < 6
      ? "Moderate"
      : uv < 8
        ? "High"
        : uv < 11
          ? "Very high"
          : "Extreme";

function Reading({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: string | number;
  unit?: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-t border-line pt-3">
      <dt className="text-soft">{label}</dt>
      <dd className="mt-1 flex items-center gap-2 text-2xl font-medium tabular-nums">
        <span>
          {value}
          {unit && <span className="ml-1 text-base text-soft">{unit}</span>}
        </span>
        {children}
      </dd>
    </div>
  );
}

export function Readings({
  moment,
  forecast,
  prefs,
}: {
  moment: Moment;
  forecast: Forecast;
  prefs: Preferences;
}) {
  const { timeZone, days } = forecast;
  const today = dateKey(moment.time, timeZone);
  const day = days.find((d) => dateKey(d.time, timeZone) === today) ?? days[0];
  const breeze = wind(moment.windSpeed, prefs.windSpeedUnit);
  const view = distance(moment.visibility, prefs.windSpeedUnit);
  const time = (epoch: number) => clock(epoch, timeZone, prefs.use24Hour);

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
      <Reading
        label="Feels like"
        value={degrees(moment.feelsLike, prefs.temperatureUnit)}
      />
      <Reading
        label={`Wind from ${compass(moment.windDirection)}`}
        value={breeze.value}
        unit={breeze.label}
      >
        <span
          // The arrow points the way the wind is blowing, opposite to where it's from.
          style={{ rotate: `${moment.windDirection + 180}deg` }}
        >
          <Icon name="arrow" className="size-5 text-sun" />
        </span>
      </Reading>
      <Reading label="Humidity" value={moment.humidity} unit="%" />
      <Reading
        label="UV index"
        value={Math.round(moment.uv)}
        unit={uvLevel(Math.round(moment.uv))}
      />
      <Reading label="Visibility" value={view.value} unit={view.label} />
      <Reading
        label="Pressure"
        value={Math.round(moment.pressure)}
        unit="hPa"
      />
      <Reading label="Sunrise" value={time(day.sunrise)} />
      <Reading label="Sunset" value={time(day.sunset)} />
    </dl>
  );
}
