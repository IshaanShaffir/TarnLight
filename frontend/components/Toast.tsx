"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

interface Message {
  text: string;
  link?: { href: string; label: string };
}

let message: Message | null = null;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();

function show(next: Message | null) {
  message = next;
  for (const listener of listeners) listener();
}

export function toast(text: string, link?: Message["link"]) {
  clearTimeout(timer);
  show({ text, link });
  timer = setTimeout(() => show(null), 6000);
}

export function Toaster() {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => message,
    () => null,
  );
  return (
    <output className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      {current && (
        <div className="pointer-events-auto flex items-center gap-4 rounded-xl bg-ink px-4 py-3 font-medium text-[#14202a] shadow-xl">
          {current.text}
          {current.link && (
            <Link
              href={current.link.href}
              onClick={() => show(null)}
              className="shrink-0 underline underline-offset-4"
            >
              {current.link.label}
            </Link>
          )}
        </div>
      )}
    </output>
  );
}
