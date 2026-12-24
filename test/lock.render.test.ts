/**
 * Contract: one writer per content root (docs/testing.md), with real renders. `build` takes the lock before it first
 * waits for Typst, so whatever starts after the call overlaps it, without any timing.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { build } from "../src/cli/build.ts";
import { check } from "../src/cli/check.ts";
import { lockBuild } from "../src/lock.ts";
import { toolDir } from "../src/paths.ts";

let root: string;
beforeEach(() => {
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  root = mkdtempSync(path.join(tmpdir(), "sheetsmith-lock-"));
  const ramp = path.join("documents", "physics", "ramp");
  for (const part of ["sheetsmith.config.yaml", ramp]) {
    cpSync(
      path.join(toolDir, "fixtures", "content", part),
      path.join(root, part),
      { recursive: true },
    );
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});
const output = (name: string) => path.join(root, "build", "ramp", name);

it("a build that overlaps another build and a check still writes every PDF, and the next build runs", async () => {
  const first = build([], root);
  await expect(build([], root)).rejects.toMatchObject({ code: "build/busy" });
  expect(check([], root)).toBe(1);
  expect(await first).toBe(0);
  for (const suffix of ["", "-compact", "-solution", "-key"]) {
    expect(existsSync(output(`ramp${suffix}.pdf`)), suffix).toBe(true);
  }
  expect(await build(["--variant", "key"], root)).toBe(0);
});

it("a variant that throws releases the lock only after the others have finished", async () => {
  // A folder in place of the write PDF: removing the old PDF throws.
  mkdirSync(output("ramp.pdf"), { recursive: true });
  await expect(build([], root)).rejects.toThrow();
  expect(existsSync(output("ramp-key.pdf"))).toBe(true);
  lockBuild(root)();
});
