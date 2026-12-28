import { expect, type Page, test } from "@playwright/test";

const HOUR = 3600;
/** A Monday, half past noon in Lisbon. */
const NOW = Date.parse("2026-01-05T12:30:00Z") / 1000;
const MIDNIGHT = Date.parse("2026-01-05T00:00:00Z") / 1000;
const LISBON = {
  name: "Lisbon",
  countryCode: "PT",
  latitude: 38.72,
  longitude: -9.14,
};
const SESSION = {
  token: "t",
  user: { id: 1, username: "ana", email: "ana@example.com" },
};

/** Stand in for Open-Meteo: 10° now, 1° warmer each hour, rain from 5 hours on. */
async function mockWeather(page: Page) {
  const at = (time: number, hour: number) => ({
    time,
    temperature_2m: 10 + hour,
    apparent_temperature: 8,
    relative_humidity_2m: 60,
    is_day: 1,
    precipitation: 0,
    weather_code: hour >= 5 ? 61 : 1,
    cloud_cover: 20,
    pressure_msl: 1012,
    wind_speed_10m: 10,
    wind_direction_10m: 270,
    visibility: 20000,
  });
  const hours = Array.from({ length: 49 }, (_, i) => ({
    ...at(NOW - HOUR / 2 + i * HOUR, i),
    precipitation_probability: i >= 5 ? 80 : 0,
    uv_index: 2,
  }));
  const days = Array.from({ length: 7 }, (_, i) => MIDNIGHT + i * 86400);
  const forecast = {
    timezone: "Europe/Lisbon",
    current: at(NOW, 0),
    hourly: Object.fromEntries(
      Object.keys(hours[0]).map((key) => [
        key,
        hours.map((h) => h[key as keyof typeof h]),
      ]),
    ),
    daily: {
      time: days,
      weather_code: days.map(() => 61),
      temperature_2m_max: days.map((_, i) => 15 + i),
      temperature_2m_min: days.map((_, i) => 5 + i),
      sunrise: days.map((d) => d + 8 * HOUR),
      sunset: days.map((d) => d + 17 * HOUR),
      precipitation_probability_max: days.map(() => 80),
    },
  };
  await page.route("**/v1/forecast?*", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has("hourly"))
      return route.fulfill({ json: forecast });
    const count = url.searchParams.get("latitude")?.split(",").length ?? 1;
    return route.fulfill({
      json: Array.from({ length: count }, () => ({
        timezone: "UTC",
        current: at(NOW, 0),
      })),
    });
  });
}

/** Stand in for the backend. Anything not listed answers 404. */
async function mockApi(
  page: Page,
  replies: Record<string, { status?: number; json: unknown }>,
) {
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const reply = replies[`${request.method()} ${path}`];
    return route.fulfill({
      status: reply?.status ?? (reply ? 200 : 404),
      json: reply?.json ?? { message: "Not mocked" },
      headers,
    });
  });
}

const remember = (page: Page, items: Record<string, unknown>) =>
  page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [key, value] of Object.entries(entries))
      localStorage.setItem(`weathercast.${key}`, JSON.stringify(value));
  }, items);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW * 1000);
  await mockWeather(page);
});

test("shows the forecast in the city's own time, with the right weekdays", async ({
  page,
}) => {
  await remember(page, { place: LISBON });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lisbon" })).toBeVisible();
  await expect(page.getByText("Local time 12:30")).toBeVisible();
  await expect(page.getByText(/^Rain likely around 17:00/)).toBeVisible();

  const week = page.getByRole("table").getByRole("rowheader");
  await expect(week).toHaveText([
    "Today",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Sat",
    "Sun",
  ]);
  const today = page.getByRole("row", { name: /Today/ });
  await expect(today).toContainText("5°");
  await expect(today).toContainText("15°");
});

test("guests can switch units, and the choice sticks", async ({ page }) => {
  await remember(page, { place: LISBON });
  await page.goto("/");
  const readout = page.getByRole("slider", { name: "Time" });
  await expect(readout).toHaveAttribute("aria-valuetext", /10°/);
  // Pressing the unit that's already on must not flip to the other one.
  await page.getByRole("button", { name: "°C" }).click();
  await expect(readout).toHaveAttribute("aria-valuetext", /10°/);
  await page.getByRole("button", { name: "°F" }).click();
  await expect(readout).toHaveAttribute("aria-valuetext", /50°/);
  await page.reload();
  await expect(readout).toHaveAttribute("aria-valuetext", /50°/);
});

test("the timeline moves by keyboard and by dragging", async ({ page }) => {
  await remember(page, { place: LISBON });
  await page.goto("/");
  const slider = page.getByRole("slider", { name: "Time" });
  await slider.press("PageUp");
  await expect(slider).toHaveAttribute("aria-valuetext", /Mon 18:30.*rain/i);
  await expect(page.getByText("Monday at 18:30")).toBeVisible();
  await page.getByRole("button", { name: "Back to now" }).click();
  await expect(page.getByText("Local time 12:30")).toBeVisible();

  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw new Error("Timeline isn't laid out");
  await page.mouse.move(box.x + 5, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 80, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText(/^Tuesday at/)).toBeVisible();
});

test("the browser is told what the site may load", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text()))
      blocked.push(message.text());
  });
  await remember(page, { place: LISBON });
  const response = await page.goto("/");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers["x-content-type-options"]).toBe("nosniff");
  await expect(page.getByRole("heading", { name: "Lisbon" })).toBeVisible();
  expect(blocked).toEqual([]);

  // The same rules stop a page from sending anything to a stranger's server
  const sent = await page.evaluate(() =>
    fetch("https://example.com").then(
      () => true,
      () => false,
    ),
  );
  expect(sent).toBe(false);
  expect(blocked).not.toEqual([]);
});

test("opening a page wakes the server, and a slow sign-in says why", async ({
  page,
}) => {
  await mockApi(page, {});
  const woken = page.waitForRequest("**/api/health");
  await page.goto("/auth/login");
  await woken;
  // The server never answers, as if it were still starting
  await page.route("**/api/auth/login", () => {});
  await page.getByLabel("Username or email").fill("maya");
  await page.getByLabel("Password").fill("long enough");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/^Waking the server up/)).toBeVisible();
});

test("search waits for a pause, and works from the keyboard", async ({
  page,
}) => {
  const queries: (string | null)[] = [];
  await page.route("**/v1/search?*", (route) => {
    queries.push(new URL(route.request().url()).searchParams.get("name"));
    return route.fulfill({
      json: {
        results: [
          {
            name: "Porto",
            admin1: "Porto",
            country_code: "PT",
            latitude: 41.15,
            longitude: -8.61,
          },
        ],
      },
    });
  });
  await remember(page, { place: LISBON });
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Search for a city" });
  // Typing only starts to count once the page has come alive.
  await expect(page.getByText("Local time")).toBeVisible();
  await search.pressSequentially("Porto", { delay: 20 });
  await expect(page.getByRole("option", { name: /Porto/ })).toBeVisible();
  expect(queries).toEqual(["Porto"]);
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "Porto" })).toBeVisible();
});

test("a failed location lookup still lands on a city", async ({ page }) => {
  await page.route("https://ipapi.co/**", (route) =>
    route.fulfill({ status: 429, json: { error: true } }),
  );
  await page.route("**/v1/search?*", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "London" })).toBeVisible();
});

test("the globe takes you to the city you click", async ({ page }) => {
  await remember(page, { place: LISBON });
  await page.goto("/");
  const globe = page.getByRole("img", { name: /^A globe/ });
  await globe.scrollIntoViewIfNeeded();
  const box = await globe.boundingBox();
  if (!box) throw new Error("The globe has no size");
  // The view is centred on Lisbon, which puts London up and a little to the right.
  const radius = Math.min(box.width, box.height) * 0.45;
  await globe.click({
    position: {
      x: box.width / 2 + 0.0976 * radius,
      y: box.height / 2 - 0.226 * radius,
    },
  });
  await expect(page.getByRole("heading", { name: "London" })).toBeVisible();
});

test("the globe can pick a city for you", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await remember(page, { place: LISBON });
  await page.goto("/");
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(page.getByRole("heading", { name: "Tokyo" })).toBeVisible();
});

test("a forecast failure can be retried", async ({ page }) => {
  await remember(page, { place: LISBON });
  await page.route("**/v1/forecast?*", (route) =>
    route.fulfill({ status: 500, body: "" }),
  );
  await page.goto("/");
  await expect(page.getByText(/forecast didn't load/)).toBeVisible();
  await page.unroute("**/v1/forecast?*");
  await mockWeather(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Local time 12:30")).toBeVisible();
});

test("a wrong password says so and keeps what you typed", async ({ page }) => {
  await mockApi(page, {
    "POST /auth/login": {
      status: 401,
      json: { message: "Wrong username or password" },
    },
  });
  await page.goto("/auth/login");
  await page.getByLabel("Username or email").fill("ana");
  await page.getByLabel("Password").fill("nope");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong username or password")).toBeVisible();
  await expect(page.getByLabel("Username or email")).toHaveValue("ana");
});

test("sign-up shows the server's reason next to the field", async ({
  page,
}) => {
  await mockApi(page, {
    "POST /auth/register": {
      status: 400,
      json: { message: "x", errors: { email: "Email must be valid" } },
    },
  });
  await page.goto("/auth/register");
  await page.getByLabel("Username").fill("ana");
  await page.getByLabel("Email").fill("ana@example");
  await page.getByLabel("Password").fill("long enough");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Email")).toHaveAccessibleDescription(
    "Email must be valid",
  );
});

test("sign-up saves the guest's units before the account loads its own", async ({
  page,
}) => {
  const calls: string[] = [];
  await remember(page, {
    place: LISBON,
    units: {
      temperatureUnit: "FAHRENHEIT",
      windSpeedUnit: "MPH",
      use24Hour: false,
    },
  });
  await mockApi(page, {
    "POST /auth/register": {
      status: 201,
      json: { token: "t", ...SESSION.user },
    },
    "PUT /dashboard/preferences": { json: {} },
  });
  page.on("request", (request) => {
    if (
      request.url().endsWith("/preferences") &&
      request.method() !== "OPTIONS"
    )
      calls.push(`${request.method()} ${request.postData() ?? ""}`);
  });
  await page.goto("/auth/register");
  await page.getByLabel("Username").fill("ana");
  await page.getByLabel("Email").fill("ana@example.com");
  await page.getByLabel("Password").fill("long enough");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: /^Account/ })).toBeVisible();
  await expect.poll(() => calls.length).toBeGreaterThan(1);
  expect(calls[0]).toMatch(/^PUT .*FAHRENHEIT.*MPH/);
});

test("an expired session falls back to guest mode", async ({ page }) => {
  await remember(page, { place: LISBON, session: SESSION });
  const expired = { status: 401, json: { message: "Please sign in again" } };
  await mockApi(page, {
    "GET /favourites": expired,
    "GET /user/profile": expired,
    "GET /dashboard/preferences": expired,
    "GET /sharing/shared-with-me": expired,
  });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Local time 12:30")).toBeVisible();
});

test("saved places without coordinates are looked up and repaired", async ({
  page,
}) => {
  await remember(page, { place: LISBON, session: SESSION });
  await mockApi(page, {
    "GET /favourites": {
      json: [
        {
          id: 7,
          city: "Oslo",
          countryCode: "NO",
          displayName: "Oslo, NO",
          latitude: null,
          longitude: null,
        },
      ],
    },
    "GET /sharing/shared-with-me": { json: [] },
    "PUT /favourites/7": { json: {} },
  });
  await page.route("**/v1/search?*", (route) =>
    route.fulfill({
      json: {
        results: [
          { name: "Oslo", country_code: "NO", latitude: 59.9, longitude: 10.7 },
        ],
      },
    }),
  );
  const repair = page.waitForRequest(
    (r) => r.method() === "PUT" && r.url().endsWith("/favourites/7"),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your places" }),
  ).toBeVisible();
  expect((await repair).postDataJSON()).toEqual({
    latitude: 59.9,
    longitude: 10.7,
  });
});

test("one reading shows at a time, and you can switch", async ({ page }) => {
  await remember(page, { place: LISBON });
  await page.goto("/");
  // It's a windy day, so it opens on the wind.
  await expect(page.getByText("From the W", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sun", exact: true }).click();
  await expect(page.getByText("08:00 to 17:00")).toBeVisible();
  await expect(page.getByText("From the W", { exact: true })).toBeHidden();
});

test("a phone starts with three days and can show the week", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await remember(page, { place: LISBON });
  await page.goto("/");
  const days = page.getByRole("table").getByRole("rowheader");
  await expect(days).toHaveCount(3);
  await page.getByRole("button", { name: "Show all 7 days" }).click();
  await expect(days).toHaveCount(7);
});

test("tall screens have no gap above the timeline", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1366 });
  await remember(page, { place: LISBON });
  await page.goto("/");
  const week = await page.getByRole("table").boundingBox();
  const next = await page
    .getByRole("heading", { name: "Next 48 hours" })
    .boundingBox();
  if (!week || !next) throw new Error("Missing panels");
  expect(next.y - week.y - week.height).toBeLessThan(120);
});

test("nothing spills off a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await remember(page, { place: LISBON });
  await page.goto("/");
  await expect(page.getByText("Local time 12:30")).toBeVisible();
  const spill = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(spill).toBeLessThanOrEqual(0);
});
