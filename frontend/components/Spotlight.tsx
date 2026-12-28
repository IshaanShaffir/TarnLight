"use client";

import { type ReactNode, useId, useRef, useState } from "react";
import { moonPhase, phaseName, sunPosition } from "@/lib/sky";
import {
  clock,
  compass,
  dateKey,
  distance,
  type Preferences,
  wind,
} from "@/lib/units";
import { useCanvas } from "@/lib/useCanvas";
import {
  type Forecast,
  type Moment,
  momentAt,
  type Place,
} from "@/lib/weather";

/** One reading: a large picture of it, the number, and what it means. */
function Instrument({
  value,
  unit,
  note,
  children,
}: {
  value: ReactNode;
  unit?: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="rise flex flex-1 flex-col">
      <div className="relative my-5 min-h-52 flex-1">{children}</div>
      <p className="relative text-[1.7rem] font-medium tabular-nums sm:text-4xl">
        {value}
        {unit && <span className="ml-1.5 text-xl text-ink/85">{unit}</span>}
      </p>
      {note && <p className="relative mt-1 text-lg text-ink/85">{note}</p>}
    </div>
  );
}

/** A point on a circle, with 0° at the top and angles running clockwise. */
const polar = (cx: number, cy: number, r: number, degrees: number) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
};
const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  return `M${x1.toFixed(2)},${y1.toFixed(2)}A${r},${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
};

function SunPath({
  epoch,
  place,
  forecast,
  prefs,
}: {
  epoch: number;
  place: Place;
  forecast: Forecast;
  prefs: Preferences;
}) {
  const { days, timeZone } = forecast;
  const key = dateKey(epoch, timeZone);
  const day = days.find((d) => dateKey(d.time, timeZone) === key) ?? days[0];
  const clip = useId();

  const W = 500;
  const H = 105;
  const start = day.time - 43200;
  const x = (time: number) =>
    Math.max(0, Math.min(1, (time - start) / 86400)) * W;
  const altitude = (time: number) =>
    sunPosition(time, place.latitude, place.longitude).altitude;
  const samples = Array.from({ length: 49 }, (_, i) => start + i * 1800);
  const heights = samples.map(altitude);
  const top = Math.max(...heights, 5);
  const bottom = Math.min(...heights, -5);
  const y = (a: number) => 14 + ((top - a) / (top - bottom)) * (H - 28);
  const path = samples
    .map(
      (time, i) =>
        `${i ? "L" : "M"}${x(time).toFixed(1)},${y(heights[i]).toFixed(1)}`,
    )
    .join("");
  const now = altitude(epoch);
  const time = (t: number) => clock(t, timeZone, prefs.use24Hour);
  const daylight = Math.max(0, day.sunset - day.sunrise);

  return (
    <Instrument
      value={`${time(day.sunrise)} to ${time(day.sunset)}`}
      note={`${Math.floor(daylight / 3600)} h ${Math.round((daylight % 3600) / 60)} min of daylight`}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible *:[vector-effect:non-scaling-stroke]"
      >
        <clipPath id={clip}>
          <rect width={W} height={y(0)} />
        </clipPath>
        <path
          d={`${path}L${W},${H}L0,${H}Z`}
          clipPath={`url(#${clip})`}
          className="fill-sun/15"
        />
        <path d={path} fill="none" strokeWidth={2} className="stroke-line" />
        <path
          d={path}
          fill="none"
          strokeWidth={2.5}
          clipPath={`url(#${clip})`}
          className="stroke-sun"
        />
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-line" />
      </svg>
      <span
        aria-hidden
        className={`absolute size-5 -translate-1/2 rounded-full border-3 ${now > 0 ? "border-ground bg-sun shadow-[0_0_0_0.6rem] shadow-sun/25" : "border-soft bg-ground"}`}
        style={{
          left: `${(x(epoch) / W) * 100}%`,
          top: `${(y(now) / H) * 100}%`,
        }}
      />
    </Instrument>
  );
}

function Moon({ epoch, latitude }: { epoch: number; latitude: number }) {
  const phase = moonPhase(epoch);
  const lit = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  const waxing = phase < 0.5;
  const R = 40;
  // The lit part is a half disc plus or minus a half ellipse.
  const bulge = R * Math.abs(Math.cos(phase * 2 * Math.PI));
  const limb = waxing ? 1 : 0;
  const inner = lit > 0.5 ? limb : 1 - limb;
  return (
    <Instrument
      value={Math.round(lit * 100)}
      unit="% lit"
      note={phaseName(phase)}
    >
      <svg
        aria-hidden="true"
        viewBox="-50 -50 100 100"
        // South of the equator the moon looks upside down.
        className={`absolute inset-0 size-full ${latitude < 0 ? "rotate-180" : ""}`}
      >
        <circle r={R + 7} className="fill-ink/5" />
        <circle r={R} className="fill-[#1a2836]" />
        <path
          d={`M0,${-R}A${R},${R} 0 0 ${limb} 0,${R}A${bulge},${R} 0 0 ${inner} 0,${-R}Z`}
          className="fill-[#ece8da]"
        />
        <g className="fill-black/10">
          <circle cx={-12} cy={-14} r={9} />
          <circle cx={13} cy={-4} r={6} />
          <circle cx={-6} cy={15} r={7} />
          <circle cx={18} cy={18} r={4} />
        </g>
      </svg>
    </Instrument>
  );
}

function Wind({ moment, prefs }: { moment: Moment; prefs: Preferences }) {
  const breeze = wind(moment.windSpeed, prefs.windSpeedUnit);
  const specks = useRef<{ x: number; y: number; pace: number }[]>([]);

  const canvas = useCanvas(({ context, width, height, dt }) => {
    if (!specks.current.length) {
      // Spread evenly by the golden ratio, so there are no clumps or gaps.
      specks.current = Array.from({ length: 46 }, (_, i) => ({
        x: (i * 0.618) % 1,
        y: (i * 0.3247) % 1,
        pace: 0.6 + ((i * 0.7548) % 1) * 0.8,
      }));
    }
    const heading = ((moment.windDirection + 180) * Math.PI) / 180;
    const vx = Math.sin(heading);
    const vy = -Math.cos(heading);
    const speed = 12 + moment.windSpeed * 16;
    const wrap = (n: number) => n - Math.floor(n);
    context.lineCap = "round";
    context.lineWidth = 1.6;
    for (const speck of specks.current) {
      speck.x = wrap(speck.x + (vx * speed * speck.pace * dt) / width);
      speck.y = wrap(speck.y + (vy * speed * speck.pace * dt) / height);
      const px = speck.x * width;
      const py = speck.y * height;
      const tail = 5 + Math.min(moment.windSpeed, 25) * 1.7 * speck.pace;
      // Fade near the edges, where specks wrap round.
      const edge = Math.min(px, width - px, py, height - py) / 24;
      context.strokeStyle = `rgb(246 243 236 / ${Math.max(0, Math.min(1, edge)) * 0.5 * speck.pace})`;
      context.beginPath();
      context.moveTo(px, py);
      context.lineTo(px - vx * tail, py - vy * tail);
      context.stroke();
    }
  });

  return (
    <Instrument
      value={breeze.value}
      unit={breeze.label}
      note={`From the ${compass(moment.windDirection)}`}
    >
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <svg
        aria-hidden="true"
        viewBox="-50 -50 100 100"
        className="absolute inset-0 size-full"
      >
        <circle r={40} fill="none" className="stroke-line" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line
            key={angle}
            y1={-40}
            y2={angle % 90 ? -37 : -33}
            transform={`rotate(${angle})`}
            className="stroke-soft"
          />
        ))}
        <g
          className="glide fill-sun"
          style={{ rotate: `${moment.windDirection + 180}deg` }}
        >
          <path d="M0,-27 9,15 0,9 -9,15Z" />
        </g>
      </svg>
    </Instrument>
  );
}

/** Two copies side by side, so sliding by half its width loops without a seam. */
const WAVE = `M0,6${"q10,-6 20,0t20,0".repeat(10)}V200H0Z`;

function Humidity({ moment }: { moment: Moment }) {
  const level = moment.humidity;
  return (
    <Instrument
      value={level}
      unit="%"
      note={level < 30 ? "Dry" : level < 65 ? "Comfortable" : "Damp"}
    >
      <div
        aria-hidden
        className="glide absolute -inset-x-5 -bottom-32 h-[calc(100%+8rem)]"
        // The tank's floor sits below the reading, so text stays clear of the surface.
        style={{ transform: `translateY(${(100 - level) * 0.55}%)` }}
      >
        {[0.14, 0.2].map((opacity, i) => (
          <svg
            key={opacity}
            aria-hidden="true"
            viewBox="0 0 400 200"
            preserveAspectRatio="none"
            className="wave absolute inset-y-0 left-0 h-full w-[200%] fill-rain"
            style={{
              opacity,
              top: `${i * 0.4}rem`,
              animationDuration: `${7 + i * 4}s`,
              animationDirection: i ? "reverse" : "normal",
            }}
          >
            <path d={WAVE} />
          </svg>
        ))}
      </div>
    </Instrument>
  );
}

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

function Uv({ moment }: { moment: Moment }) {
  const uv = Math.round(moment.uv);
  const steps = Array.from({ length: 11 }, (_, i) => i);
  return (
    <Instrument value={uv} note={uvLevel(uv)}>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 62"
        className="absolute inset-0 size-full"
      >
        {steps.map((i) => (
          <path
            key={i}
            d={arc(50, 54, 40, -88 + i * 16, -75 + i * 16)}
            fill="none"
            strokeWidth={9}
            className={`transition-[stroke] duration-300 ${i < uv ? "stroke-sun" : "stroke-line"}`}
          />
        ))}
      </svg>
    </Instrument>
  );
}

function Pressure({
  moment,
  forecast,
}: {
  moment: Moment;
  forecast: Forecast;
}) {
  const later = momentAt(forecast.moments, moment.time + 3 * 3600);
  const change = later.pressure - moment.pressure;
  const swing = Math.max(
    -120,
    Math.min(120, ((moment.pressure - 1013) / 40) * 120),
  );
  return (
    <Instrument
      value={Math.round(moment.pressure)}
      unit="hPa"
      note={change > 1 ? "Rising" : change < -1 ? "Falling" : "Steady"}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 84"
        className="absolute inset-0 size-full"
      >
        {Array.from({ length: 25 }, (_, i) => {
          const angle = -120 + i * 10;
          const [x1, y1] = polar(50, 50, 40, angle);
          const [x2, y2] = polar(50, 50, i % 6 ? 36 : 32, angle);
          return (
            <line
              key={angle}
              x1={x1.toFixed(2)}
              y1={y1.toFixed(2)}
              x2={x2.toFixed(2)}
              y2={y2.toFixed(2)}
              className="stroke-soft"
            />
          );
        })}
        <g
          className="glide"
          style={{ rotate: `${swing}deg`, transformOrigin: "50px 50px" }}
        >
          <path d="M50,17 53,52 47,52Z" className="fill-sun" />
        </g>
        <circle cx={50} cy={50} r={5} className="fill-ink" />
      </svg>
    </Instrument>
  );
}

function Visibility({ moment, prefs }: { moment: Moment; prefs: Preferences }) {
  const view = distance(moment.visibility, prefs.windSpeedUnit);
  const km = moment.visibility / 1000;
  // Each ridge stands for a distance. It fades out as the air stops you seeing that far.
  const ridges = [
    { km: 20, d: "M0,34 16,20 30,30 46,10 62,28 78,16 100,32V70H0Z" },
    { km: 10, d: "M0,42 20,30 38,42 58,26 76,40 100,28V70H0Z" },
    { km: 4, d: "M0,50 24,42 46,52 70,40 100,50V70H0Z" },
    { km: 1, d: "M0,60 30,54 62,61 100,55V70H0Z" },
  ];
  return (
    <Instrument
      value={view.value}
      unit={view.label}
      note={
        km >= 10 ? "Clear" : km >= 4 ? "Hazy" : km >= 1 ? "Poor" : "Very poor"
      }
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 70"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full rounded-lg"
      >
        {ridges.map((ridge, i) => (
          <path
            key={ridge.km}
            d={ridge.d}
            className="fill-rain transition-opacity duration-500"
            style={{
              opacity:
                Math.min(1, Math.max(0.05, km / ridge.km)) * (0.28 + i * 0.2),
            }}
          />
        ))}
      </svg>
    </Instrument>
  );
}

const READINGS = [
  ["sun", "Sun"],
  ["wind", "Wind"],
  ["humidity", "Humidity"],
  ["uv", "UV"],
  ["pressure", "Pressure"],
  ["visibility", "Visibility"],
  ["moon", "Moon"],
] as const;
type Reading = (typeof READINGS)[number][0];

/** The reading most worth knowing about right now. */
function mostNotable(moment: Moment, altitude: number): Reading {
  if (moment.windSpeed >= 10) return "wind";
  if (moment.visibility < 4000) return "visibility";
  if (moment.uv >= 6) return "uv";
  if (moment.humidity >= 85 && moment.temperature >= 22) return "humidity";
  return altitude > -6 ? "sun" : "moon";
}

/** Shows one reading at a time, starting with the one that matters most. */
export function Spotlight({
  place,
  epoch,
  moment,
  forecast,
  prefs,
}: {
  place: Place;
  epoch: number;
  moment: Moment;
  forecast: Forecast;
  prefs: Preferences;
}) {
  // Decided once, so the panel doesn't change by itself while the timeline moves.
  const [reading, setReading] = useState<Reading>(() =>
    mostNotable(
      moment,
      sunPosition(epoch, place.latitude, place.longitude).altitude,
    ),
  );
  return (
    <section className="frame flex flex-col overflow-hidden p-5 lg:min-h-120">
      <h2 className="text-lg font-semibold">A closer look</h2>
      <fieldset className="relative z-10 mt-3 flex flex-wrap gap-1.5">
        <legend className="sr-only">Reading</legend>
        {READINGS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={reading === id}
            onClick={() => setReading(id)}
            className={`rounded-full px-3 py-1.5 font-medium transition-colors ${reading === id ? "bg-ink text-ground" : "bg-lift hover:bg-ink/15"}`}
          >
            {name}
          </button>
        ))}
      </fieldset>
      {reading === "sun" && (
        <SunPath
          epoch={epoch}
          place={place}
          forecast={forecast}
          prefs={prefs}
        />
      )}
      {reading === "wind" && <Wind moment={moment} prefs={prefs} />}
      {reading === "humidity" && <Humidity moment={moment} />}
      {reading === "uv" && <Uv moment={moment} />}
      {reading === "pressure" && (
        <Pressure moment={moment} forecast={forecast} />
      )}
      {reading === "visibility" && <Visibility moment={moment} prefs={prefs} />}
      {reading === "moon" && <Moon epoch={epoch} latitude={place.latitude} />}
    </section>
  );
}
