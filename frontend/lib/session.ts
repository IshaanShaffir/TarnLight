import { useSyncExternalStore } from "react";

export interface User {
  id: number;
  username: string;
  email: string;
}

export interface Session {
  token: string;
  user: User;
}

/**
 * A value kept in localStorage that components can subscribe to.
 * `undefined` means "not known yet" (server render and first paint).
 */
export function createStored<T>(key: string) {
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let value: T | null = null;

  const get = (): T | null => {
    const latest = localStorage.getItem(key);
    if (latest !== raw) {
      raw = latest;
      try {
        value = latest ? (JSON.parse(latest) as T) : null;
      } catch {
        value = null;
      }
    }
    return value;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  };
  return {
    get,
    set(next: T | null) {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
      for (const listener of listeners) listener();
    },
    useValue: (): T | null | undefined =>
      useSyncExternalStore<T | null | undefined>(
        subscribe,
        get,
        () => undefined,
      ),
  };
}

export const session = createStored<Session>("weathercast.session");
