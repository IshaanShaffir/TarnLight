import Link from "next/link";
import { FAMOUS, type FamousTrail } from "@/lib/famousTrails";
import { css, type SkyState, skyGradient } from "@/lib/sky";
import { SAMPLES, type Skyline, unpack } from "@/lib/skyline";
import { degrees, type Preferences } from "@/lib/units";
import { condition, type Glance } from "@/lib/weather";
import { WeatherIcon } from "./Icon";

/** The part of a ridge around its summit, as a filled shape. */
function ridge(skyline: Skyline, layer: number) {
  const STEPS = 48;
  const points = Array.from({ length: STEPS + 1 }, (_, i) => {
    const at = Math.round(SAMPLES / 2 + ((i / STEPS) * 2 - 1) * SAMPLES * 0.16);
    const height = unpack(skyline[layer * SAMPLES + at]);
    return `${((i / STEPS) * 100).toFixed(1)},${(62 - height * 78).toFixed(1)}`;
  });
  return `M0,80L${points.join(" ")}L100,80Z`;
}

function Card({
  famous,
  sky,
  skyline,
  glance,
  prefs,
  shown,
  running,
  onPreview,
  order,
}: {
  famous: FamousTrail;
  sky: SkyState;
  skyline?: Skyline;
  glance?: Glance;
  prefs: Preferences;
  shown: boolean;
  running: boolean;
  onPreview: (on: boolean) => void;
  order: number;
}) {
  const bySun = sky.sun[1] > 0;
  const [x, y] = bySun ? sky.sun : sky.moon;
  const shades = [0.75, 0.62, 0.48];
  return (
    <li
      className="frame rise group overflow-hidden"
      style={
        {
          backgroundImage: skyGradient(sky),
          "--i": order + 3,
        } as React.CSSProperties
      }
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 80"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110"
      >
        {y > 0 && (
          <g
            transform={`translate(${52 + x * 38} ${54 - y * 44})`}
            opacity={1 - sky.cloud * 0.7}
          >
            <circle
              r={11}
              fill={bySun ? "#ffd98f" : "#cdd9ee"}
              opacity={0.25}
            />
            <circle r={4.5} fill={bySun ? "#ffe9bd" : "#e9e7dc"} />
          </g>
        )}
        {skyline &&
          shades.map((shade, layer) => (
            <path
              key={shade}
              d={ridge(skyline, layer)}
              fill={css(sky.middle)}
              style={{ filter: `brightness(${shade})` }}
            />
          ))}
        {skyline && <path d={ridge(skyline, 3)} fill={css(sky.ground)} />}
      </svg>
      <Link
        href={`/trails/${famous.id}`}
        onPointerEnter={(event) =>
          event.pointerType === "mouse" && onPreview(true)
        }
        onPointerLeave={(event) =>
          event.pointerType === "mouse" && onPreview(false)
        }
        onFocus={() => onPreview(true)}
        onBlur={() => onPreview(false)}
        className="relative flex min-h-36 flex-col justify-between bg-[linear-gradient(rgb(6_14_24/0.66),rgb(6_14_24/0.3)_55%,rgb(6_14_24/0.62))] p-3.5"
      >
        <span className="block">
          <span className="block truncate font-semibold">{famous.trail}</span>
          <span className="block truncate text-sm">{famous.where}</span>
        </span>
        {glance && (
          <span className="flex items-end justify-between">
            <span className="text-2xl font-medium tabular-nums">
              {degrees(glance.temperature, prefs.temperatureUnit)}
            </span>
            <WeatherIcon
              kind={condition(glance.code).kind}
              isDay={glance.isDay}
              className="size-6"
            />
            <span className="sr-only">{condition(glance.code).label}</span>
          </span>
        )}
        {/* Fills while this one is on the horizon */}
        {shown && (
          <span
            aria-hidden
            className={`absolute inset-x-0 bottom-0 h-1 origin-left bg-sun ${running ? "fill-up" : ""}`}
          />
        )}
      </Link>
    </li>
  );
}

export function TrailCards({
  skies,
  skylines,
  glances,
  prefs,
  shown,
  running,
  onPreview,
}: {
  skies: SkyState[];
  skylines?: Skyline[];
  glances?: Glance[];
  prefs: Preferences;
  /** Which one is on the horizon, if any. */
  shown: number | null;
  /** Whether the next one is on its way. */
  running: boolean;
  onPreview: (index: number | null) => void;
}) {
  return (
    <ul className="grid gap-3 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:scroll-px-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-2 max-sm:*:w-40 max-sm:*:shrink-0 max-sm:*:snap-start sm:grid-cols-4 xl:grid-cols-8">
      {FAMOUS.map((famous, i) => (
        <Card
          key={famous.id}
          famous={famous}
          sky={skies[i]}
          skyline={skylines?.[i]}
          glance={glances?.[i]}
          prefs={prefs}
          shown={i === shown}
          running={running}
          onPreview={(on) => onPreview(on ? i : null)}
          order={i}
        />
      ))}
    </ul>
  );
}
