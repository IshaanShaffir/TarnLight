"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Globe } from "@/components/Globe";
import { Icon } from "@/components/Icon";
import { Places, savedPlacesKey } from "@/components/Places";
import { RollingNumber } from "@/components/RollingNumber";
import { placeDetail, SearchBox } from "@/components/SearchBox";
import { Sky } from "@/components/Sky";
import { Spotlight } from "@/components/Spotlight";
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
      document.title = `${reading} ${place.name} | TarnLight`;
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

  // Frames catch the light from the sun, or from the moon once the sun has set.
  const bySun = sky.sun[1] > -0.05;
  const source = bySun ? sky.sun : sky.moon;
  const light = css(bySun ? sky.horizon : [0.72, 0.8, 0.95]);
  const lightAngle = Math.round(180 + (0.5 - source[0]) * -160);
  const where = place && `${place.latitude},${place.longitude}`;

  return (
    <div
      className="relative isolate min-h-svh"
      style={
        {
          "--ground": ground,
          "--light": light,
          "--light-angle": `${lightAngle}deg`,
        } as React.CSSProperties
      }
    >
      <div className="fixed inset-0 -z-10 bg-ground">
        <Sky state={sky} scene={where ?? ""} />
        {/* Darkens the air behind the text so it reads against bright cloud. */}
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_38%,rgb(6_14_24/0.45)_46%),radial-gradient(circle_at_80%_32%,rgb(6_14_24/0.05)_8%,rgb(6_14_24/0.54)_55%)] lg:bg-[linear-gradient(to_right,rgb(6_14_24/0.6),rgb(6_14_24/0.48)_30%,transparent_58%)]" />
        <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-[rgb(6_14_24/0.45)] to-transparent" />
      </div>

      <div className="space-y-4 px-4 pb-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 landscape:min-h-[min(100svh,62rem)] landscape:pb-4">
          <header className="relative z-20 flex flex-wrap items-center gap-x-4 gap-y-3 pt-4">
            <Link href="/" className="text-lg font-bold tracking-tight">
              TarnLight
            </Link>
            <div className="order-last min-w-3/5 flex-1 sm:order-none sm:mx-auto sm:max-w-96 sm:min-w-0">
              <SearchBox onSelect={select} />
            </div>
            <Link
              href="/trails"
              className="btn btn-quiet order-last sm:order-none"
            >
              Trails
            </Link>
            <div className="ml-auto flex items-center gap-3 sm:ml-0">
              <UnitToggle />
              <AccountMenu />
            </div>
          </header>

          <main className="flex flex-1 flex-col justify-between gap-8">
            <div className="grid items-start gap-8 lg:grid-cols-[1fr_minmax(20rem,26rem)]">
              <div className="pt-6 lg:pt-8">
                {place && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                      {place.name}
                    </h1>
                    <SaveButton place={place} />
                    <p className="w-full">{placeDetail(place)}</p>
                  </div>
                )}

                {forecast && moment ? (
                  <>
                    <p className="mt-6 mb-5 -ml-1 text-[clamp(7rem,30vw,9rem)] leading-none font-medium tracking-[-0.05em] tabular-nums lg:text-[clamp(8rem,min(16vw,28svh),20rem)]">
                      <RollingNumber
                        value={degrees(
                          moment.temperature,
                          prefs.temperatureUnit,
                        )}
                      />
                    </p>
                    <p className="text-2xl font-medium">
                      {condition(moment.code).label}, feels like{" "}
                      {degrees(moment.feelsLike, prefs.temperatureUnit)}
                    </p>
                    <p className="mt-1 max-w-md text-lg text-balance">
                      {time === null
                        ? outlook(forecast, prefs, (epoch) =>
                            hourLabel(
                              epoch,
                              forecast.timeZone,
                              prefs.use24Hour,
                            ),
                          )
                        : `${weekday(time, forecast.timeZone, "long")} at ${clock(time, forecast.timeZone, prefs.use24Hour)}`}
                    </p>
                    {time === null && (
                      <p className="mt-1">
                        Local time{" "}
                        {clock(now, forecast.timeZone, prefs.use24Hour)}
                      </p>
                    )}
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
              </div>
              {forecast && (
                <div className="rise max-lg:hidden">
                  <Week forecast={forecast} prefs={prefs} />
                </div>
              )}
            </div>
            {forecast && (
              <div
                className="frame rise p-5"
                style={{ "--i": 2 } as React.CSSProperties}
              >
                <Timeline
                  key={where}
                  forecast={forecast}
                  prefs={prefs}
                  time={time}
                  onChange={setTime}
                />
              </div>
            )}
          </main>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[9fr_minmax(20rem,5fr)]">
          {forecast && (
            <div className="grid lg:hidden">
              <Week forecast={forecast} prefs={prefs} brief />
            </div>
          )}
          {place && forecast && moment && (
            <Spotlight
              key={where}
              place={place}
              epoch={time ?? now}
              moment={moment}
              forecast={forecast}
              prefs={prefs}
            />
          )}
          <div className="grid md:max-lg:col-span-2">
            <Globe place={place} epoch={time ?? now} onSelect={select} />
          </div>
        </div>
        <Places prefs={prefs} onSelect={select} />
        <footer className="pt-4 text-sm">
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
