import type { Kind } from "@/lib/weather";

const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4",
  close: "M6 6l12 12M18 6 6 18",
  locate: "M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
  bookmark: "M6 4h12v16l-6-4.5L6 20V4Z",
  share:
    "M9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 5.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 18.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8.7 10.6l6.6-3.7M8.7 13.4l6.6 3.7",
  arrow: "M12 20V4M12 4l-5 6M12 4l5 6",
  back: "M15 5l-7 7 7 7",
} as const;

export function Icon({
  name,
  className = "size-5",
  filled = false,
}: {
  name: keyof typeof PATHS;
  className?: string;
  filled?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

const CLOUD =
  "M7 17.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 9 4.3 4.3 0 0 1 17 17.5Z";
const HIGH_CLOUD =
  "M7 14.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 6 4.3 4.3 0 0 1 17 14.5Z";

export function WeatherIcon({
  kind,
  isDay = true,
  className = "size-7",
}: {
  kind: Kind;
  isDay?: boolean;
  className?: string;
}) {
  const drops = (d: string) => <path d={d} className="stroke-rain" />;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {kind === "clear" &&
        (isDay ? (
          <g className="stroke-sun">
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4" />
          </g>
        ) : (
          <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />
        ))}
      {kind === "partly" && (
        <>
          {isDay ? (
            <path
              className="stroke-sun"
              d="M5.2 9.8A4 4 0 0 1 12.4 6M8.5 2v1.4M2.6 4.6l1 1M1.6 10.4H3M14 3.8l-.9 1"
            />
          ) : (
            <path d="M5 9.2A5 5 0 0 1 9.4 2.8a4 4 0 0 0 3.8 3" />
          )}
          <path d="M9 20a3.5 3.5 0 0 1-.3-7 4.9 4.9 0 0 1 9.4-.4A3.8 3.8 0 0 1 18 20Z" />
        </>
      )}
      {kind === "cloudy" && <path d={CLOUD} />}
      {kind === "fog" && (
        <>
          <path d="M7 12.5a4 4 0 0 1-.4-7A5.5 5.5 0 0 1 17.2 5 4 4 0 0 1 18 12.5" />
          <path d="M4 16h16M6.5 19.5h11" />
        </>
      )}
      {(kind === "drizzle" || kind === "rain") && (
        <>
          <path d={HIGH_CLOUD} />
          {drops(
            kind === "rain"
              ? "M8.5 17.5 7.4 21M12.5 17.5 11.4 21M16.5 17.5 15.4 21"
              : "M9.5 18l-.4 1.3M14.5 18l-.4 1.3",
          )}
        </>
      )}
      {kind === "snow" && (
        <>
          <path d={HIGH_CLOUD} />
          {drops("M8 18.2v.01M12 20.5v.01M16 18.2v.01M12 17.4v.01")}
        </>
      )}
      {kind === "thunder" && (
        <>
          <path d={HIGH_CLOUD} />
          <path className="stroke-sun" d="M12.8 12.5 10 17h3.6L11.4 21.5" />
        </>
      )}
    </svg>
  );
}
