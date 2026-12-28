import { type RefObject, useEffect, useRef } from "react";

export interface Frame {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Seconds since the last frame; 0 when drawing a still. */
  dt: number;
}

/**
 * Runs `draw` every frame while the canvas is on screen, in CSS pixels.
 * With reduced motion it draws a still, again whenever `draw` changes.
 */
export function useCanvas(
  draw: (frame: Frame) => void,
): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  const redraw = useRef(() => {});

  useEffect(() => {
    latest.current = draw;
    redraw.current();
  });

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const stillness = matchMedia("(prefers-reduced-motion: reduce)");
    let handle = 0;
    let last = 0;
    let visible = false;

    const paint = (dt: number) => {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      latest.current({ context, width, height, dt });
    };
    const loop = (now: number) => {
      paint(last ? Math.min((now - last) / 1000, 0.05) : 0);
      last = now;
      handle = requestAnimationFrame(loop);
    };
    const restart = () => {
      cancelAnimationFrame(handle);
      last = 0;
      if (!visible) return;
      if (stillness.matches) paint(0);
      else handle = requestAnimationFrame(loop);
    };
    redraw.current = () => {
      if (visible && stillness.matches) paint(0);
    };

    const sightings = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    const sizes = new ResizeObserver(() => redraw.current());
    sightings.observe(canvas);
    sizes.observe(canvas);
    stillness.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(handle);
      redraw.current = () => {};
      sightings.disconnect();
      sizes.disconnect();
      stillness.removeEventListener("change", restart);
    };
  }, []);

  return ref;
}
