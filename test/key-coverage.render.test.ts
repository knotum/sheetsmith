/**
 * Contract (docs/specs/key-coverage.md): `check --require-key` reports exactly the parts the printed key leaves out.
 * The key PDF is the oracle: `typst/src/key.typ` decides on its own what it lists. The answers of a work table are
 * listed by printed row with the table's labels, or flat when a label cannot name an answer; none is lost either way.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";

import { check } from "../src/cli/check.ts";
import { toolDir } from "../src/paths.ts";
import { buildContent } from "../src/render/build.ts";
import { pdfText } from "./pdf.ts";

const root = path.join(toolDir, "fixtures", "render", "key");

afterEach(() => vi.restoreAllMocks());

/** The text of the printed key of `slug`, with single spaces. */
async function keyText(slug: string): Promise<string> {
  const report = await buildContent({
    cwd: root,
    variants: ["key"],
    png: false,
  });
  expect(report.diagnostics).toEqual([]);
  const output = report.outputs.find((entry) => entry.slug === slug);
  return (await pdfText(output?.pdf ?? "")).replace(/\s+/g, " ");
}

it("--require-key reports exactly the parts the printed key leaves out, and only on request", async () => {
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const ir = path.join(root, "build", "coverage", "ir.json");
  expect(check([], root)).toBe(0);
  expect(existsSync(ir)).toBe(true);

  stdout.mockClear();
  expect(check(["coverage", "--require-key", "--format", "json"], root)).toBe(
    1,
  );
  const missing = (label: string, line: number, column: number) => ({
    code: "lint/missing-key-entry",
    message: `the part ${label} has no entry in the answer key`,
    line,
    column,
  });
  expect(JSON.parse(stdout.mock.calls.join(""))).toMatchObject({
    documents: [{ slug: "coverage", ir: null }],
    errors: [
      missing('1 b) (id "solution-only")', 22, 9),
      missing('2 a) (id "in-side")', 58, 15),
      missing('2 f) (id "open-table")', 96, 9),
    ],
  });
  expect(existsSync(ir)).toBe(false);

  const text = await keyText("coverage");
  expect(text).toMatch(/2 e\) 3\.5: (?:y|𝑦) → 7/u);
  expect(text.match(/\d [a-z]\)/g)).toEqual([
    "1 a)",
    "1 c)",
    "1 d)",
    "1 e)",
    "2 b)",
    "2 c)",
    "2 d)",
    "2 e)",
    "2 g)",
  ]);
});

it("the key names a work table's answers by row and column, and lists them all when it cannot", async () => {
  expect(await keyText("table-rows")).toContain(
    [
      "a) North: one → n1; three → n3 East: two → e2",
      "b) North: one → n1; three → n3 East: two → e2",
      "c) Result; prompt; label North: one → first South: one → second after; end",
      "d) a1; a2; a3",
      "e) b1; b2",
      "f) c1; c2",
      "g) d1; d2",
      "h) e1; e2",
      "i) Read; f1; f2",
      "j) one: North → g1; East → g2",
    ].join(" "),
  );
});
