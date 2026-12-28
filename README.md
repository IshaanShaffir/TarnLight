# TarnLight

The sky over any city, now and for the next two days. The page draws the city's real sky (sun and
moon position, moon phase, cloud, rain, snow, fog, wind) and you drag along a 48-hour timeline to
watch it change.

The app used to be called WeatherCast. The database, Docker images, Java packages, Render service and
saved browser data keep that name, so nobody is signed out and nothing has to be migrated.

Signed-in users can save cities, share them with other users, and keep their units on every device.

`/trails` opens any trail on OpenStreetMap, anywhere in the world, as a 3D mountain with the forecast
moving over it. Everything loads in the browser when a trail is opened, with no keys: routes from
[Overpass](https://overpass-api.de/), search from [Waymarked Trails](https://hiking.waymarkedtrails.org/) and
[Photon](https://photon.komoot.io/), heights from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/),
ground colours from [EOxCloudless](https://cloudless.eox.at) and weather at each height from Open-Meteo. These are free,
shared services, so the app has to stay non-commercial and keep its credits.

## How it fits together

| Part | Stack | Job |
| --- | --- | --- |
| `frontend/` | Next.js 16, React 19, Tailwind 4, TanStack Query, WebGL | Everything you see. Fetches weather straight from [Open-Meteo](https://open-meteo.com/) (no key needed). |
| `backend/` | Java 17, Spring Boot 4, PostgreSQL, Flyway, JWT | Accounts, preferences, saved and shared cities. |

Weather loads without the backend, so guests get a forecast even while a free-tier server is waking up.

Where to look in the frontend:

- `lib/sky.ts` works out sun, moon and colours for a place and time
- `components/skyShader.ts` and `components/Sky.tsx` draw them
- `lib/weather.ts` fetches and parses forecasts, and writes the one-line outlook
- `components/Timeline.tsx` is the 48-hour scrubber
- `lib/api.ts` is the only file that talks to the backend

The backend also has its own `/weather` and `/dashboard` forecast endpoints, backed by
OpenWeatherMap. The website doesn't use them, and they are closed in `SecurityConfig` so nobody can spend
your OpenWeatherMap allowance.

## Protection against abuse

- `AbuseFilter` limits each visitor to 120 requests a minute, 20 password checks per 10 minutes and 10 new
  accounts an hour, and refuses requests over 16 KB. `AuthService` also stops guessing at one account from
  many addresses. Counts live in memory, so they suit a single server.
- Weather and maps load from each visitor's own browser with no keys, so there is no shared key to steal.
- `frontend/next.config.ts` lists every outside service the pages may contact. Add new ones there.

## Run it

With Docker:

```bash
docker compose up --build
```

Or by hand, with Node 24, JDK 17+, Maven and a PostgreSQL 16 database called `weathercast`:

```bash
cd backend && mvn spring-boot:run     # http://localhost:8080/api
cd frontend && npm install && npm run dev   # http://localhost:3000
```

API docs are at http://localhost:8080/api/swagger-ui.html.

## Settings

Backend environment variables:

| Name | Needed | Notes |
| --- | --- | --- |
| `SPRING_DATASOURCE_URL`, `_USERNAME`, `_PASSWORD` | In production | Default to a local `weathercast` database |
| `JWT_SECRET` | In production | At least 32 random characters. Without one, everyone is signed out at each restart |
| `CORS_ORIGINS` | In production | Comma-separated site addresses |
| `OPENWEATHER_API_KEY` | No | Only for the backend's own weather endpoints, which are closed. Leave it out |
| `SPRING_PROFILES_ACTIVE` | In production | Set to `prod` |

Frontend: `NEXT_PUBLIC_API_URL`, the backend's address ending in `/api`. It is read at build time.

## Tests

```bash
cd backend && mvn test

cd frontend
npm run lint
npm run typecheck
npm test                              # sky, units and forecast logic
npm run build && npm run test:e2e     # browser tests, with the APIs mocked
```

The browser tests use your installed Chrome locally and Playwright's Chromium in CI.
