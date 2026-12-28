"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getProfile } from "@/lib/api";
import { session } from "@/lib/session";

export function Avatar({
  name,
  url,
  className = "size-10",
}: {
  name: string;
  url?: string | null;
  className?: string;
}) {
  const [broken, setBroken] = useState<string>();
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-sun font-semibold text-[#20160a] ${className}`}
    >
      {url && url !== broken ? (
        // biome-ignore lint/performance/noImgElement: user-supplied URL on any host.
        <img
          src={url}
          alt=""
          onError={() => setBroken(url)}
          className="size-full object-cover"
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}

export function AccountMenu() {
  const current = session.useValue();
  const user = current?.user;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const profile = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: getProfile,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (current === undefined) return <div className="size-10" />;
  if (!user)
    return (
      <Link href="/auth/login" className="btn btn-quiet whitespace-nowrap">
        Sign in
      </Link>
    );

  const item = "block w-full px-4 py-2.5 text-left hover:bg-lift";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Account: ${user.username}`}
        onClick={() => setOpen(!open)}
        className="block rounded-full"
      >
        <Avatar name={user.username} url={profile.data?.avatarUrl} />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-30 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-[#14222e] py-1.5 shadow-2xl">
          <p className="truncate px-4 py-2 text-sm text-soft">
            {user.username}
          </p>
          <Link href="/settings" className={item}>
            Settings
          </Link>
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              session.set(null);
              queryClient.removeQueries({
                predicate: ({ queryKey }) => queryKey[1] === user.id,
              });
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
