import { useSyncExternalStore } from "react";

/** Seconds between updates: often enough for a clock that only shows minutes. */
const STEP = 5;

const subscribe = (onChange: () => void) => {
  const timer = setInterval(onChange, STEP * 1000);
  return () => clearInterval(timer);
};
const read = () => Math.floor(Date.now() / 1000 / STEP) * STEP;

/**
 * The current time in epoch seconds. Pre-rendered HTML can't know when it will be
 * viewed, so it uses a fixed instant that the browser replaces straight away.
 */
export const useNow = () => useSyncExternalStore(subscribe, read, () => 0);
