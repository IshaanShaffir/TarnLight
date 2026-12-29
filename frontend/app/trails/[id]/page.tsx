"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { DayTrack } from "@/components/mountain/DayTrack";
import {
  loadScene,
  MountainView,
  type Tag,
} from "@/components/mountain/MountainView";
import type { Weather } from "@/components/mountain/scene";
import { UnitToggle } from "@/components/UnitToggle";
import { moonPhase, moonPosition, skyAt, sunPosition } from "@/lib/sky";
import { loadImagery, loadTerrain, type Terrain, toLocal } from "@/lib/terrain";
import {
  fetchTrail,
  frameFor,
  type Landmark,
  planWalk,
  positionAt,
  stepAt,
  type Walk,
} from "@/lib/trails";
import {
  type Conditions,
  conditionsAt,
  fetchTrailForecast,
  HAZARDS,
  hazardsAlong,
  meltLine,
  snowLine,
  type TrailForecast,
  walkOutlook,
} from "@/lib/trailWeather";
import {
  clock,
  compass,
  degrees,
  distance,
  height,
  weekday,
  wind,
} from "@/lib/units";
import { usePreferences } from "@/lib/usePreferences";
import { condition } from "@/lib/weather";

const DAY = 86_400;
/** Seconds of walking for each second of playing. */
const PLAY_SPEED = 1500;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** From forecast numbers to what the scene should look like. */
function weatherFor(
  forecast: TrailForecast,
  place: { latitude: number; longitude: number },
  epoch: number,
  elevation: number,
): Weather {
  const c = conditionsAt(forecast, epoch, elevation);
  const { latitude, longitude } = place;
  const sky = skyAt({
    epoch,
    latitude,
    longitude,
    cloud: c.cloud,
    code: c.code,
    windSpeed: c.wind,
    windDirection: c.windDirection,
    temperature: c.temperature,
  });
  const falling = c.rain >= 0.05 ? clamp(0.22 + c.rain / 5) : 0;
  const from = (c.windDirection * Math.PI) / 180;
  const phase = moonPhase(epoch);
  return {
    zenith: sky.zenith,
    middle: sky.middle,
    horizon: sky.horizon,
    cloudLit: sky.cloudLit,
    cloudShade: sky.cloudShade,
    sun: sunPosition(epoch, latitude, longitude).direction,
    moon: moonPosition(epoch, latitude, longitude).direction,
    cloud: sky.cloud,
    lowCloud: clamp(Math.max(c.lowCloud / 100, falling ? 0.7 : 0)),
    highCloud: clamp(Math.max(c.highCloud, c.cloud * 0.8) / 100),
    fog: Math.max(sky.fog, clamp((1500 - c.visibility) / 1200) * 0.8),
    daylight: sky.daylight,
    stars: sky.stars,
    moonlight:
      (0.5 - Math.cos(phase * 2 * Math.PI) / 2) *
      (1 - sky.daylight) *
      (1 - sky.cloud * 0.8),
    rain: falling,
    snow: falling,
    storm: sky.storm,
    // Cloud forms about 125 m up for each degree between the air and its dew point
    cloudBase: elevation + Math.max(0, c.temperature - c.dewPoint) * 125 + 150,
    snowLine: snowLine(forecast, epoch),
    meltLine: meltLine(c),
    visibility: Math.max(c.visibility, 1500),
    wind: [-Math.sin(from) * c.wind, Math.cos(from) * c.wind],
  };
}

/** The peaks worth naming: tall ones, and ones close to the trail. */
function pickTags(
  landmarks: Landmark[],
  walk: Walk,
  view: Awaited<ReturnType<typeof loadTerrain>>,
  tall: (metres: number) => string,
): Tag[] {
  const reach = view.size * 0.38;
  const [sx, , sz] = walk.steps[0];
  const top = walk.steps[walk.top];
  const near = landmarks
    .map((mark) => {
      const [x, z] = toLocal(mark.latitude, mark.longitude, view);
      const away = Math.min(
        ...walk.steps
          .filter((_, i) => i % 8 === 0)
          .map((s) => Math.hypot(s[0] - x, s[2] - z)),
      );
      return { ...mark, x, z, away };
    })
    .filter(({ x, z }) => Math.hypot(x, z) < reach)
    .sort((a, b) => a.away - b.away)
    .slice(0, 14);
  return [
    { name: "Start", x: sx, z: sz },
    { name: "High point", detail: tall(top[1]), x: top[0], z: top[2] },
    ...near.map(({ name, x, z }) => ({ name, x, z })),
  ];
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="font-medium whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  );
}

export default function TrailPage() {
  const { id } = useParams<{ id: string }>();
  const { preferences: prefs } = usePreferences();
  const [picked, setPicked] = useState<number | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  // The view keeps the trail between the heading and the controls.
  const [insets, setInsets] = useState<[number, number, number]>([0, 0, 0]);
  const heading = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const measure = new ResizeObserver(() =>
      setInsets([
        heading.current?.offsetHeight ?? 0,
        controls.current?.offsetHeight ?? 0,
        heading.current?.querySelector("h1")?.parentElement?.offsetWidth ?? 0,
      ]),
    );
    if (heading.current) measure.observe(heading.current);
    if (controls.current) measure.observe(controls.current);
    return () => measure.disconnect();
  }, []);

  useEffect(() => {
    loadScene().catch(() => null);
  }, []);

  const lasting = { staleTime: Number.POSITIVE_INFINITY, retry: 1 };
  const land = useQuery({
    queryKey: ["trail", id],
    ...lasting,
    queryFn: async ({ signal }) => {
      const trail = await fetchTrail(id, signal);
      const { centre, size } = frameFor(trail.points);
      const coarse = matchMedia("(pointer: coarse)").matches;
      const [terrain, far] = await Promise.all([
        loadTerrain(centre, size, coarse ? 448 : 640, signal),
        // Only scenery, so the trail opens without it if it has to
        loadTerrain(centre, size * 5, coarse ? 320 : 512, signal).catch(
          () => null,
        ),
      ]);
      return { trail, terrain, far, walk: planWalk(trail.points, terrain) };
    },
  });
  const { trail, terrain, far, walk } = land.data ?? {};
  // The slowest part, so the mountain doesn't wait for it
  const { data: photos } = useQuery({
    queryKey: ["trail photos", id],
    ...lasting,
    enabled: Boolean(terrain),
    queryFn: ({ signal }) => {
      const { latitude, longitude, size } = terrain as Terrain;
      const coarse = matchMedia("(pointer: coarse)").matches;
      const centre = { latitude, longitude };
      return Promise.all([
        loadImagery(centre, size, coarse ? 1024 : 2048, signal),
        loadImagery(centre, size * 5, coarse ? 768 : 1536, signal),
      ]);
    },
  });
  const outlook = useQuery({
    queryKey: ["trail forecast", id],
    enabled: Boolean(walk && terrain),
    refetchInterval: 30 * 60_000,
    queryFn: ({ signal }) =>
      fetchTrailForecast(walk as Walk, terrain as never, signal),
  });
  const forecast = outlook.data;

  useEffect(() => {
    if (trail) document.title = `${trail.name} | TarnLight`;
  }, [trail]);

  const midnight = forecast?.levels[0].hours[0].time ?? 0;
  const days = forecast ? Math.floor(forecast.levels[0].hours.length / 24) : 0;
  const checked = Math.floor(outlook.dataUpdatedAt / 1000);
  /** Long walks start early, short ones after breakfast. */
  const hour = !walk || walk.duration > 7 * 3600 ? 6 : 8;
  /** The usual hour, or now if that's already gone by today. */
  const setOff = (i: number) => {
    const usual = midnight + i * DAY + hour * 3600;
    return i === 0 && checked > usual ? Math.ceil(checked / 900) * 900 : usual;
  };
  // Opens today if there's light left to finish in, or else on the next morning.
  const opening = useMemo(() => {
    if (!terrain || !walk || !midnight) return midnight;
    const { latitude, longitude } = terrain;
    const light = (epoch: number) =>
      sunPosition(epoch, latitude, longitude).altitude;
    const usual = midnight + hour * 3600;
    if (
      checked > usual &&
      walk.duration < DAY / 2 &&
      light(checked + walk.duration) > 0
    )
      return checked;
    const next = checked < usual ? usual : usual + DAY;
    for (let t = next; t < next + DAY / 4; t += 900) if (light(t) > 9) return t;
    return next;
  }, [terrain, walk, midnight, checked, hour]);
  const time = picked ?? opening;
  const chosen =
    day ?? Math.min(days - 1, Math.max(0, Math.floor((time - midnight) / DAY)));
  const from = midnight + chosen * DAY;
  const start = setOff(chosen);
  const finish = start + (walk?.duration ?? 0);
  const last = midnight + days * DAY - 3600;
  const until = Math.min(last, Math.max(from + DAY, finish + 3600));

  // Playing walks the trail, and starts over from the trailhead once it's done.
  useEffect(() => {
    if (!playing) return;
    let handle = 0;
    let before = 0;
    const end = Math.min(finish, until);
    const tick = (stamp: number) => {
      const passed = before ? Math.min(0.1, (stamp - before) / 1000) : 0;
      before = stamp;
      setPicked((t) => {
        const next = (t ?? start) + passed * PLAY_SPEED;
        return Math.min(end, next);
      });
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [playing, start, finish, until]);
  const over = playing && time >= Math.min(finish, until);
  useEffect(() => {
    if (over) setPlaying(false);
  }, [over]);

  const position = walk && positionAt(walk, time - start);
  const index = position?.index ?? 0;
  const here = walk && stepAt(walk, index);
  const elevation = here?.[1] ?? 0;
  const c: Conditions | undefined =
    forecast && conditionsAt(forecast, time, elevation);

  // The scene fades between weathers by itself, so a few updates a minute of walk do.
  const moment = Math.round(time / 120) * 120;
  const band = Math.round(elevation / 25) * 25;
  const weather = useMemo(
    () =>
      forecast && terrain
        ? weatherFor(forecast, terrain, moment, band)
        : undefined,
    [forecast, terrain, moment, band],
  );
  const hazards = useMemo(
    () => (forecast && walk ? hazardsAlong(forecast, walk, start) : []),
    [forecast, walk, start],
  );
  const tints = useMemo(
    () =>
      hazards.map((h) => {
        const { color } = HAZARDS.find((x) => x.key === h) ?? HAZARDS[0];
        return [...color] as [number, number, number];
      }),
    [hazards],
  );
  const unit = prefs.windSpeedUnit;
  const tags = useMemo(
    () =>
      trail && walk && terrain
        ? pickTags(trail.landmarks, walk, terrain, (m) => height(m, unit))
        : [],
    [trail, walk, terrain, unit],
  );

  const at = (epoch: number) =>
    clock(epoch, forecast?.timeZone ?? "UTC", prefs.use24Hour);
  const miles = (metres: number) => {
    const { value, label } = distance(metres, unit);
    return `${value} ${label}`;
  };
  const hours = (seconds: number) => {
    const half = Math.round(seconds / 1800) / 2;
    return half < 1 ? `${Math.round(seconds / 60)} min` : `${half} hours`;
  };

  const problem = land.isError || outlook.isError;
  const breeze = c && wind(c.wind, unit);
  const pushing = c && wind(c.gusts, unit);
  const walked =
    walk && position
      ? position.returning
        ? walk.length * 2 - index * walk.spacing
        : index * walk.spacing
      : 0;
  const whereabouts =
    time < start
      ? `Setting off at ${at(start)}`
      : time >= finish
        ? "Walk finished"
        : `${miles(walked)} in, ${height(elevation, unit)} up`;

  return (
    <div className="relative isolate flex h-svh min-h-120 flex-col justify-between overflow-hidden">
      <div className="absolute inset-0 -z-10">
        {terrain && walk && weather && far !== undefined && (
          <MountainView
            label={`3D view of ${trail?.name}. Use the arrow keys to turn it, plus and minus to zoom.`}
            terrain={terrain}
            walk={walk}
            photos={photos}
            far={far}
            insets={insets}
            weather={weather}
            walker={index}
            tints={tints}
            tags={tags}
            following={playing}
          />
        )}
      </div>

      <div
        ref={heading}
        className="pointer-events-none relative px-4 pt-4 pb-10 sm:px-6 lg:px-8"
      >
        {/* Shade behind the text, which has to read over bright snow. */}
        <div className="absolute inset-x-0 top-0 -bottom-16 -z-10 bg-linear-to-b from-[rgb(6_14_24/0.8)] via-[rgb(6_14_24/0.7)] via-65% to-transparent sm:bg-[radial-gradient(82rem_150%_at_0%_0%,rgb(6_14_24/0.86),rgb(6_14_24/0.74)_50%,transparent_82%)] sm:[mask-image:linear-gradient(#000_65%,transparent)]" />
        <header className="pointer-events-auto flex items-center justify-between gap-4">
          <Link
            href="/trails"
            className="-ml-1 flex items-center gap-1.5 font-medium"
          >
            <Icon name="back" className="size-4.5" />
            Trails
          </Link>
          <UnitToggle />
        </header>
        {trail && walk ? (
          <div className="mt-3 w-fit max-w-xl">
            <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-4xl">
              {trail.name}
            </h1>
            <p className="mt-1">
              {miles(walk.length * (walk.returns ? 2 : 1))}
              {walk.returns ? " there and back" : ""},{" "}
              {height(walk.climb, unit)} of climbing, about{" "}
              {hours(walk.duration)}
            </p>
            {trail.cut > 500 && (
              <p className="mt-1 text-sm">
                Showing the first {miles(walk.length)}. The whole route is{" "}
                {miles(walk.length + trail.cut)}.
              </p>
            )}
            {forecast && (
              <p className="mt-3 text-lg font-medium text-pretty sm:text-xl">
                {walkOutlook(forecast, walk, start, prefs, at, (m) =>
                  height(m, unit),
                )}
              </p>
            )}
          </div>
        ) : null}
      </div>

      {problem ? (
        <div role="alert" className="mx-auto max-w-md px-6 text-center">
          <p className="text-2xl font-medium">
            {land.isError
              ? "This trail didn't load."
              : "The forecast didn't load for this trail."}
          </p>
          <p className="mt-2 text-soft">
            {land.isError
              ? "The free map server may be busy, or the trail may have no mapped path."
              : "Give it a moment and try again."}
          </p>
          <button
            type="button"
            onClick={() => (land.isError ? land.refetch() : outlook.refetch())}
            className="btn btn-primary mt-4"
          >
            Try again
          </button>
        </div>
      ) : (
        !weather && (
          <output className="self-center text-2xl font-medium">
            {land.data ? "Checking the weather" : "Building the mountain"}
          </output>
        )
      )}

      <div ref={controls} className="px-3 pb-3 sm:px-6 sm:pb-4 lg:px-8">
        {forecast && walk && c && breeze && pushing && (
          <div className="frame rise mx-auto max-w-5xl p-3.5 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={() => {
                  // From the top, unless paused part way
                  if (!playing && (time < start || time >= finish - 60))
                    setPicked(start);
                  else setPicked(time);
                  setDay(chosen);
                  setPlaying(!playing);
                }}
                className="btn btn-primary min-w-28"
              >
                {playing ? "Pause" : "Walk it"}
              </button>
              <div className="min-w-0">
                <p className="font-semibold tabular-nums">
                  {weekday(time, forecast.timeZone, "long")} {at(time)}
                </p>
                <p className="text-sm text-soft tabular-nums">{whereabouts}</p>
              </div>
              <dl className="flex gap-x-6 max-sm:w-full max-sm:justify-between lg:ml-auto">
                <Reading
                  label={condition(c.code).label}
                  value={degrees(c.temperature, prefs.temperatureUnit)}
                />
                <Reading
                  label={`Wind from ${compass(c.windDirection)}`}
                  value={`${breeze.value} to ${pushing.value} ${breeze.label}`}
                />
                <Reading
                  label="Rain or snow"
                  value={`${Math.round(c.chance)}%`}
                />
              </dl>
            </div>
            <DayTrack
              forecast={forecast}
              walk={walk}
              latitude={terrain?.latitude ?? 0}
              longitude={terrain?.longitude ?? 0}
              from={from}
              until={until}
              start={start}
              time={time}
              valueText={`${weekday(time, forecast.timeZone, "long")} ${at(time)}. ${whereabouts}`}
              prefs={prefs}
              onChange={(next) => {
                setPlaying(false);
                setDay(chosen);
                setPicked(next);
              }}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <fieldset className="flex gap-1">
                <legend className="sr-only">Day</legend>
                {Array.from({ length: days }, (_, i) => {
                  const noon = midnight + i * DAY + DAY / 2;
                  return (
                    <button
                      key={noon}
                      type="button"
                      aria-pressed={i === chosen}
                      onClick={() => {
                        setDay(i);
                        setPicked(time + (i - chosen) * DAY);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${i === chosen ? "bg-ink text-[#0a141d]" : "hover:bg-lift"}`}
                    >
                      {weekday(noon, forecast.timeZone, "short")}
                    </button>
                  );
                })}
              </fieldset>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {HAZARDS.filter(({ key }) => hazards.includes(key)).map(
                  ({ key, label, color }) => (
                    <li key={key} className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className="h-1 w-4 rounded-full"
                        style={{
                          background: `rgb(${color.map((v) => v * 255).join(" ")})`,
                        }}
                      />
                      {label}
                    </li>
                  ),
                )}
              </ul>
            </div>
          </div>
        )}
        <footer className="mx-auto mt-2 w-fit max-w-5xl rounded-lg bg-[rgb(6_14_24/0.78)] px-2.5 py-1 text-xs text-balance">
          A forecast, not advice. Check local notices before you go. ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            className="underline"
          >
            OpenStreetMap contributors
          </a>
          ,{" "}
          <a href="https://open-meteo.com/" className="underline">
            Open-Meteo
          </a>
          ,{" "}
          <a
            href="https://registry.opendata.aws/terrain-tiles/"
            className="underline"
          >
            Terrain Tiles
          </a>
          ,{" "}
          <a href="https://cloudless.eox.at" className="underline">
            EOxCloudless
          </a>{" "}
          (modified Copernicus Sentinel data 2016)
        </footer>
      </div>
    </div>
  );
}
