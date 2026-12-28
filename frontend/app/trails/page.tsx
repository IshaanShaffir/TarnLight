"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Icon } from "@/components/Icon";
import { Sky } from "@/components/Sky";
import { toast } from "@/components/Toast";
import { TrailCards } from "@/components/TrailCards";
import { UnitToggle } from "@/components/UnitToggle";
import { FAMOUS, loadSkylines } from "@/lib/famousTrails";
import { css, type Rgb, skyAt, sunPosition } from "@/lib/sky";
import { type Spot, skylineFrom } from "@/lib/skyline";
import { locate } from "@/lib/startPlace";
import { toLocal } from "@/lib/terrain";
import { searchTrails, trailsNear } from "@/lib/trails";
import { degrees, distance } from "@/lib/units";
import { useNow } from "@/lib/useNow";
import { usePreferences } from "@/lib/usePreferences";
import { condition, fetchGlances, type Glance } from "@/lib/weather";

interface Place extends Spot {
  name: string;
}

const row =
  "rise flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-left hover:bg-lift";
/** Rows arrive one after another, but nobody should wait for the last. */
const turn = (i: number) =>
  ({ "--i": Math.min(i, 10) * 0.6 }) as React.CSSProperties;
const SHOWN = 30;
/** Seconds each mountain stays on the horizon. */
const STAY = 9;

/** Shimmering stand-ins while a list loads. */
function Waiting({ label }: { label: string }) {
  return (
    <output className="block px-3 py-2">
      <span className="text-soft">{label}</span>
      {[70, 52, 61].map((width) => (
        <span
          key={width}
          aria-hidden
          className="relative mt-3 block h-9 overflow-hidden rounded-lg bg-lift"
          style={{ width: `${width}%` }}
        >
          <span className="sweep absolute inset-0 bg-linear-to-r from-transparent via-line to-transparent" />
        </span>
      ))}
    </output>
  );
}

function Nearby({ spot, onClose }: { spot: Place; onClose: () => void }) {
  const { preferences } = usePreferences();
  const [filter, setFilter] = useState("");
  const [all, setAll] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ["trails near", spot.latitude, spot.longitude],
    queryFn: ({ signal }) => trailsNear(spot.latitude, spot.longitude, signal),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });
  const found = data?.filter((trail) =>
    trail.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const away = (trail: Spot) => {
    const metres = Math.hypot(
      ...toLocal(trail.latitude, trail.longitude, spot),
    );
    const { value, label } = distance(metres, preferences.windSpeedUnit);
    return `${value} ${label} away`;
  };

  return (
    <section aria-label={`Trails near ${spot.name}`}>
      <div className="flex items-start justify-between gap-3 px-3 pt-1">
        <h2 className="text-xl font-semibold">Trails near {spot.name}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close this list"
          className="-m-1 rounded-lg p-1.5 hover:bg-lift"
        >
          <Icon name="close" />
        </button>
      </div>
      {isError ? (
        <div role="alert" className="mt-3 px-3 pb-2">
          <p>The trail list didn't load. The map server may be busy.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn btn-primary mt-3"
          >
            Try again
          </button>
        </div>
      ) : !data || !found ? (
        <Waiting label="Looking for trails" />
      ) : data.length === 0 ? (
        <p className="mt-2 px-3 pb-2">
          OpenStreetMap has no named trails within 10 km of here. Try a town or
          peak closer to the hills.
        </p>
      ) : (
        <>
          {data.length > 12 && (
            <div className="mt-3 px-3">
              <input
                aria-label="Filter these trails"
                placeholder={`Filter ${data.length} trails`}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="field"
              />
            </div>
          )}
          <ul className="mt-2">
            {found.slice(0, all ? undefined : SHOWN).map((trail, i) => (
              <li key={trail.id}>
                <Link
                  href={`/trails/${trail.id}`}
                  className={row}
                  style={turn(i)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {trail.name}
                    </span>
                    <span className="block text-sm text-soft">
                      {trail.kind === "route" ? "Signed route" : "Path"}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-soft">
                    {away(trail)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {found.length === 0 && (
            <p className="px-3 pb-2">No trail here matches "{filter}".</p>
          )}
          {!all && found.length > SHOWN && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="btn btn-quiet m-3"
            >
              Show all {found.length}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Outlives the page, so coming back from a trail returns you to your list. */
let lastSpot: Place | null = null;

export default function TrailsPage() {
  const { preferences: prefs } = usePreferences();
  const now = useNow();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [spot, setSpot] = useState<Place | null>(lastSpot);
  const [turnOf, setTurnOf] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const marker = useRef<HTMLDivElement>(null);

  // These search services are free and shared, so wait for a real pause.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const typed = text.trim().length >= 3;
  const search = useQuery({
    queryKey: ["trail search", query],
    queryFn: ({ signal }) => searchTrails(query, signal),
    enabled: query.length >= 3,
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 0,
  });
  const settled = query === text.trim() && !search.isFetching;

  const choose = (next: Place | null) => {
    lastSpot = next;
    setSpot(next);
    setText("");
    setPreview(null);
  };
  const nearMe = async () => {
    try {
      choose(await locate());
    } catch {
      toast("Couldn't get your location. Check your browser's permission.");
    }
  };

  // The horizon: a famous mountain, or the real skyline of the place you picked.
  const skylines = useQuery({
    queryKey: ["skylines"],
    queryFn: ({ signal }) => loadSkylines(signal),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const glances = useQuery({
    queryKey: ["famous glances"],
    queryFn: ({ signal }) =>
      fetchGlances(
        FAMOUS.map((f) => ({ ...f, name: f.mountain, countryCode: "" })),
        signal,
      ),
    refetchInterval: 10 * 60_000,
  });
  const spotKey = spot && [spot.latitude, spot.longitude];
  const spotSkyline = useQuery({
    queryKey: ["skyline", spotKey],
    queryFn: ({ signal }) => skylineFrom(spot as Place, signal),
    enabled: spot !== null,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 0,
  });
  const spotGlance = useQuery({
    queryKey: ["spot glance", spotKey],
    queryFn: async ({ signal }) =>
      (
        await fetchGlances([{ ...(spot as Place), countryCode: "" }], signal)
      )[0],
    enabled: spot !== null,
  });

  const skyOver = (place: Spot, glance?: Glance) => {
    const sky = skyAt({
      epoch: now,
      latitude: place.latitude,
      longitude: place.longitude,
      cloud: glance?.cloud ?? 25,
      code: glance?.code ?? 1,
      windSpeed: 4,
      windDirection: 260,
      temperature: glance?.temperature ?? 5,
    });
    // A little more afterglow than real, or you couldn't see the mountains at night
    const dark = 1 - sky.daylight;
    const glow = (c: Rgb, to: Rgb, amount: number) =>
      c.map((v, i) => v + Math.max(0, to[i] - v) * amount * dark) as Rgb;
    return {
      ...sky,
      horizon: glow(sky.horizon, [0.3, 0.42, 0.66], 0.85),
      middle: glow(sky.middle, [0.12, 0.19, 0.38], 0.85),
    };
  };
  const skies = FAMOUS.map((f, i) => skyOver(f, glances.data?.[i]));

  // Starts somewhere it's light, if it's light anywhere.
  const first = Math.max(
    0,
    FAMOUS.findIndex(
      (f) => now && sunPosition(now, f.latitude, f.longitude).altitude > 3,
    ),
  );
  const cycling = (first + turnOf) % FAMOUS.length;
  const index = preview ?? cycling;
  const running = !paused && !typed && !spot && preview === null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn starts a new wait.
  useEffect(() => {
    if (!running || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const timer = setTimeout(() => setTurnOf((n) => n + 1), STAY * 1000);
    return () => clearTimeout(timer);
  }, [running, turnOf]);
  const show = (i: number | null) => {
    // Carries on from the one you looked at
    if (i !== null) setTurnOf((i - first + FAMOUS.length) % FAMOUS.length);
    setPreview(i);
  };

  const onHorizon = spot && preview === null ? spot : FAMOUS[index];
  const glance =
    spot && preview === null ? spotGlance.data : glances.data?.[index];
  const sky =
    spot && preview === null ? skyOver(spot, spotGlance.data) : skies[index];
  const skyline =
    spot && preview === null ? spotSkyline.data : skylines.data?.[index];
  const name = "mountain" in onHorizon ? onHorizon.mountain : onHorizon.name;
  const bySun = sky.sun[1] > -0.05;
  const listOpen = typed || spot;

  return (
    <div
      className="relative isolate min-h-svh overflow-x-clip"
      style={
        {
          "--ground": css(sky.ground),
          "--light": css(bySun ? sky.horizon : [0.72, 0.8, 0.95]),
        } as React.CSSProperties
      }
    >
      <div className="fixed inset-0 -z-10 bg-ground">
        <Sky state={sky} scene={name} skyline={skyline} marker={marker} />
        {/* Stands on the summit, wherever that is */}
        <div
          ref={marker}
          aria-hidden
          className={`pointer-events-none absolute top-0 left-0 opacity-0 ${listOpen ? "max-lg:hidden" : ""}`}
        >
          <div
            key={name}
            className="rise absolute bottom-1 left-0 flex -translate-x-1/2 flex-col items-center"
          >
            <span className="rounded-lg bg-[rgb(6_14_24/0.66)] px-3 py-1 text-center font-medium whitespace-nowrap">
              {name}
              {glance && (
                <span className="block text-sm font-normal">
                  {degrees(glance.temperature, prefs.temperatureUnit)},{" "}
                  {condition(glance.code).label.toLowerCase()} right now
                </span>
              )}
            </span>
            <span className="h-6 w-px bg-ink/80" />
          </div>
        </div>
        {/* Darkens the air behind the text so it reads against bright cloud. */}
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(6_14_24/0.64),rgb(6_14_24/0.56)_36%,transparent_54%)] lg:bg-[linear-gradient(to_right,rgb(6_14_24/0.66),rgb(6_14_24/0.5)_34%,transparent_58%)]" />
        <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-[rgb(6_14_24/0.45)] to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[26rem] sm:max-xl:h-[38rem] bg-linear-to-t from-[rgb(6_14_24/0.72)] via-[rgb(6_14_24/0.6)] via-65% to-transparent" />
      </div>

      <div className="flex min-h-svh flex-col px-4 pb-4 sm:px-6 lg:px-8">
        <header className="relative z-20 flex items-center gap-4 pt-4">
          <Link href="/" className="text-lg font-bold tracking-tight">
            TarnLight
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <UnitToggle />
            <AccountMenu />
          </div>
        </header>

        <main className="flex flex-1 flex-col justify-between gap-8">
          <div className="max-w-xl pt-8 lg:pt-[min(9svh,6rem)]">
            <h1 className="rise text-5xl leading-[0.95] font-semibold tracking-[-0.035em] sm:text-7xl lg:text-[clamp(4.5rem,8vw,8rem)]">
              Find a trail
            </h1>
            <p
              className="rise mt-4 text-lg text-pretty sm:text-xl"
              style={turn(1)}
            >
              See any trail in the world in 3D, with its forecast moving over
              it.
            </p>
            <search className="rise relative mt-6 block" style={turn(3)}>
              <Icon
                name="search"
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
              />
              <input
                type="search"
                aria-label="Search for a trail, peak, park or town"
                placeholder="Trail, peak, park or town"
                autoComplete="off"
                spellCheck={false}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="field rounded-full! bg-[rgb(6_14_24/0.6)]! py-3.5! pl-12! text-lg"
              />
            </search>
            {!listOpen && (
              <div className="rise mt-4" style={turn(5)}>
                <button
                  type="button"
                  onClick={nearMe}
                  className="btn btn-quiet"
                >
                  <Icon name="locate" className="size-4.5" />
                  Trails near me
                </button>
              </div>
            )}

            {listOpen && (
              <div className="frame rise mt-4 bg-[rgb(8_17_27/0.82)] p-2 lg:max-h-[50svh] lg:overflow-y-auto lg:overscroll-contain">
                {typed ? (
                  <section aria-label="Search results" aria-busy={!settled}>
                    {!search.data && !search.isError ? (
                      <Waiting label="Searching the map" />
                    ) : (
                      <ul>
                        {search.data?.map((result, i) => (
                          <li
                            key={
                              result.type === "trail"
                                ? result.id
                                : `${result.latitude},${result.longitude}`
                            }
                          >
                            {result.type === "trail" ? (
                              <Link
                                href={`/trails/${result.id}`}
                                className={row}
                                style={turn(i)}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate font-medium">
                                    {result.name}
                                  </span>
                                  <span className="block truncate text-sm text-soft">
                                    {result.detail}
                                  </span>
                                </span>
                                <span className="shrink-0 text-sm text-sun">
                                  Open
                                </span>
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => choose(result)}
                                className={row}
                                style={turn(i)}
                              >
                                <span className="min-w-0">
                                  <span className="block truncate font-medium">
                                    {result.name}
                                  </span>
                                  <span className="block truncate text-sm text-soft">
                                    {result.detail}
                                  </span>
                                </span>
                                <span className="shrink-0 text-sm text-soft">
                                  Trails nearby
                                </span>
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {settled && !search.data?.length && (
                      <p className="px-3 py-2">
                        {search.isError
                          ? "Search isn't responding. Try again in a moment."
                          : `Nothing matches "${query}". Try the nearest town or peak.`}
                      </p>
                    )}
                  </section>
                ) : spot ? (
                  <Nearby
                    key={`${spot.latitude},${spot.longitude}`}
                    spot={spot}
                    onClose={() => choose(null)}
                  />
                ) : null}
              </div>
            )}
          </div>

          <section>
            <div className="mb-2 flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold [text-shadow:0_1px_6px_rgb(6_14_24/0.8)]">
                Famous walks, right now
              </h2>
              {!listOpen && (
                <button
                  type="button"
                  onClick={() => setPaused(!paused)}
                  className="btn btn-quiet px-3! py-1! text-sm motion-reduce:hidden"
                >
                  {paused ? "Play" : "Pause"}
                </button>
              )}
            </div>
            <TrailCards
              skies={skies}
              skylines={skylines.data}
              glances={glances.data}
              prefs={prefs}
              shown={spot && preview === null ? null : index}
              running={running}
              onPreview={show}
            />
          </section>
        </main>
        <footer className="mt-3 w-fit rounded-lg bg-[rgb(6_14_24/0.6)] px-2.5 py-1 text-xs">
          The horizon is the real skyline. ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            className="underline"
          >
            OpenStreetMap contributors
          </a>
          ,{" "}
          <a href="https://hiking.waymarkedtrails.org/" className="underline">
            Waymarked Trails
          </a>
          ,{" "}
          <a href="https://photon.komoot.io/" className="underline">
            Photon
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
        </footer>
      </div>
    </div>
  );
}
