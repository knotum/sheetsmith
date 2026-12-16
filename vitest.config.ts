import { defineConfig } from "vitest/config";

/**
 * Two layers (docs/testing.md): `logic` runs in the agent loop (`just verify`), `render` needs the pinned Typst and
 * runs with `just check`. A render test is named `*.render.test.ts`.
 */
export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        test: {
          name: "logic",
          include: ["src/**/*.test.ts", "test/**/*.test.ts"],
          exclude: ["**/*.render.test.ts"],
        },
      },
      {
        test: {
          name: "render",
          include: ["src/**/*.render.test.ts", "test/**/*.render.test.ts"],
          testTimeout: 120_000,
          hookTimeout: 300_000,
        },
      },
    ],
  },
});
