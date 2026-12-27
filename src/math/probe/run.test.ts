/** The check in `just verify` that the support list was probed with what is in use (docs/testing.md, _Formulas_). */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

import { versionDrift, versionFiles } from "./run.ts";

it("an update of KaTeX, mitex, Typst or the math font needs a new probe", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-versions-"));
  try {
    const files = versionFiles();
    const updated = { ...files };
    for (const name of ["katex", "mitex", "typst", "mathFont"] as const) {
      const text = readFileSync(files[name], "latin1");
      updated[name] = path.join(dir, name);
      writeFileSync(
        updated[name],
        name === "mathFont"
          ? `${text} `
          : text.replace(/(version"?(?: =|:) ")[\d.]+"/, '$19.9.9"'),
        "latin1",
      );
    }
    expect(versionDrift(updated)).toEqual([
      expect.stringContaining("katex is 9.9.9"),
      expect.stringContaining("mitex is 9.9.9"),
      expect.stringContaining("typst is 9.9.9"),
      expect.stringContaining("mathFont is sha256"),
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
