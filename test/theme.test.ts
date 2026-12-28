/**
 * Contracts (docs/testing.md): every author error names file, line, column, code and hint; an unknown token
 * placeholder fails the build (slice A5). Each `fixtures/invalid/themes/<name>/` is the default theme's tokens with
 * one error. Each row builds a content root whose config names that theme, so the error must stop
 * `sheetsmith build` before Typst runs, with no output. JSON holds no comment, so the expected error is this
 * table's row rather than an expect line in the file; a theme that does not exist is reported at the config's
 * `theme` line.
 *
 * Inheritance and print safety (docs/specs/lab.md, slice C3): small themes are written into a content root, so each
 * row shows the whole chain. Tokens, places and minimums are written by hand.
 */
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, it, vi } from "vitest";

import { check } from "../src/cli/check.ts";
import { CONFIG_FILE } from "../src/config/load.ts";
import { toolDir } from "../src/paths.ts";
import { buildContent } from "../src/render/build.ts";
import { stageShared } from "../src/render/stage.ts";
import { loadTheme } from "../src/theme/load.ts";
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

/** A content root whose `themes/<name>/tokens.json` hold `files`; its config names the theme `school`. */
function contentRoot(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "sheetsmith-theme-"));
  roots.push(root);
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(path.join(root, "themes", name), { recursive: true });
    writeFileSync(path.join(root, "themes", name, "tokens.json"), source);
  }
  // The theme under a second name, and a theme outside the content root under a name inside it.
  symlinkSync("school", path.join(root, "themes", "alias"));
  symlinkSync(
    path.join(toolDir, "themes", "default"),
    path.join(root, "themes", "outside"),
  );
  writeFileSync(
    path.join(root, CONFIG_FILE),
    `tool: ${toolVersion}\ntheme: ./themes/school\nsubjects: { physics: { en: Physics } }\n`,
  );
  return root;
}

const load = (root: string) =>
  loadTheme("./themes/school", root, { file: "config", line: 1, column: 1 });

function themeWithAssets() {
  const root = mkdtempSync(path.join(os.tmpdir(), "sheetsmith-theme-"));
  roots.push(root);
  const source = path.join(root, "_test/assets/icons");
  const staged = path.join(root, "build/.sheetsmith/theme-assets/icons");
  mkdirSync(source, { recursive: true });
  writeFileSync(path.join(root, "_test/tokens.json"), '{"extends":"default"}');
  writeFileSync(path.join(source, "mark"), "first");
  const theme = loadTheme("./_test", root, {
    file: "config",
    line: 1,
    column: 1,
  });
  if (!theme.ok) throw new Error(JSON.stringify(theme.diagnostics));
  return { root, source, staged, theme: theme.value };
}

it("a second build replaces nested read-only theme assets without following links", () => {
  const { root, source, staged, theme } = themeWithAssets();
  symlinkSync(".", path.join(source, "link"));
  chmodSync(source, 0o555);
  try {
    stageShared(root, theme);
    expect(lstatSync(path.join(staged, "link")).isSymbolicLink()).toBe(true);
    writeFileSync(path.join(source, "mark"), "second");
    stageShared(root, theme);
    expect(readFileSync(path.join(staged, "mark"), "utf8")).toBe("second");
  } finally {
    chmodSync(source, 0o755);
    if (lstatSync(staged, { throwIfNoEntry: false })?.isDirectory())
      chmodSync(staged, 0o755);
  }
});

it("staging leaves the source intact when a linked theme points into the previous build", () => {
  const { root, source, staged, theme } = themeWithAssets();
  stageShared(root, theme);
  const moved = path.join(staged, "_test");
  renameSync(theme.dir, moved);
  symlinkSync(moved, theme.dir, "dir");
  expect(() => {
    stageShared(root, theme);
  }).toThrow(expect.objectContaining({ code: "build/output-names" }));
  expect(readFileSync(path.join(source, "mark"), "utf8")).toBe("first");
});

it("a theme takes what it does not set from the nearest theme that does", () => {
  const root = contentRoot({
    school: `{ "extends": "../base", "color": { "line": "#000000" }, "header": { "fields": [] } }`,
    base: `{ "extends": "default", "color": { "line": "#222222", "text": "#333333" }, "stroke": { "rule": "2pt" } }`,
  });
  mkdirSync(path.join(root, "themes", "base", "fonts"));
  const theme = load(root);
  if (!theme.ok) throw new Error(JSON.stringify(theme.diagnostics));
  const { tokens, fontDirs, locate } = theme.value;
  expect(tokens).toMatchObject({
    extends: null,
    color: { line: "#000000", text: "#333333", accent: "#1f5fbf" },
    stroke: { rule: "2pt", field: "0.5pt" },
    header: { fields: [], rule: true },
  });
  expect(fontDirs).toEqual([
    path.join(root, "themes", "base", "fonts"),
    path.join(toolDir, "themes", "default", "fonts"),
  ]);
  expect(locate(["color", "text"])).toEqual({
    file: path.join(root, "themes", "base", "tokens.json"),
    line: 1,
    column: 63,
  });
});

it.each([
  {
    name: "extends no theme there is",
    files: { school: `{ "extends": "../none" }` },
    expected: ["theme/not-found school 1:14"],
  },
  {
    name: "extends a theme outside the content root",
    files: { school: `{ "extends": "../outside" }` },
    expected: ["theme/not-found school 1:14"],
  },
  {
    name: "closes a cycle",
    files: {
      school: `{ "extends": "../base" }`,
      base: `{ "extends": "../school" }`,
    },
    expected: ["theme/extends-cycle base 1:14"],
  },
  {
    name: "extends itself under another name",
    files: { school: `{ "extends": "../alias" }` },
    expected: ["theme/extends-cycle school 1:14"],
  },
  {
    name: "does not say what it extends",
    files: { school: `{ "color": { "line": "#000000" } }` },
    expected: ["theme/missing-field school 1:1"],
  },
  {
    name: "sets a key twice",
    files: {
      school: `{ "extends": "default", "color": { "text": "#000000" }, "color": { "line": "#ffffff" } }`,
    },
    expected: ["theme/syntax school 1:57"],
  },
  {
    name: "inherits an unknown key",
    files: {
      school: `{ "extends": "../base" }`,
      base: `{ "extends": "default", "__proto__": { "line": "#000000" } }`,
    },
    expected: ["theme/unknown-key base 1:25"],
  },
  {
    name: "names a missing header image",
    files: {
      school: `{ "extends": "default", "header": { "logo": "mark.png" } }`,
    },
    expected: ["theme/wrong-type school 1:45"],
  },
  {
    name: "has lines closer than 1 mm",
    files: {
      school: `{ "extends": "default", "field": { "grid": "0.01mm" } }`,
    },
    expected: ["theme/wrong-type school 1:44"],
  },
  {
    name: "allows a token the lint does not check",
    files: {
      school: `{ "extends": "default", "lint": { "allow": ["color.dark"] } }`,
    },
    expected: ["theme/unknown-key school 1:45"],
  },
  {
    // One finding per rule, each just below its minimum: 0.399, 0.397 pt, 9.9 pt and 6.99 pt, the last inherited.
    name: "does not print safely",
    files: {
      school: `{ "extends": "../base",
"color": { "line": "#9a9999", "field-line": "#999999", "text": "#ffffff" },
"stroke": { "rule": "0.14mm", "field": "0.4pt" },
"size": { "body": "9.9pt" } }`,
      base: `{ "extends": "default", "size": { "small": "6.99pt", "label": "7pt" } }`,
    },
    expected: [
      "theme/print-safety base 1:44",
      "theme/print-safety school 2:20",
      "theme/print-safety school 2:64",
      "theme/print-safety school 3:21",
      "theme/print-safety school 4:19",
    ],
  },
])("a theme that $name fails", ({ files, expected }) => {
  const theme = load(contentRoot(files));
  expect(
    theme.ok
      ? []
      : theme.diagnostics.map(
          ({ code, location }) =>
            `${code} ${path.basename(path.dirname(location?.file ?? ""))} ${location?.line ?? 0}:${location?.column ?? 0}`,
        ),
  ).toEqual(expected);
});

it("a finding the theme allows is a note, in valid JSON and as a line, and exits with 0", async () => {
  const root = contentRoot({
    school: `{ "extends": "../base", "color": { "line": "#c0c0c0" } }`,
    base: `{ "extends": "default", "lint": { "allow": ["color.line"] } }`,
  });
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  try {
    expect(check(["--format", "json"], root)).toBe(0);
    expect(JSON.parse(stdout.mock.calls.join(""))).toMatchObject({
      errors: [],
      notes: [
        {
          file: path.join("themes", "school", "tokens.json"),
          line: 1,
          column: 44,
          code: "theme/print-safety",
        },
      ],
    });
    stdout.mockClear();
    expect(check([], root)).toBe(0);
    expect(stdout.mock.calls.join("")).toMatch(
      /^note: themes\/school\/tokens\.json:1:44 theme\/print-safety .+\nChecked /,
    );
  } finally {
    stdout.mockRestore();
  }

  // Also beside the errors of a document, for which a build stops before it renders anything.
  const folder = path.join(root, "documents", "physics", "broken");
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "document.yaml"), "schema: 1\n");
  const built = await buildContent({
    cwd: root,
    variants: ["write"],
    png: false,
  });
  expect(built.diagnostics).not.toEqual([]);
  expect(built.notes).toMatchObject([{ code: "theme/print-safety" }]);
});
