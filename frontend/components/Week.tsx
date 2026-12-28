"use client";

import { useState } from "react";
import { degrees, type Preferences, weekday } from "@/lib/units";
import { condition, type Forecast } from "@/lib/weather";
import { WeatherIcon } from "./Icon";

export function Week({
  forecast: { days, timeZone },
  prefs,
  brief = false,
}: {
  forecast: Forecast;
  prefs: Preferences;
  /** Start with three days on phones, and show the rest on request. */
  brief?: boolean;
}) {
  const [open, setOpen] = useState(!brief);
  const coldest = Math.min(...days.map((d) => d.low));
  const span = Math.max(...days.map((d) => d.high)) - coldest || 1;
  const show = (celsius: number) => degrees(celsius, prefs.temperatureUnit);

  return (
    <section className="frame p-5">
      <h2 className="mb-2 text-lg font-semibold">This week</h2>
      <table className="w-full tabular-nums">
        <thead className="sr-only">
          <tr>
            <th>Day</th>
            <th>Conditions</th>
            <th>Chance of rain or snow</th>
            <th>Low</th>
            <th>Range</th>
            <th>High</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day, i) => {
            const { kind, label } = condition(day.code);
            return (
              <tr
                key={day.time}
                className={`border-t border-line ${open || i < 3 ? "" : "max-md:hidden"}`}
              >
                <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                  {i === 0 ? "Today" : weekday(day.time, timeZone)}
                </th>
                <td className="pr-2" title={label}>
                  <WeatherIcon kind={kind} />
                  <span className="sr-only">{label}</span>
                </td>
                <td className="pr-3 text-right text-sm text-rain">
                  {day.precipitationChance >= 5 &&
                    `${day.precipitationChance}%`}
                </td>
                <td className="w-10 text-right text-soft">{show(day.low)}</td>
                <td aria-hidden className="w-2/5 px-3">
                  <div className="relative h-1.5 rounded-full bg-lift">
                    <div
                      className="absolute inset-y-0 rounded-full bg-sun transition-[left,width] duration-700"
                      style={{
                        left: `${((day.low - coldest) / span) * 100}%`,
                        width: `max(0.375rem, ${((day.high - day.low) / span) * 100}%)`,
                      }}
                    />
                  </div>
                </td>
                <td className="w-10 text-right font-medium">
                  {show(day.high)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {brief && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="btn btn-quiet mt-2 w-full md:hidden"
        >
          {open ? "Show fewer days" : "Show all 7 days"}
        </button>
      )}
    </section>
  );
}
