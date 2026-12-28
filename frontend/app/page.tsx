"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Icon } from "@/components/Icon";
import { Places, savedPlacesKey } from "@/components/Places";
import { Readings } from "@/components/Readings";
import { placeDetail, SearchBox } from "@/components/SearchBox";
import { Sky } from "@/components/Sky";
import { Timeline } from "@/components/Timeline";
import { toast } from "@/components/Toast";
import { UnitToggle } from "@/components/UnitToggle";
import { Week } from "@/components/Week";
import {
  errorMessage,
  getSavedPlaces,
  removePlace,
  savePlace,
} from "@/lib/api";
import { session } from "@/lib/session";
import { css, skyAt } from "@/lib/sky";
import { currentPlace, guessPlace } from "@/lib/startPlace";
import { clock, degrees, hourLabel, weekday } from "@/lib/units";
import { useNow } from "@/lib/useNow";
import { usePreferences } from "@/lib/usePreferences";
import {
  condition,
  fetchForecast,
  momentAt,
  outlook,
  type Place,
} from "@/lib/weather";

function SaveButton({ place }: { place: Place }) {
  const user = session.useValue()?.user;
  const queryClient = useQueryClient();
  const queryKey = savedPlacesKey(user?.id);
  const saved = useQuery({
    queryKey,
    queryFn: getSavedPlaces,
    enabled: Boolean(user),
  });
  const match = user
    ? saved.data?.find(
        (p) => p.name === place.name && p.countryCode === place.countryCode,
      )
    : undefined;
  const toggle = useMutation({
    mutationFn: () => (match ? removePlace(match.id) : savePlace(place)),
    onError: (error) => toast(errorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  return (
    <button
      type="button"
      aria-pressed={Boolean(match)}
      disabled={toggle.isPending}
      onClick={() =>
        user
          ? toggle.mutate()
          : toast("Sign in to save cities", {
              href: "/auth/login",
              label: "Sign in",
            })
      }
      className="btn btn-quiet py-1.5! pr-3! pl-2.5! text-sm"
    >
      <Icon name="bookmark" className="size-4.5" filled={Boolean(match)} />
      {match ? "Saved" : "Save"}
    </button>
  );
}

export default function WeatherPage() {
  const stored = currentPlace.useValue();
  const { preferences: prefs } = usePreferences();
  const [time, setTime] = useState<number | null>(null);
  const now = useNow();

  // First visit: work out roughly where they are.
  useEffect(() => {
    if (stored !== null) return;
    let stale = false;
    guessPlace().then((guess) => {
      if (!stale) currentPlace.set(guess);
    });
    return () => {
      stale = true;
    };
  }, [stored]);

  const place = stored ?? null;
  const {
    data: forecast,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["forecast", place?.latitude, place?.longitude],
    queryFn: ({ signal }) => fetchForecast(place as Place, signal),
    enabled: place !== null,
    refetchInterval: 10 * 60_000,
  });

  const moment = forecast && momentAt(forecast.moments, time ?? 0);
  const sky = skyAt({
    epoch: time ?? now,
    latitude: place?.latitude ?? 45,
    longitude: place?.longitude ?? 0,
    cloud: moment?.cloud ?? 30,
    code: moment?.code ?? 1,
    windSpeed: moment?.windSpeed ?? 3,
    windDirection: moment?.windDirection ?? 270,
    temperature: moment?.temperature ?? 10,
  });
  const ground = css(sky.ground);

  const reading = moment && degrees(moment.temperature, prefs.temperatureUnit);
  useEffect(() => {
    if (place && reading && time === null)
      document.title = `${reading} ${place.name} | WeatherCast`;
  }, [place, reading, time]);

  const select = (next: Place) => {
    setTime(null);
    currentPlace.set({
      name: next.name,
      region: next.region,
      countryCode: next.countryCode,
      latitude: next.latitude,
      longitude: next.longitude,
    });
    scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      className="min-h-svh bg-ground"
      style={{ "--ground": ground } as React.CSSProperties}
    >
      <div className="relative isolate flex min-h-[max(100svh,46rem)] flex-col">
        <div className="absolute inset-0 -z-10">
          <Sky state={sky} />
          {/* Darkens the air behind the text so it reads against bright cloud. */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(6_14_24/0.56),rgb(6_14_24/0.42))] sm:bg-[linear-gradient(to_right,rgb(6_14_24/0.62),rgb(6_14_24/0.5)_35%,transparent_75%)]" />
          <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-[rgb(6_14_24/0.45)] to-transparent" />
        </div>

        <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-5 sm:px-8">
          <Link href="/" className="text-lg font-bold tracking-tight">
            WeatherCast
          </Link>
          <div className="order-last w-full sm:order-none sm:mx-auto sm:w-80">
            <SearchBox onSelect={select} />
          </div>
          <div className="ml-auto flex items-center gap-3 sm:ml-0">
            <UnitToggle />
            <AccountMenu />
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-10 pb-6 sm:px-8 sm:pt-14">
          {place && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                {place.name}
              </h1>
              <SaveButton place={place} />
              <p className="w-full">{placeDetail(place)}</p>
            </div>
          )}

          {forecast && moment ? (
            <>
              <p className="mt-2 -ml-1 text-[clamp(7rem,22vw,13rem)] leading-[0.9] font-medium tracking-[-0.05em] tabular-nums">
                {reading}
              </p>
              <p className="mt-3 text-2xl font-medium">
                {condition(moment.code).label}
              </p>
              <p className="mt-1 max-w-md text-lg">
                {time === null
                  ? outlook(forecast, prefs, (epoch) =>
                      hourLabel(epoch, forecast.timeZone, prefs.use24Hour),
                    )
                  : `${weekday(time, forecast.timeZone, "long")} at ${clock(time, forecast.timeZone, prefs.use24Hour)}`}
              </p>
              {time === null && (
                <p className="mt-1">
                  Local time {clock(now, forecast.timeZone, prefs.use24Hour)}
                </p>
              )}
              <div className="mt-auto pt-12">
                <Timeline
                  key={`${place?.latitude},${place?.longitude}`}
                  forecast={forecast}
                  prefs={prefs}
                  time={time}
                  onChange={setTime}
                />
              </div>
            </>
          ) : isError ? (
            <div role="alert" className="mt-8 max-w-md">
              <p className="text-2xl font-medium">
                The forecast didn't load for this city.
              </p>
              <button
                type="button"
                onClick={() => refetch()}
                className="btn btn-primary mt-4"
              >
                Try again
              </button>
            </div>
          ) : (
            <output className="mt-8 block text-2xl font-medium">
              {place ? "Checking the sky" : "Finding your city"}
            </output>
          )}
        </main>
      </div>

      <div className="mx-auto max-w-6xl space-y-14 px-5 pt-8 pb-16 sm:px-8">
        {forecast && moment && (
          <Readings moment={moment} forecast={forecast} prefs={prefs} />
        )}
        <div className="grid gap-x-14 gap-y-14 lg:grid-cols-[5fr_6fr]">
          {forecast && <Week forecast={forecast} prefs={prefs} />}
          <Places prefs={prefs} onSelect={select} />
        </div>
        <footer className="text-sm text-soft">
          Weather data by{" "}
          <a
            href="https://open-meteo.com/"
            className="underline underline-offset-4"
          >
            Open-Meteo
          </a>
        </footer>
      </div>
    </div>
  );
}
