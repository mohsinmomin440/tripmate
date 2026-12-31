import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/*.test.ts"] } },
      // Calls the free public map servers. Run it rarely and by hand.
      { test: { name: "live", include: ["tests/live/*.test.ts"] } },
    ],
  },
});
