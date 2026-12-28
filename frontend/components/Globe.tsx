"use client";

import { useEffect, useRef, useState } from "react";
import { sunPosition } from "@/lib/sky";
import { useCanvas } from "@/lib/useCanvas";
import type { Place } from "@/lib/weather";
import { CITIES, LAND } from "@/lib/world";
import { placeDetail } from "./SearchBox";

const RAD = Math.PI / 180;
type Vector = [number, number, number];

const toVector = (latitude: number, longitude: number): Vector => [
  Math.cos(latitude * RAD) * Math.sin(longitude * RAD),
  Math.sin(latitude * RAD),
  Math.cos(latitude * RAD) * Math.cos(longitude * RAD),
];

/** Evenly spaced dots wherever there is land. */
function landDots(): Vector[] {
  const bits = Uint8Array.from(atob(LAND), (c) => c.charCodeAt(0));
  const isLand = (latitude: number, longitude: number) => {
    const column = Math.floor(((longitude + 180) / 360) * 256) % 256;
    const row = Math.min(127, Math.floor(((90 - latitude) / 180) * 128));
    const i = row * 256 + column;
    return (bits[i >> 3] >> (i & 7)) & 1;
  };
  const dots: Vector[] = [];
  const step = 1.7;
  for (let latitude = -84; latitude <= 84; latitude += step) {
    const spacing = step / Math.cos(latitude * RAD);
    for (let longitude = -180; longitude < 180; longitude += spacing)
      if (isLand(latitude, longitude)) dots.push(toVector(latitude, longitude));
  }
  return dots;
}

const CITY_VECTORS = CITIES.map(([, , latitude, longitude]) =>
  toVector(latitude, longitude),
);
const toPlace = (index: number): Place => {
  const [name, countryCode, latitude, longitude] = CITIES[index];
  return { name, countryCode, latitude, longitude };
};

/** The direction of the sun from the Earth's centre, found from where it is overhead. */
function sunVector(epoch: number): Vector {
  const greenwich = sunPosition(epoch, 0, 0);
  const north = sunPosition(epoch, 90, 0);
  return toVector(north.altitude, -greenwich.hourAngle);
}

/** Shortest way round from one angle to another. */
const turn = (from: number, to: number) =>
  ((((to - from + 180) % 360) + 360) % 360) - 180;

export function Globe({
  place,
  epoch,
  onSelect,
}: {
  place: Place | null;
  epoch: number;
  onSelect: (place: Place) => void;
}) {
  const [dots] = useState(() =>
    typeof window === "undefined" ? [] : landDots(),
  );
  const [hovered, setHovered] = useState<number | null>(null);
  const view = useRef({
    longitude: (place?.longitude ?? 0) - 60,
    latitude: 15,
    spin: 0,
    pulse: 0,
    /** Where to turn to after a new city is chosen. */
    goal: null as { latitude: number; longitude: number } | null,
  });
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  const onScreen = useRef<{ index: number; x: number; y: number }[]>([]);

  const latitude = place?.latitude;
  const longitude = place?.longitude;
  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    view.current.goal = {
      latitude: Math.max(-55, Math.min(55, latitude)),
      longitude,
    };
    view.current.spin = 0;
  }, [latitude, longitude]);

  const canvas = useCanvas(({ context, width, height, dt }) => {
    const v = view.current;
    if (v.goal) {
      const ease = dt ? 1 - Math.exp(-dt * 2.4) : 1;
      const left = turn(v.longitude, v.goal.longitude);
      v.longitude += left * ease;
      v.latitude += (v.goal.latitude - v.latitude) * ease;
      if (Math.abs(left) < 0.05) v.goal = null;
    } else if (!drag.current) {
      v.longitude += v.spin * dt;
      v.spin *= Math.exp(-dt * 1.6);
    }
    v.pulse += dt;

    const radius = Math.min(width, height) * 0.45;
    const cx = width / 2;
    const cy = height / 2;
    const cosLon = Math.cos(v.longitude * RAD);
    const sinLon = Math.sin(v.longitude * RAD);
    const cosLat = Math.cos(v.latitude * RAD);
    const sinLat = Math.sin(v.latitude * RAD);
    const project = ([x, y, z]: Vector): Vector => {
      const rx = x * cosLon - z * sinLon;
      const rz = x * sinLon + z * cosLon;
      return [rx, y * cosLat - rz * sinLat, y * sinLat + rz * cosLat];
    };

    const sun = sunVector(epoch);
    const light = project(sun);

    // Air
    const halo = context.createRadialGradient(
      cx,
      cy,
      radius * 0.96,
      cx,
      cy,
      radius * 1.11,
    );
    halo.addColorStop(0, "rgb(120 180 255 / 0.4)");
    halo.addColorStop(1, "rgb(120 180 255 / 0)");
    context.fillStyle = halo;
    context.beginPath();
    context.arc(cx, cy, radius * 1.11, 0, 7);
    context.fill();

    // Ocean, brightest under the sun. Once the sun is behind the globe, the
    // bright spot moves off the edge and leaves only twilight on that side.
    const behind = Math.max(0, -light[2]);
    const reach =
      light[2] > 0
        ? 1
        : (1 + behind) / Math.max(0.001, Math.hypot(light[0], light[1]));
    const sunX = cx + light[0] * radius * reach;
    const sunY = cy - light[1] * radius * reach;
    const ocean = context.createRadialGradient(
      sunX,
      sunY,
      0,
      sunX,
      sunY,
      radius * (1.5 - 0.5 * Math.min(1, behind * 3)),
    );
    ocean.addColorStop(0, "#2f78b8");
    ocean.addColorStop(0.55, "#164672");
    ocean.addColorStop(1, "#071421");
    context.fillStyle = "#071421";
    context.beginPath();
    context.arc(cx, cy, radius, 0, 7);
    context.fill();
    context.fillStyle = ocean;
    context.fill();

    // Land, in a few brightness bands so each needs only one fill
    const size = Math.max(1.3, radius * 0.0125);
    const bands: number[][] = [[], [], [], [], []];
    for (const dot of dots) {
      const [x, y, z] = project(dot);
      if (z < 0.02) continue;
      const day = dot[0] * sun[0] + dot[1] * sun[1] + dot[2] * sun[2];
      const band = Math.max(0, Math.min(4, Math.floor(day * 6 + 1.5)));
      bands[band].push(x, y, z);
    }
    const shades = ["#26405a", "#8a6a5c", "#b79c74", "#cfc79b", "#ece6c4"];
    bands.forEach((points, band) => {
      context.fillStyle = shades[band];
      context.beginPath();
      for (let i = 0; i < points.length; i += 3) {
        const r = size * (0.45 + 0.55 * points[i + 2]);
        const x = cx + points[i] * radius;
        const y = cy - points[i + 1] * radius;
        context.moveTo(x + r, y);
        context.arc(x, y, r, 0, 7);
      }
      context.fill();
    });

    // Cities light up after dark
    onScreen.current = [];
    CITY_VECTORS.forEach((city, index) => {
      const [x, y, z] = project(city);
      if (z < 0.12) return;
      const px = cx + x * radius;
      const py = cy - y * radius;
      onScreen.current.push({ index, x: px, y: py });
      const night =
        city[0] * sun[0] + city[1] * sun[1] + city[2] * sun[2] < -0.05;
      if (night) {
        context.fillStyle = "rgb(255 190 95 / 0.22)";
        context.beginPath();
        context.arc(px, py, size * 3.2, 0, 7);
        context.fill();
      }
      context.fillStyle = night ? "#ffd693" : "#ffffffd9";
      context.beginPath();
      context.arc(
        px,
        py,
        size * (index === hovered ? 2.4 : night ? 1.05 : 0.8),
        0,
        7,
      );
      context.fill();
    });

    // The city on screen
    if (latitude !== undefined && longitude !== undefined) {
      const [x, y, z] = project(toVector(latitude, longitude));
      if (z > 0) {
        const px = cx + x * radius;
        const py = cy - y * radius;
        const beat = dt ? (v.pulse % 2) / 2 : 0.4;
        context.strokeStyle = `rgb(255 201 112 / ${1 - beat})`;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(px, py, 5 + beat * 20, 0, 7);
        context.stroke();
        context.fillStyle = "#ffc970";
        context.strokeStyle = "#0a141d";
        context.beginPath();
        context.arc(px, py, 5.5, 0, 7);
        context.fill();
        context.stroke();
      }
    }
  });

  const nearest = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let best: number | null = null;
    let distance = event.pointerType === "touch" ? 30 : 20;
    for (const city of onScreen.current) {
      const d = Math.hypot(city.x - x, city.y - y);
      if (d < distance) {
        best = city.index;
        distance = d;
      }
    }
    return best;
  };

  const label = hovered === null ? place : toPlace(hovered);

  return (
    <section className="frame flex flex-col p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Day and night</h2>
          <p className="truncate text-soft">
            {label
              ? [label.name, placeDetail({ ...label, region: undefined })]
                  .filter(Boolean)
                  .join(", ")
              : "Pick a city"}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onSelect(toPlace(Math.floor(Math.random() * CITIES.length)))
          }
          className="btn btn-quiet shrink-0 px-3! py-1.5! text-sm"
        >
          Surprise me
        </button>
      </div>
      <canvas
        ref={canvas}
        role="img"
        aria-label="A globe showing where it is day and night. Drag to spin it, or pick a city's light to go there. The search box reaches every city too."
        className={`mt-2 aspect-square max-h-120 w-full flex-1 touch-pan-y select-none lg:aspect-auto lg:max-h-none lg:min-h-80 ${hovered === null ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, moved: 0 };
          view.current.goal = null;
          view.current.spin = 0;
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) {
            setHovered(nearest(event));
            return;
          }
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          const v = view.current;
          const pace = 150 / event.currentTarget.clientHeight;
          v.longitude -= dx * pace;
          v.latitude = Math.max(-70, Math.min(70, v.latitude + dy * pace));
          v.spin = -dx * pace * 30;
          drag.current = {
            x: event.clientX,
            y: event.clientY,
            moved: start.moved + Math.hypot(dx, dy),
          };
        }}
        onPointerUp={(event) => {
          const moved = drag.current?.moved ?? 0;
          drag.current = null;
          const city = nearest(event);
          if (moved < 6 && city !== null) onSelect(toPlace(city));
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onPointerLeave={() => setHovered(null)}
      />
    </section>
  );
}
