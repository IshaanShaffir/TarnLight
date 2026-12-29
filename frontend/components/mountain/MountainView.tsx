"use client";

import { useEffect, useRef, useState } from "react";
import type { Rgb } from "@/lib/sky";
import type { Terrain } from "@/lib/terrain";
import type { Walk } from "@/lib/trails";
import type { Mountain, Weather } from "./scene";

export interface Tag {
  name: string;
  detail?: string;
  /** Metres east and south of the centre. */
  x: number;
  z: number;
}

interface Props {
  label: string;
  terrain: Terrain;
  walk: Walk;
  far: Terrain | null;
  /** Satellite pictures of the land and the country around it, once they arrive. */
  photos?: (HTMLCanvasElement | null)[];
  /** Pixels covered by text above and controls below. */
  insets: [top: number, bottom: number, across: number];
  weather: Weather;
  walker: number;
  tints: Rgb[];
  tags: Tag[];
  following: boolean;
}

let loading: Promise<typeof import("./scene")> | null = null;
/** The 3D code is large, so it starts downloading while the trail loads. */
export function loadScene() {
  loading ??= import("./scene").catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** Hands React's state to the 3D scene, which lives outside of it. */
export function MountainView(props: Props) {
  const {
    terrain,
    walk,
    photos,
    weather,
    walker,
    tints,
    tags,
    following,
    far,
    insets,
  } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const mountain = useRef<Mountain>(null);
  const [failed, setFailed] = useState(false);
  const [scene, setScene] = useState<Mountain | null>(null);

  useEffect(() => {
    let stale = false;
    loadScene()
      .then(({ Mountain }) => {
        if (stale || !canvas.current) return;
        mountain.current = new Mountain(canvas.current, {
          terrain,
          walk,
          far,
          light: matchMedia("(pointer: coarse)").matches,
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
        });
        setScene(mountain.current);
      })
      .catch((error) => {
        console.error(error);
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
      setScene(null);
      mountain.current?.dispose();
      mountain.current = null;
    };
  }, [terrain, walk, far]);

  useEffect(() => {
    if (photos) scene?.setPhotos(photos);
  }, [scene, photos]);
  // Weather goes last: the first picture is drawn once it arrives.
  useEffect(() => scene?.setTints(tints), [scene, tints]);
  useEffect(() => scene?.setWalker(walker), [scene, walker]);
  const [above, below, across] = insets;
  useEffect(
    () => scene?.setInsets(above, below, across),
    [scene, above, below, across],
  );
  useEffect(() => scene?.follow(following), [scene, following]);
  useEffect(() => {
    scene?.setLabels(
      tags.map(({ x, z }, i) => ({
        x,
        z,
        element: names.current?.children[i] as HTMLElement,
      })),
    );
  }, [scene, tags]);
  useEffect(() => scene?.setWeather(weather), [scene, weather]);

  if (failed)
    return (
      <p
        role="alert"
        className="grid h-full place-items-center p-8 text-center"
      >
        Your browser couldn't draw this in 3D. The forecast still works.
      </p>
    );
  return (
    <>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label={props.label}
        className={`absolute inset-0 size-full cursor-grab touch-none transition-opacity duration-1000 active:cursor-grabbing ${scene ? "" : "opacity-0"}`}
      />
      <div
        ref={names}
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {tags.map(({ name, detail, x, z }) => (
          <div
            key={`${name}${x}${z}`}
            className="absolute top-0 left-0 flex flex-col items-center opacity-0 transition-opacity duration-300"
          >
            <span className="rounded-md bg-[rgb(6_14_24/0.72)] px-2 py-0.5 text-xs font-medium whitespace-nowrap">
              {name}
              {detail && <span className="text-soft"> {detail}</span>}
            </span>
            <span className="h-3 w-px bg-ink/70" />
          </div>
        ))}
      </div>
    </>
  );
}
