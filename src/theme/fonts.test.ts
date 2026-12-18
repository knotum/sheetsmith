/**
 * Contract "Nothing silently lost" (docs/testing.md): a font file that is cut short is no font, so its family is
 * reported as missing (`render/missing-font`) instead of the build ending in a `RangeError`. The row cuts a real font
 * of the default theme just before its `name` table.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

import { fontFaces } from "./fonts.ts";

it("a font file cut short before its name table counts as no font", () => {
  const font = readFileSync("themes/default/fonts/LibertinusMath-Regular.otf");
  const count = font.readUInt16BE(4);
  const name = Array.from(
    { length: count },
    (_, index) => 12 + index * 16,
  ).find((record) => font.toString("latin1", record, record + 4) === "name");
  if (name === undefined) throw new Error("the font has no name table");
  const dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-fonts-"));
  try {
    writeFileSync(
      path.join(dir, "Cut.otf"),
      font.subarray(0, font.readUInt32BE(name + 8)),
    );
    expect(fontFaces(dir)).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
