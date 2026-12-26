/** A damaged name record is no authority to remove an unselected variant's PDF. */
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

import { prepareOutputs } from "./outputs.ts";

it.each([
  "incomplete {",
  '{"solution":"-key","key":"-KEY"}',
  '{"solution":"-solution","solution":"-key"}',
  '{"solution":"-key","write":"../unknown"}',
])("unknown output ownership with record %s", (source) => {
  const dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-names-"));
  try {
    const key = path.join(dir, "rope-key.pdf");
    writeFileSync(key, "key");
    writeFileSync(path.join(dir, "suffixes.json"), source + "\n");
    prepareOutputs(
      dir,
      "rope",
      { write: "", compact: "-compact", solution: "-solution", key: "-key" },
      ["compact"],
    );
    expect(existsSync(key)).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
