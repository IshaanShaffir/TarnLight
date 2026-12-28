import { useMemo, useRef } from "react";
import { css, skyAt } from "@/lib/sky";
import { positionAt, stepAt, type Walk } from "@/lib/trails";
import {
  conditionsAt,
  HAZARDS,
  type Hazard,
  hazardAt,
  type TrailForecast,
} from "@/lib/trailWeather";
import { hourLabel, type Preferences } from "@/lib/units";

const STEP = 300;

interface Props {
  forecast: TrailForecast;
  walk: Walk;
  latitude: number;
  longitude: number;
  /** Epoch seconds. */
  from: number;
  until: number;
  start: number;
  time: number;
  valueText: string;
  prefs: Preferences;
  onChange: (time: number) => void;
}

/**
 * One day as a strip of sky. The shape on it is the walk: how high you'd be at each
 * hour, coloured by the weather you'd be standing in.
 */
export function DayTrack(props: Props) {
  const { forecast, walk, latitude, longitude, from, until, start, time } =
    props;
  const { valueText, prefs, onChange } = props;
  const track = useRef<HTMLDivElement>(null);
  const span = until - from;
  const percent = (epoch: number) => ((epoch - from) / span) * 100;

  const sky = useMemo(() => {
    const stops = Array.from({ length: 25 }, (_, i) => {
      const epoch = from + (span * i) / 24;
      const c = conditionsAt(forecast, epoch, walk.steps[0][1]);
      const { zenith, middle } = skyAt({
        epoch,
        latitude,
        longitude,
        cloud: c.cloud,
        code: c.code,
        windSpeed: 0,
        windDirection: 0,
        temperature: c.temperature,
      });
      return css([0, 1, 2].map((k) => (zenith[k] + middle[k]) / 2) as never);
    });
    return `linear-gradient(to right, ${stops.join(",")})`;
  }, [forecast, walk, latitude, longitude, from, span]);

  const shapes = useMemo(() => {
    const heights = walk.steps.map((s) => s[1]);
    const low = Math.min(...heights);
    const rise = walk.steps[walk.top][1] - low || 1;
    const COUNT = 160;
    const points = Array.from({ length: COUNT + 1 }, (_, i) => {
      const elapsed = (walk.duration * i) / COUNT;
      const [, elevation] = stepAt(walk, positionAt(walk, elapsed).index);
      const epoch = start + elapsed;
      return {
        x: ((epoch - from) / span) * 100,
        y: 92 - ((elevation - low) / rise) * 66,
        hazard: hazardAt(conditionsAt(forecast, epoch, elevation), elevation),
      };
    });
    const runs: { hazard: Hazard; line: string; area: string }[] = [];
    let first = 0;
    for (let i = 1; i <= COUNT; i++) {
      if (i < COUNT && points[i].hazard === points[first].hazard) continue;
      const line = points
        .slice(first, i + 1)
        .map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`)
        .join("L");
      runs.push({
        hazard: points[first].hazard,
        line: `M${line}`,
        area: `M${points[first].x.toFixed(2)} 100L${line}L${points[i].x.toFixed(2)} 100Z`,
      });
      first = i;
    }
    return runs;
  }, [forecast, walk, from, span, start]);

  const move = (clientX: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    const at = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    onChange(from + Math.round((at * span) / STEP) * STEP);
  };
  const hours = Array.from(
    { length: Math.ceil(span / 10_800) - 1 },
    (_, i) => from + (i + 1) * 10_800,
  );

  return (
    <div>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Time of day"
        aria-valuemin={from}
        aria-valuemax={until}
        aria-valuenow={time}
        aria-valuetext={valueText}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          move(event.clientX);
        }}
        onPointerMove={(event) => {
          if (event.buttons) move(event.clientX);
        }}
        onKeyDown={(event) => {
          const steps: Record<string, number> = {
            ArrowLeft: -900,
            ArrowDown: -900,
            ArrowRight: 900,
            ArrowUp: 900,
            PageDown: -3600,
            PageUp: 3600,
            Home: from - time,
            End: until - time,
          };
          const step = steps[event.key];
          if (step === undefined) return;
          event.preventDefault();
          onChange(Math.min(until, Math.max(from, time + step)));
        }}
        className="relative h-20 cursor-ew-resize touch-none rounded-xl sm:h-24"
        style={{ background: sky }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full rounded-xl"
        >
          {shapes.map(({ hazard, line, area }) => {
            const color = css(
              HAZARDS.find((h) => h.key === hazard)?.color ?? [1, 1, 1],
            );
            return (
              <g key={line}>
                <path d={area} fill="rgb(6 14 24 / 0.62)" />
                <path
                  d={line}
                  fill="none"
                  stroke={color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
        <div
          aria-hidden
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink shadow-[0_0_0_1px_rgb(6_14_24/0.5)]"
          style={{ left: `${percent(time)}%` }}
        >
          <span className="absolute -top-1.5 left-1/2 size-4 -translate-x-1/2 rounded-full border-2 border-[#0a141d] bg-ink" />
        </div>
      </div>
      <div aria-hidden className="relative mt-1.5 h-5 text-sm text-soft">
        {hours.map((epoch, i) => (
          <span
            key={epoch}
            className={`absolute -translate-x-1/2 whitespace-nowrap ${i % 2 ? "" : "max-sm:hidden"}`}
            style={{ left: `${percent(epoch)}%` }}
          >
            {hourLabel(epoch, forecast.timeZone, prefs.use24Hour)}
          </span>
        ))}
      </div>
    </div>
  );
}
