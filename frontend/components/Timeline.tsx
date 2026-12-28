"use client";

import { useEffect, useRef, useState } from "react";
import {
  clock,
  degrees,
  hourLabel,
  type Preferences,
  weekday,
} from "@/lib/units";
import { condition, type Forecast, momentAt } from "@/lib/weather";

const HEIGHT = 178;
const CURVE = { top: 52, bottom: 112 };
const RAIN = { top: 124, bottom: 152 };
const HOUR = 3600;
/** How long the time-lapse takes to run through both days. */
const LAPSE_MS = 26_000;

/** A smooth line through the points that never overshoots them (a monotone cubic). */
function curvePath(points: [number, number][]) {
  const slopes = points
    .slice(1)
    .map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i];
    const after = slopes[i] ?? before;
    // Flat at peaks and dips; elsewhere the harmonic mean, which stays monotone.
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const [px, py] = points[i - 1];
      const third = (x - px) / 3;
      return `C${px + third},${py + tangents[i - 1] * third} ${x - third},${y - tangents[i] * third} ${x},${y}`;
    })
    .join("");
}

export function Timeline({
  forecast,
  prefs,
  time,
  onChange,
}: {
  forecast: Forecast;
  prefs: Preferences;
  /** The chosen moment, or null for now. */
  time: number | null;
  onChange: (time: number | null) => void;
}) {
  const { moments, days, timeZone } = forecast;
  const start = moments[0].time;
  const end = moments[moments.length - 1].time;
  const selected = time ?? start;

  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  // The latest values, for the time-lapse loop to read without restarting.
  const position = useRef(selected);
  const report = useRef(onChange);
  useEffect(() => {
    position.current = selected;
    report.current = onChange;
  });

  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    let last = performance.now();
    const step = (now: number) => {
      const next = position.current + ((now - last) / LAPSE_MS) * (end - start);
      last = now;
      if (next >= end) {
        report.current(end);
        setPlaying(false);
        return;
      }
      report.current(next);
      handle = requestAnimationFrame(step);
    };
    handle = requestAnimationFrame(step);
    return () => cancelAnimationFrame(handle);
  }, [playing, start, end]);

  const x = (epoch: number) => ((epoch - start) / (end - start)) * width;
  const temperatures = moments.map((m) => m.temperature);
  const low = Math.min(...temperatures);
  const high = Math.max(...temperatures);
  const y = (celsius: number) =>
    CURVE.bottom -
    ((celsius - low) / Math.max(high - low, 4)) * (CURVE.bottom - CURVE.top);

  const now = momentAt(moments, selected);
  const show = (celsius: number) => degrees(celsius, prefs.temperatureUnit);
  const label = `${weekday(selected, timeZone)} ${clock(selected, timeZone, prefs.use24Hour)}`;

  const move = (next: number) => {
    setPlaying(false);
    // Snapping to the very start means "now", which keeps following the clock.
    onChange(next <= start + HOUR / 6 ? null : Math.min(next, end));
  };
  const fromPointer = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    move(start + ((event.clientX - box.left) / box.width) * (end - start));
  };

  // Night runs from each sunset to the next sunrise.
  const nights = [
    { from: start, to: days[0].sunrise },
    ...days.map((day, i) => ({
      from: day.sunset,
      to: days[i + 1]?.sunrise ?? end,
    })),
  ]
    .map(({ from, to }) => [Math.max(from, start), Math.min(to, end)])
    .filter(([from, to]) => to > from);

  const localHour = (epoch: number) =>
    Number(clock(epoch, timeZone, true).slice(0, 2));
  const every = width > 760 ? 3 : 6;
  const ticks = moments.slice(1).filter((m) => localHour(m.time) % every === 0);

  const tagWidth = 148;
  const tagLeft = Math.min(
    Math.max(x(selected) - tagWidth / 2, 0),
    Math.max(width - tagWidth, 0),
  );
  const barWidth = Math.max(2, width / (moments.length - 1) - 2);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-4">
        <h2 className="font-semibold">Next 48 hours</h2>
        <div className="flex gap-2 text-sm">
          {time !== null && (
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                onChange(null);
              }}
              className="btn btn-quiet px-3! py-1.5!"
            >
              Back to now
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!playing && selected >= end) onChange(null);
              setPlaying(!playing);
            }}
            className="btn btn-quiet px-3! py-1.5! motion-reduce:hidden"
          >
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      <div
        ref={frame}
        role="slider"
        tabIndex={0}
        aria-label="Time"
        aria-valuemin={start}
        aria-valuemax={end}
        aria-valuenow={Math.round(selected)}
        aria-valuetext={`${label}, ${show(now.temperature)}, ${condition(now.code).label}, ${now.precipitationChance}% chance of rain or snow`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fromPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            fromPointer(event);
        }}
        onKeyDown={(event) => {
          const steps: Record<string, number> = {
            ArrowRight: 1,
            ArrowUp: 1,
            ArrowLeft: -1,
            ArrowDown: -1,
            PageUp: 6,
            PageDown: -6,
          };
          if (event.key === "Home") move(start);
          else if (event.key === "End") move(end);
          else if (event.key in steps) move(selected + steps[event.key] * HOUR);
          else return;
          event.preventDefault();
        }}
        className="relative cursor-ew-resize touch-pan-y select-none rounded-lg"
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <>
            <svg
              aria-hidden="true"
              width={width}
              height={HEIGHT}
              className="absolute inset-0 overflow-visible text-xs"
            >
              {nights.map(([from, to]) => (
                <rect
                  key={from}
                  x={x(from)}
                  width={x(to) - x(from)}
                  y={CURVE.top - 8}
                  height={RAIN.bottom - CURVE.top + 8}
                  rx={6}
                  className="fill-black/25"
                />
              ))}
              {moments
                .slice(0, -1)
                .map((m) =>
                  m.precipitationChance >= 5 ? (
                    <rect
                      key={m.time}
                      x={x(m.time) + 1}
                      width={barWidth}
                      y={
                        RAIN.bottom -
                        ((RAIN.bottom - RAIN.top) * m.precipitationChance) / 100
                      }
                      height={
                        ((RAIN.bottom - RAIN.top) * m.precipitationChance) / 100
                      }
                      rx={2}
                      className="fill-rain"
                    />
                  ) : null,
                )}
              <line
                x1={0}
                x2={width}
                y1={RAIN.bottom + 0.5}
                y2={RAIN.bottom + 0.5}
                className="stroke-line"
              />
              <path
                d={curvePath(moments.map((m) => [x(m.time), y(m.temperature)]))}
                fill="none"
                strokeWidth={2}
                className="stroke-sun"
              />
              {ticks.map((m) => {
                const at = x(m.time);
                if (at < 18 || at > width - 18) return null;
                const midnight = localHour(m.time) === 0;
                return (
                  <text
                    key={m.time}
                    x={at}
                    y={HEIGHT - 8}
                    textAnchor="middle"
                    className={
                      midnight ? "fill-ink font-semibold" : "fill-soft"
                    }
                  >
                    {midnight
                      ? weekday(m.time, timeZone)
                      : hourLabel(m.time, timeZone, prefs.use24Hour)}
                  </text>
                );
              })}
              <line
                x1={x(selected)}
                x2={x(selected)}
                y1={30}
                y2={RAIN.bottom}
                strokeWidth={1.5}
                className="stroke-ink"
              />
              <circle
                cx={x(selected)}
                cy={y(now.temperature)}
                r={7}
                strokeWidth={2.5}
                className="fill-sun stroke-ground"
              />
            </svg>
            <div
              className="absolute top-0 flex h-7.5 items-center justify-center gap-2 rounded-lg bg-ink text-sm font-semibold whitespace-nowrap text-[#14202a] tabular-nums"
              style={{ left: tagLeft, width: tagWidth }}
            >
              <span>{time === null ? "Now" : label}</span>
              <span>{show(now.temperature)}</span>
            </div>
          </>
        )}
      </div>
      <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-soft">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded bg-sun" />
          Temperature, {show(low)} to {show(high)}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-1.5 rounded-xs bg-rain" />
          Chance of rain or snow
          <span className="text-ink tabular-nums">
            {now.precipitationChance}%
          </span>
        </span>
      </p>
    </div>
  );
}
