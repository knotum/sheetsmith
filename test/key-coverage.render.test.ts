/**
 * Contract (docs/specs/key-coverage.md): `check --require-key` reports exactly the parts the printed key leaves out.
 * The key PDF is the oracle: `typst/src/key.typ` decides on its own what it lists.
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

  const report = await buildContent({
    cwd: root,
    variants: ["key"],
    png: false,
  });
  expect(report.diagnostics).toEqual([]);
  const pdf = await pdfText(report.outputs[0]?.pdf ?? "");
  const text = pdf.replaceAll("\u00a0", " ");
  expect(text).toMatch(/2 e\)\s*7/);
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
