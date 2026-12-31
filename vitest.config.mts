import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/*.test.ts"] } },
      // Needs the Firestore emulator: npm run test:rules starts it.
      {
        // The web SDK has the same functions, so the phone's code runs in Node.
        resolve: {
          alias: { "@react-native-firebase/firestore": "firebase/firestore" },
        },
        test: {
          name: "rules",
          include: ["tests/rules/*.test.ts"],
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
      // Calls the free public map servers. Run it rarely and by hand.
      { test: { name: "live", include: ["tests/live/*.test.ts"] } },
    ],
  },
});
