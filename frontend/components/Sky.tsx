"use client";

import { type RefObject, useEffect, useRef } from "react";
import { type SkyState, skyGradient } from "@/lib/sky";
import { LAYERS, pack, SAMPLES, type Skyline, unpack } from "@/lib/skyline";
import { fragmentShader, vertexShader } from "./skyShader";

/** How far up the canvas the horizon sits. */
const BASE = 0.36;
const MAX_PIXELS = 1_500_000;

type Uniform = Exclude<keyof SkyState, "storm">;

const VECTORS: Uniform[] = [
  "zenith",
  "middle",
  "horizon",
  "ground",
  "cloudLit",
  "cloudShade",
];
const POINTS: Uniform[] = ["sun", "moon"];
const NUMBERS: Uniform[] = [
  "phase",
  "daylight",
  "stars",
  "cloud",
  "drift",
  "rain",
  "snow",
  "fog",
  "frost",
];

function compile(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error("Sky shader:", gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Seconds for one skyline to turn into the next. */
const MORPH = 1.9;
/** Where a skyline's summit stands, across the screen: beside the text, or centred on phones. */
const summitAcross = (aspect: number) => (aspect > 0.95 ? 0.7 : 0.6);
/** Phones have text above the mountain, so it stands lower there. */
const summitScale = (aspect: number) => (aspect > 0.95 ? 1 : 0.54);

/** Ease every number in `from` a step towards `to`. */
function approach(from: SkyState, to: SkyState, t: number): SkyState {
  const step = (a: number, b: number) => a + (b - a) * t;
  return Object.fromEntries(
    Object.entries(to).map(([key, target]) => {
      const current = from[key as keyof SkyState];
      return [
        key,
        Array.isArray(target)
          ? target.map((v, i) => step((current as number[])[i], v))
          : // Phase wraps from 1 back to 0, so easing it would sweep backwards.
            key === "phase"
            ? target
            : step(current as number, target),
      ];
    }),
  ) as unknown as SkyState;
}

export function Sky({
  state,
  scene = "",
  skyline,
  marker,
}: {
  state: SkyState;
  /** Changes when the view jumps somewhere new, which sends the clouds rushing past. */
  scene?: string;
  /** Real mountains to stand on the horizon. They morph when this changes. */
  skyline?: Skyline;
  /** Kept pinned to the summit of the skyline. */
  marker?: RefObject<HTMLElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(state);
  const wake = useRef(() => {});
  const rush = useRef(0);

  useEffect(() => {
    target.current = state;
    wake.current();
  }, [state]);

  const lastScene = useRef(scene);
  useEffect(() => {
    if (scene !== lastScene.current) rush.current = 1;
    lastScene.current = scene;
  }, [scene]);

  const ridges = useRef(skyline);
  useEffect(() => {
    ridges.current = skyline;
    wake.current();
  }, [skyline]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });
    // Without WebGL the gradient behind the canvas stands in for the scene.
    if (!canvas || !gl) return;
    const program = compile(gl);
    if (!program) return;
    canvas.style.opacity = "1";

    // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a hook.
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const locations = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!locations.has(name))
        locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name) ?? null;
    };

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [setting, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, setting, value);
    const pixels = new Uint8Array(SAMPLES * LAYERS * 4);
    const heights = new Float32Array(SAMPLES * LAYERS);
    const before = new Float32Array(SAMPLES * LAYERS);
    let goal: Skyline | undefined;
    let morph = 1;
    let real = 0;
    /** Moves the mountains along towards the skyline that was asked for. */
    const raise = (dt: number, still: boolean) => {
      const wanted = ridges.current;
      if (wanted !== goal) {
        // The first one grows out of the made-up hills, so it needs no start of its own
        if (goal) before.set(heights);
        else if (wanted) before.set(Float32Array.from(wanted, unpack));
        goal = wanted;
        morph = 0;
      }
      if (goal) real = still ? 1 : Math.min(1, real + dt / MORPH);
      if (!goal || morph >= 1) return;
      morph = still ? 1 : Math.min(1, morph + dt / MORPH);
      for (let l = 0; l < LAYERS; l++) {
        // Far ranges go first and the rest follow
        const t = Math.min(1, Math.max(0, morph * 1.45 - l * 0.15));
        const ease = t * t * t * (t * (t * 6 - 15) + 10);
        for (let i = l * SAMPLES; i < (l + 1) * SAMPLES; i++) {
          heights[i] = before[i] + (unpack(goal[i]) - before[i]) * ease;
          const packed = pack(heights[i]);
          pixels[i * 4] = packed >> 8;
          pixels[i * 4 + 1] = packed & 255;
        }
      }
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        SAMPLES,
        LAYERS,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
    };
    /** Screen position of the summit, for the label that stands on it. */
    const pin = (
      across: number,
      scale: number,
      lift: number,
      look: number[],
    ) => {
      const element = marker?.current;
      if (!element) return;
      const { clientWidth: width, clientHeight: height } = canvas;
      let top = -1;
      for (let l = 0; l < LAYERS; l++)
        for (let i = -4; i <= 4; i++)
          top = Math.max(top, heights[l * SAMPLES + SAMPLES / 2 + i]);
      const shift = look[0] * 0.056 * (1 - BASE) * height;
      const up =
        BASE -
        0.03 +
        look[1] * 0.012 -
        lift * 0.24 +
        top * scale * (1 - BASE) +
        lift;
      element.style.transform = `translate(${(across * width - shift).toFixed(1)}px, ${((1 - up) * height).toFixed(1)}px)`;
      element.style.opacity = String(Math.max(0, real * 3 - 2));
    };

    const stillness = matchMedia("(prefers-reduced-motion: reduce)");
    let shown = target.current;
    let frame = 0;
    let last = 0;
    let clock = 40;
    let travel = 0;
    let visible = true;
    let nextFlash = 3;
    let flash = 0;
    const look = [0, 0];
    const aim = [0, 0];
    let lift = 0;
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      aim[0] = (event.clientX / innerWidth) * 2 - 1;
      aim[1] = (event.clientY / innerHeight) * 2 - 1;
    };

    const draw = (now: number) => {
      frame = 0;
      const still = stillness.matches;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;

      if (still) {
        shown = target.current;
      } else {
        // After a jump to another city the sky changes more slowly, so you can watch it.
        const pace = 7 - 5 * rush.current;
        shown = approach(shown, target.current, 1 - Math.exp(-dt * pace));
        clock += dt;
        travel -=
          dt *
          (0.006 +
            shown.drift * 0.05 +
            rush.current * (shown.drift < 0 ? -1.4 : 1.4));
        rush.current *= Math.exp(-dt * 2);
        const ease = 1 - Math.exp(-dt * 3);
        look[0] += (aim[0] - look[0]) * ease;
        look[1] += (aim[1] - look[1]) * ease;
        lift +=
          (Math.min(scrollY / innerHeight, 1.2) * 0.2 - lift) *
          (1 - Math.exp(-dt * 8));
        // Soft, widely spaced glows inside the cloud rather than strobing.
        flash *= Math.exp(-dt * 3.5);
        if (target.current.storm && clock > nextFlash) {
          flash = 0.5 + Math.random() * 0.5;
          nextFlash = clock + 5 + Math.random() * 8;
        }
      }

      raise(dt, still);
      const aspect = canvas.width / canvas.height;
      const across = summitAcross(aspect);
      const scale = summitScale(aspect);
      gl.uniform1f(at("real"), real * real * (3 - 2 * real));
      gl.uniform1f(at("focus"), (across * aspect) / (1 - BASE));
      gl.uniform1f(at("grand"), scale);
      pin(across, scale, lift, look);
      for (const name of VECTORS)
        gl.uniform3fv(at(name), shown[name] as number[]);
      for (const name of POINTS)
        gl.uniform2fv(at(name), shown[name] as number[]);
      for (const name of NUMBERS) gl.uniform1f(at(name), shown[name] as number);
      gl.uniform2f(at("resolution"), canvas.width, canvas.height);
      gl.uniform1f(at("base"), BASE);
      gl.uniform1f(at("clock"), clock);
      gl.uniform1f(at("lift"), lift);
      gl.uniform2f(at("look"), look[0], look[1]);
      gl.uniform1f(at("travel"), travel);
      gl.uniform1f(at("flash"), flash);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!still) schedule();
    };
    const schedule = () => {
      if (!frame && visible && !document.hidden)
        frame = requestAnimationFrame(draw);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };
    const resume = () => {
      pause();
      schedule();
    };
    wake.current = schedule;

    const sizes = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = canvas;
      const scale = Math.min(
        devicePixelRatio,
        1.5,
        Math.sqrt(MAX_PIXELS / Math.max(1, width * height)),
      );
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      schedule();
    });
    const sightings = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      resume();
    });
    sizes.observe(canvas);
    sightings.observe(canvas);
    document.addEventListener("visibilitychange", resume);
    addEventListener("pointermove", onPointer, { passive: true });
    stillness.addEventListener("change", resume);

    return () => {
      pause();
      wake.current = () => {};
      sizes.disconnect();
      sightings.disconnect();
      document.removeEventListener("visibilitychange", resume);
      removeEventListener("pointermove", onPointer);
      stillness.removeEventListener("change", resume);
    };
  }, [marker]);

  return (
    <div
      aria-hidden
      className="absolute inset-0"
      style={{ backgroundImage: skyGradient(state) }}
    >
      <canvas ref={canvasRef} className="size-full opacity-0" />
    </div>
  );
}
