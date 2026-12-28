"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  errorMessage,
  getSavedPlaces,
  getSharedPlaces,
  removePlace,
  revokeShare,
  type SavedPlace,
} from "@/lib/api";
import { session } from "@/lib/session";
import { css, type SkyState, skyAt, skyGradient } from "@/lib/sky";
import { clock, degrees, type Preferences } from "@/lib/units";
import { useNow } from "@/lib/useNow";
import {
  condition,
  fetchGlances,
  type Glance,
  type Place,
} from "@/lib/weather";
import { Icon, WeatherIcon } from "./Icon";
import { ShareDialog } from "./ShareDialog";
import { toast } from "./Toast";

/** Spread across time zones and climates, so there's always a sunrise and a night in here. */
const ELSEWHERE: Place[] = [
  {
    name: "Reykjavík",
    countryCode: "IS",
    latitude: 64.147,
    longitude: -21.942,
  },
  { name: "Tokyo", countryCode: "JP", latitude: 35.69, longitude: 139.692 },
  { name: "Nairobi", countryCode: "KE", latitude: -1.283, longitude: 36.817 },
  { name: "Sydney", countryCode: "AU", latitude: -33.868, longitude: 151.207 },
  { name: "Lima", countryCode: "PE", latitude: -12.043, longitude: -77.028 },
  { name: "Mumbai", countryCode: "IN", latitude: 19.073, longitude: 72.883 },
];

export const savedPlacesKey = (userId?: number) => ["saved", userId];

/** A tiny version of the big sky: sun or moon where they really are, over hills. */
function Scene({ sky }: { sky: SkyState }) {
  const bySun = sky.sun[1] > 0;
  const [x, y] = bySun ? sky.sun : sky.moon;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 80"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 size-full transition-transform duration-700 group-hover:scale-110"
    >
      {y > 0 && (
        <g
          transform={`translate(${x * 100} ${58 - y * 50})`}
          opacity={1 - sky.cloud * 0.7}
        >
          <circle r={12} fill={bySun ? "#ffd98f" : "#cdd9ee"} opacity={0.25} />
          <circle r={5} fill={bySun ? "#ffe9bd" : "#e9e7dc"} />
        </g>
      )}
      <path
        d="M0,60 14,50 26,58 42,44 58,57 74,47 100,60V80H0Z"
        fill={css(sky.middle)}
        style={{ filter: "brightness(0.55)" }}
      />
      <path d="M0,70 22,60 45,70 70,58 100,68V80H0Z" fill={css(sky.ground)} />
    </svg>
  );
}

function PlaceCard({
  place,
  glance,
  prefs,
  note,
  onSelect,
  children,
}: {
  place: Place;
  glance?: Glance;
  prefs: Preferences;
  note?: string;
  onSelect: (place: Place) => void;
  children?: React.ReactNode;
}) {
  const epoch = useNow();
  const sky = skyAt({
    epoch,
    latitude: place.latitude,
    longitude: place.longitude,
    cloud: glance?.cloud ?? 20,
    code: glance?.code ?? 0,
    windSpeed: 0,
    windDirection: 0,
    temperature: glance?.temperature ?? 10,
  });
  return (
    <li
      className="frame rise-in-view group overflow-hidden"
      style={{ backgroundImage: skyGradient(sky) }}
    >
      <Scene sky={sky} />
      <button
        type="button"
        onClick={() => onSelect(place)}
        className="relative flex min-h-40 w-full flex-col justify-between bg-[rgb(6_14_24/0.36)] p-4 text-left transition-colors hover:bg-[rgb(6_14_24/0.2)]"
      >
        <span className={`block ${children ? "pr-16" : ""}`}>
          <span className="block truncate font-semibold">{place.name}</span>
          <span className="block truncate text-sm">
            {note ?? (glance && clock(epoch, glance.timeZone, prefs.use24Hour))}
          </span>
        </span>
        {glance && (
          <span className="flex items-end justify-between">
            <span className="text-4xl font-medium tabular-nums">
              {degrees(glance.temperature, prefs.temperatureUnit)}
            </span>
            <WeatherIcon
              kind={condition(glance.code).kind}
              isDay={glance.isDay}
            />
            <span className="sr-only">{condition(glance.code).label}</span>
          </span>
        )}
      </button>
      {children && (
        <div className="absolute top-2 right-2 z-10 flex">{children}</div>
      )}
    </li>
  );
}

const cardAction = "rounded-lg p-2 hover:bg-[rgb(6_14_24/0.45)]";

export function Places({
  prefs,
  onSelect,
}: {
  prefs: Preferences;
  onSelect: (place: Place) => void;
}) {
  const user = session.useValue()?.user;
  const queryClient = useQueryClient();
  const [sharing, setSharing] = useState<SavedPlace | null>(null);

  const saved = useQuery({
    queryKey: savedPlacesKey(user?.id),
    queryFn: getSavedPlaces,
    enabled: Boolean(user),
  });
  const shared = useQuery({
    queryKey: ["shared", user?.id],
    queryFn: getSharedPlaces,
    enabled: Boolean(user),
  });
  const mine = user ? (saved.data ?? []) : [];
  const theirs = user ? (shared.data ?? []) : [];
  // Top the page up with cities from around the world until there are plenty of your own.
  const known = [...mine, ...theirs].map((place) => place.name);
  const elsewhere =
    known.length < 6
      ? ELSEWHERE.filter((place) => !known.includes(place.name))
      : [];
  const all: Place[] = [...mine, ...theirs, ...elsewhere];

  const at = (place: Place) => `${place.latitude},${place.longitude}`;
  const glances = useQuery({
    queryKey: ["glances", all.map(at)],
    queryFn: async ({ signal }) => {
      const list = await fetchGlances(all, signal);
      return new Map(all.map((place, i) => [at(place), list[i]]));
    },
    refetchInterval: 10 * 60_000,
  });

  const onError = (error: unknown) => {
    toast(errorMessage(error));
  };
  const remove = useMutation({
    mutationFn: removePlace,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: savedPlacesKey(user?.id) }),
    onError,
  });
  const leave = useMutation({
    mutationFn: revokeShare,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["shared", user?.id] }),
    onError,
  });

  const card = (place: Place) => ({
    place,
    prefs,
    onSelect,
    glance: glances.data?.get(at(place)),
  });
  // On phones, a row to swipe through instead of a wall of cards.
  const swipe =
    "max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:scroll-px-4 max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-4 max-sm:*:w-40 max-sm:*:shrink-0 max-sm:*:snap-start";
  const grid =
    "gap-4 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))]";
  const filled = "gap-4 sm:grid sm:grid-cols-3 xl:grid-cols-6";

  return (
    <div className="space-y-8">
      {user && saved.isError && (
        <p className="rounded-xl bg-lift p-4">
          {errorMessage(saved.error)}{" "}
          <button
            type="button"
            onClick={() => saved.refetch()}
            className="font-semibold underline underline-offset-4"
          >
            Reload your places
          </button>
        </p>
      )}
      {mine.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Your places</h2>
          <ul className={`${grid} ${swipe}`}>
            {mine.map((place) => (
              <PlaceCard key={place.id} {...card(place)}>
                <button
                  type="button"
                  onClick={() => setSharing(place)}
                  aria-label={`Share ${place.name}`}
                  className={cardAction}
                >
                  <Icon name="share" className="size-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => remove.mutate(place.id)}
                  aria-label={`Remove ${place.name}`}
                  className={cardAction}
                >
                  <Icon name="close" className="size-4.5" />
                </button>
              </PlaceCard>
            ))}
          </ul>
        </section>
      )}
      {theirs.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Shared with you</h2>
          <ul className={`${grid} ${swipe}`}>
            {theirs.map((place) => (
              <PlaceCard
                key={place.shareId}
                {...card(place)}
                note={`From ${place.owner}`}
              >
                <button
                  type="button"
                  onClick={() => leave.mutate(place.shareId)}
                  aria-label={`Remove ${place.name}, shared by ${place.owner}`}
                  className={cardAction}
                >
                  <Icon name="close" className="size-4.5" />
                </button>
              </PlaceCard>
            ))}
          </ul>
        </section>
      )}
      {elsewhere.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Elsewhere right now</h2>
          <ul className={`${filled} ${swipe}`}>
            {elsewhere.map((place) => (
              <PlaceCard key={place.name} {...card(place)} />
            ))}
          </ul>
          <p className="mt-3 text-soft">
            {!user && (
              <>
                <Link
                  href="/auth/register"
                  className="text-ink underline underline-offset-4"
                >
                  Create an account
                </Link>{" "}
                to keep your own cities here and share them.
              </>
            )}
          </p>
        </section>
      )}
      {sharing && (
        <ShareDialog place={sharing} onClose={() => setSharing(null)} />
      )}
    </div>
  );
}
