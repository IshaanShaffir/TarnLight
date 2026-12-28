"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { locate } from "@/lib/startPlace";
import { type Place, searchPlaces } from "@/lib/weather";
import { Icon } from "./Icon";
import { toast } from "./Toast";

const countries = new Intl.DisplayNames("en", { type: "region" });
export function placeDetail({ region, countryCode }: Place) {
  const country = countryCode ? countries.of(countryCode) : undefined;
  return [region, country].filter(Boolean).join(", ");
}

export function SearchBox({ onSelect }: { onSelect: (place: Place) => void }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 220);
    return () => clearTimeout(timer);
  }, [text]);

  const typed = text.trim().length >= 2;
  const search = useQuery({
    queryKey: ["search", query],
    queryFn: ({ signal }) => searchPlaces(query, signal),
    enabled: query.length >= 2,
    placeholderData: keepPreviousData,
  });
  const results = typed ? (search.data ?? []) : [];
  const settled = query === text.trim() && !search.isFetching;

  const close = () => {
    setText("");
    setOpen(false);
    setActive(0);
    input.current?.blur();
  };
  const choose = (place: Place) => {
    onSelect(place);
    close();
  };
  const goToMyLocation = async () => {
    close();
    try {
      onSelect(await locate());
    } catch {
      toast("Couldn't get your location. Check your browser's permission.");
    }
  };

  // The last row is always "Use my location".
  const count = results.length + 1;
  const pick = (index: number) =>
    index < results.length ? choose(results[index]) : goToMyLocation();
  const optionClass = (index: number) =>
    `flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left ${index === active ? "bg-[#24384a]" : ""}`;

  return (
    <search className="relative w-full">
      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2"
      />
      <input
        ref={input}
        role="combobox"
        aria-label="Search for a city"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        placeholder="Search for a city"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
          else if (event.key === "Enter") {
            if (typed && !results.length) return;
            pick(Math.min(active, count - 1));
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (Math.min(i, count - 1) + step + count) % count);
          }
        }}
        className="field rounded-full! bg-[rgb(6_14_24/0.5)]! pl-10!"
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Cities"
          // Keep focus in the input, so blur doesn't close the list before the click lands.
          onMouseDown={(event) => event.preventDefault()}
          tabIndex={-1}
          className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-line bg-[#14222e] py-1.5 shadow-2xl"
        >
          {typed && settled && results.length === 0 && (
            <p className="px-4 py-2.5 text-soft">
              {search.isError
                ? "Search isn't responding. Try again in a moment."
                : `No city matches "${query}".`}
            </p>
          )}
          {results.map((place, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input handles the keyboard.
            <div
              key={`${place.latitude},${place.longitude}`}
              id={`${listId}-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === active}
              onClick={() => choose(place)}
              onMouseEnter={() => setActive(index)}
              className={optionClass(index)}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{place.name}</span>
                <span className="block truncate text-sm text-soft">
                  {placeDetail(place)}
                </span>
              </span>
            </div>
          ))}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input handles the keyboard. */}
          <div
            id={`${listId}-${results.length}`}
            role="option"
            tabIndex={-1}
            aria-selected={active === results.length}
            onClick={goToMyLocation}
            onMouseEnter={() => setActive(results.length)}
            className={optionClass(results.length)}
          >
            <Icon name="locate" className="size-4.5" />
            Use my location
          </div>
        </div>
      )}
    </search>
  );
}
