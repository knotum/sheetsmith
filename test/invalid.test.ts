/**
 * Contract: every author error names file, line, column, code and hint (docs/testing.md). A negative fixture's
 * first line names the one error it must produce: `# expect: <code> <line>:<column>` (in an SVG figure, the same in
 * an XML comment: `<!-- expect: … -->`).
 *
 * - `fixtures/invalid/<name>.yaml` is checked as a document.
 * - `fixtures/invalid/config/<name>/` is a content root, checked as a whole from inside it; the expect line sits in
 *   the file the error belongs to (the config, a document for discovery errors, or a figure for `lint/sentinel` and
 *   `render/missing-font`). It also runs through `sheetsmith check`, which must print the error as
 *   `path:line:col code message` with a `hint:` line and exit 1.
 *
 * The hint for a misspelt key names the key that was most likely meant, and none when that would be a guess.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it, vi } from "vitest";

import { checkContent, checkDocument } from "../src/check.ts";
import { check as checkCommand } from "../src/cli/check.ts";
import { loadDocumentSource } from "../src/document/load.ts";
import type { Diagnostic } from "../src/errors.ts";
import { toolDir } from "../src/paths.ts";

const invalid = path.join(toolDir, "fixtures", "invalid");
const roots = path.join(invalid, "config");

const cases = [
  ...readdirSync(invalid)
    .filter((name) => name.endsWith(".yaml"))
    .map((name) => {
      const file = path.join(invalid, name);
      return {
        name,
        files: [file],
        check: () => checkDocument(file),
        root: undefined,
      };
    }),
  ...readdirSync(roots).map((name) => {
    const root = path.join(roots, name);
    const files = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(?:ya?ml|svg)$/.test(file))
      .map((file) => path.join(root, file));
    return {
      name: `config/${name}`,
      files,
      check: () => checkContent({ cwd: root }).diagnostics,
      root,
    };
  }),
];

/** The error a fixture file declares in its first line, if it declares one. */
function expectation(file: string) {
  const firstLine = readFileSync(file, "utf8").split("\n", 1)[0] ?? "";
  const match = /^(?:# |<!-- )expect: (\S+) (\d+):(\d+)(?: -->)?$/.exec(
    firstLine,
  );
  if (match === null) return [];
  const [, code, line, column] = match;
  return [
    { code, location: { file, line: Number(line), column: Number(column) } },
  ];
}

it.each(cases)("$name reports its expected error", ({ files, check, root }) => {
  const expected = files.flatMap(expectation);
  expect(expected).toHaveLength(1);

  const diagnostics: readonly Diagnostic[] = check();

  expect(diagnostics.map(({ code, location }) => ({ code, location }))).toEqual(
    expected,
  );
  expect(diagnostics[0]?.hint.trim()).not.toBe("");

  if (root === undefined) return;
  const [{ code, location }] = expected as [(typeof expected)[number]];
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  try {
    expect(checkCommand([], root)).toBe(1);
    const [where, hint] = stdout.mock.calls.join("").split("\n");
    const prefix = `${path.relative(root, location.file)}:${location.line}:${location.column} ${code} `;
    expect(where?.slice(0, prefix.length)).toBe(prefix);
    expect(hint).toMatch(/^ {2}hint: \S/);
  } finally {
    stdout.mockRestore();
  }
});

it.each([
  ["liens", "lines", "items: [{ part: { work: { liens: 4 } } }]"],
  ["promt", "prompt", "items: [{ part: { promt: Why? } }]"],
  ["max-pages", "max_pages", "max-pages: 2"],
  [
    "heigth",
    "height",
    "items: [{ part: { work: { canvas: { src: a.svg, heigth: 7cm } } } }]",
  ],
  // Close to two keys, already there, too short, or a key that the field's type rules out.
  ["figurs", undefined, "items: [{ figurs: {} }]"],
  ["promt", undefined, "items: [{ part: { prompt: Why?, promt: How? } }]"],
  ["z", undefined, "items: [{ part: { work: { graph: 80mm, z: $t$ } } }]"],
  [
    "tikcs",
    undefined,
    "items: [{ part: { work: { lines: 4, tikcs: true } } }]",
  ],
  ["grahp", undefined, "items: [{ part: { work: { lines: 4, grahp: 8cm } } }]"],
])("the hint for the unknown key %s suggests %s in %s", (key, meant, yaml) => {
  const result = loadDocumentSource("document.yaml", yaml, {});
  const found = result.ok
    ? undefined
    : result.diagnostics.find(({ code }) => code === "schema/unknown-key");

  expect(found?.location).toMatchObject({
    line: 1,
    column: yaml.indexOf(`${key}:`) + 1,
  });
  expect(/^Did you mean "(.+?)"\?/.exec(found?.hint ?? "")?.[1]).toBe(meant);
  expect(found?.hint).toContain("the keys allowed here are: ");
});
