import { deflateSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";

/** 2026-01-05, 10:30 in the morning in Zurich. */
const NOW = Date.parse("2026-01-05T09:30:00Z") / 1000;
const MIDNIGHT = Date.parse("2026-01-04T23:00:00Z") / 1000;

/** A terrain tile that rises from north to south, packed the way real ones are. */
function tile() {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(256, 0);
  header.writeUInt32BE(256, 4);
  header.set([8, 2], 8);
  const rows = Buffer.alloc(256 * (1 + 256 * 3));
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const height = 32768 + 1500 + y * 2;
      rows.set([height >> 8, height & 255, 0], y * (1 + 256 * 3) + 1 + x * 3);
    }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function mockTrails(page: Page) {
  const cors = { "access-control-allow-origin": "*" };
  await page.clock.setFixedTime(NOW * 1000);
  await page.route("**elevation-tiles-prod/**", (route) =>
    route.fulfill({ body: tile(), contentType: "image/png", headers: cors }),
  );
  // The mountain has to manage without satellite pictures.
  await page.route("**tiles.maps.eox.at/**", (route) =>
    route.fulfill({ status: 503, headers: cors }),
  );
  await page.route("**overpass**", (route) => {
    const query = new URLSearchParams(route.request().postData() ?? "");
    const near = query.get("data")?.includes("tags center");
    const elements = near
      ? [
          {
            type: "way",
            id: 7,
            tags: { name: "Lake Path" },
            center: { lat: 46.021, lon: 7.751 },
          },
          {
            type: "relation",
            id: 5,
            tags: { name: "Ridge Walk" },
            center: { lat: 46.03, lon: 7.76 },
          },
        ]
      : [
          {
            type: "relation",
            id: 5,
            tags: { name: "Ridge Walk" },
            members: [
              {
                type: "way",
                role: "",
                geometry: [
                  { lat: 46.02, lon: 7.75 },
                  { lat: 46.01, lon: 7.75 },
                ],
              },
              {
                type: "way",
                role: "",
                geometry: [
                  { lat: 46.0, lon: 7.752 },
                  { lat: 46.01, lon: 7.75 },
                ],
              },
            ],
          },
          {
            type: "node",
            id: 9,
            lat: 46.0,
            lon: 7.76,
            tags: { natural: "peak", name: "Testhorn" },
          },
        ];
    return route.fulfill({ json: { elements }, headers: cors });
  });
  await page.route("**/list/search?*", (route) =>
    route.fulfill({
      json: { results: [{ id: 5, name: "Ridge Walk" }] },
      headers: cors,
    }),
  );
  await page.route("**photon.komoot.io/**", (route) =>
    route.fulfill({
      headers: cors,
      json: {
        features: [
          {
            properties: {
              osm_type: "N",
              osm_id: 1,
              osm_key: "place",
              name: "Zermatt",
              state: "Valais",
              country: "Switzerland",
            },
            geometry: { coordinates: [7.75, 46.02] },
          },
        ],
      },
    }),
  );
  await page.route("**/v1/forecast?*", (route) => {
    const asked = new URL(route.request().url()).searchParams;
    if (asked.has("current"))
      return route.fulfill({
        json: asked
          .get("latitude")
          ?.split(",")
          .map((_, i) => ({
            timezone: "UTC",
            current: {
              temperature_2m: i,
              weather_code: 1,
              cloud_cover: 10,
              is_day: 1,
            },
          })),
      });
    const heights = asked.get("elevation")?.split(",").map(Number) ?? [0];
    const time = Array.from({ length: 96 }, (_, i) => MIDNIGHT + i * 3600);
    const all = (value: number) => time.map(() => value);
    return route.fulfill({
      json: heights.map((elevation, i) => ({
        timezone: "Europe/Zurich",
        elevation,
        hourly: {
          time,
          temperature_2m: all(5 - i * 3),
          dew_point_2m: all(-2),
          precipitation: time.map((_, h) => (h >= 24 ? 2 : 0)),
          precipitation_probability: time.map((_, h) => (h >= 24 ? 90 : 0)),
          wind_speed_10m: all(3),
          wind_gusts_10m: all(5),
          wind_direction_10m: all(270),
          cloud_cover: all(30),
          cloud_cover_low: all(20),
          cloud_cover_high: all(20),
          freezing_level_height: all(4000),
          snow_depth: all(0),
          visibility: all(20000),
          weather_code: time.map((_, h) => (h >= 24 ? 63 : 1)),
        },
      })),
    });
  });
}

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("find a trail from a town, then open it", async ({ page }) => {
  await mockTrails(page);
  await page.goto("/trails");
  await page.getByRole("searchbox").fill("zermatt");
  await expect(page.getByRole("link", { name: /Ridge Walk/ })).toBeVisible();
  await page.getByRole("button", { name: /Zermatt/ }).click();
  await expect(
    page.getByRole("heading", { name: "Trails near Zermatt" }),
  ).toBeVisible();
  // The signed route leads, though the path is closer.
  const list = page.getByRole("region", { name: "Trails near Zermatt" });
  await expect(list.getByRole("listitem").first()).toContainText("Ridge Walk");
  await page.getByRole("link", { name: /Ridge Walk/ }).click();
  await expect(page).toHaveURL(/\/trails\/r5$/);
  await expect(page.getByRole("heading", { name: "Ridge Walk" })).toBeVisible();
});

test("the mountain on the horizon follows the card you're on", async ({
  page,
}) => {
  await mockTrails(page);
  await page.goto("/trails");
  const summit = page.getByText(/right now$/).locator("..");
  await page.getByRole("link", { name: /Yoshida route/ }).focus();
  await expect(summit.first()).toContainText("Mount Fuji");
  await page.getByRole("link", { name: /Platteklip Gorge/ }).focus();
  await expect(summit.first()).toContainText("Table Mountain");
  await expect(summit.first()).toContainText("7°, mostly clear right now");
});

test("a famous walk opens without the map server", async ({ page }) => {
  await mockTrails(page);
  await page.route("**overpass**", (route) => route.abort());
  await page.goto("/trails/r2934380");
  await expect(
    page.getByRole("heading", { name: "Platteklip Gorge" }),
  ).toBeVisible();
});

test("a trail's weather follows the time you pick", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/shader|WebGLProgram|Content Security Policy/i.test(message.text()))
      errors.push(message.text());
  });
  await mockTrails(page);
  await page.goto("/trails/r5");
  await expect(page.getByText(/^Dry the whole way\./)).toBeVisible();
  await expect(page.getByText(/there and back/)).toBeVisible();
  await expect(page.getByLabel(/^3D view of Ridge Walk/)).toHaveCSS(
    "opacity",
    "1",
  );

  const time = page.getByRole("slider", { name: "Time of day" });
  await expect(time).toHaveAttribute("aria-valuetext", /^Monday 10:30/);
  await time.focus();
  await time.press("PageUp");
  await expect(time).toHaveAttribute(
    "aria-valuetext",
    /^Monday 11:30.* in, .* up$/,
  );

  await page.getByRole("button", { name: "Tue" }).click();
  await expect(page.getByText(/^Rain from the start\./)).toBeVisible();
  await expect(page.getByText("90%")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a trail that won't load says so and offers another go", async ({
  page,
}) => {
  await page.route("**overpass**", (route) =>
    route.fulfill({
      status: 400,
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.goto("/trails/r5");
  await expect(page.getByText("This trail didn't load.")).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});
