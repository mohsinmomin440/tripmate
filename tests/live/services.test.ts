import { expect, it } from "vitest";
import { fetchRoute, searchPlaces } from "../../src/lib/mapServices";
it("live", async () => {
  const t = Date.now();
  const [a, b] = await Promise.all([
    searchPlaces("baga beach"),
    searchPlaces("fort aguada"),
  ]);
  expect(Date.now() - t).toBeGreaterThan(1000);
  console.log(a[0], b[0]);
  const r = await fetchRoute([a[0], b[0]]);
  console.log(r.distance, r.duration, r.legs.length);
}, 40000);
