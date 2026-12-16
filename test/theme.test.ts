/**
 * Contracts (docs/testing.md): every author error names file, line, column, code and hint; an unknown token
 * placeholder fails the build (slice A5). Each `fixtures/invalid/themes/<name>/` is the default theme's tokens with
 * one error. Each row builds a content root whose config names that theme, so the error must stop
 * `sheetsmith build` before Typst runs, with no output. JSON holds no comment, so the expected error is this
 * table's row rather than an expect line in the file; a theme that does not exist is reported at the config's
 * `theme` line.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, it } from "vitest";

import { CONFIG_FILE } from "../src/config/load.ts";
import { toolDir } from "../src/paths.ts";
import { buildContent } from "../src/render/build.ts";
import { toolVersion } from "../src/version.ts";

const themes = path.join(toolDir, "fixtures", "invalid", "themes");
const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

it.each([
  {
    name: "unknown-placeholder",
    code: "theme/unknown-placeholder",
    at: [17, 23],
  },
  {
    name: "unknown-locale-key",
    code: "theme/unknown-placeholder",
    at: [17, 47],
  },
  { name: "unknown-key", code: "theme/unknown-key", at: [3, 3] },
  { name: "wrong-type", code: "theme/wrong-type", at: [9, 137] },
  { name: "incomplete", code: "theme/missing-field", at: [1, 1] },
  { name: "syntax", code: "theme/syntax", at: [3, 1] },
  { name: "no-such-theme", code: "theme/not-found", at: [2, 8] },
])(
  "a build with the theme $name fails with $code",
  async ({ name, code, at }) => {
    const root = mkdtempSync(path.join(os.tmpdir(), "sheetsmith-theme-"));
    roots.push(root);
    const config = path.join(root, CONFIG_FILE);
    writeFileSync(
      config,
      [
        `tool: ${toolVersion}`,
        `theme: ${JSON.stringify(path.join(themes, name))}`,
        "lang: en",
        "subjects: { physics: { en: Physics } }",
        "",
      ].join("\n"),
    );

    const report = await buildContent({
      cwd: root,
      variants: ["write"],
      png: false,
    });

    expect(report.outputs).toEqual([]);
    expect(
      report.diagnostics.map(({ code: found, location }) => ({
        found,
        location,
      })),
    ).toEqual([
      {
        found: code,
        location: {
          file:
            code === "theme/not-found"
              ? config
              : path.join(themes, name, "tokens.json"),
          line: at[0],
          column: at[1],
        },
      },
    ]);
    expect(report.diagnostics[0]?.hint.trim()).not.toBe("");
  },
);
