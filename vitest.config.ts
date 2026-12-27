import { defineConfig } from "vitest/config";

/**
 * Two layers (docs/testing.md): `logic` runs in the agent loop (`just verify`), `render` needs the pinned Typst and
 * runs with `just check`. A render test is named `*.render.test.ts`. The project `archive` tests one finished archive
 * (`just bundle-test <archive>`) and belongs to neither command.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "logic",
          include: ["src/**/*.test.ts", "test/**/*.test.ts"],
          exclude: ["**/*.render.test.ts", "**/*.archive.test.ts"],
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
      {
        test: {
          name: "archive",
          include: ["test/**/*.archive.test.ts"],
          testTimeout: 120_000,
          hookTimeout: 300_000,
        },
      },
    ],
  },
});
