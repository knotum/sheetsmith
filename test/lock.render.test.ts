/**
 * Contract: one writer per content root (docs/testing.md), with real renders. `build` takes the lock before it first
 * waits for Typst, so whatever starts after the call overlaps it, without any timing.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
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

it("a second build keeps the theme-assets worksheet and a failed check keeps the shared theme", async () => {
  const folder = path.join(root, "documents/physics/theme-assets");
  cpSync(path.join(root, "documents/physics/ramp"), folder, {
    recursive: true,
  });
  const dir = path.join(root, "build/theme-assets");
  const pdf = path.join(dir, "theme-assets.pdf");
  const args = ["theme-assets", "--variant", "write"];
  expect(await build(args, root)).toBe(0);
  expect(await build(["ramp", "--variant", "write"], root)).toBe(0);
  expect(existsSync(pdf)).toBe(true);

  const theme = path.join(root, "build/.sheetsmith/theme.json");
  const tokens = readFileSync(theme, "utf8");
  writeFileSync(path.join(folder, "document.yaml"), "title: [\n");
  expect(check(["theme-assets"], root)).toBe(1);
  expect(existsSync(path.join(dir, "ir.json"))).toBe(false);
  expect(existsSync(pdf)).toBe(true);
  expect(await build(args, root)).toBe(1);
  expect(existsSync(pdf)).toBe(false);
  expect(readFileSync(theme, "utf8")).toBe(tokens);
});

it("an old worksheet mixed with arbitrary assets survives failed cleanup and moves intact on upgrade", async () => {
  const slug = "theme-assets";
  const folder = path.join(root, "documents/physics", slug);
  cpSync(path.join(root, "documents/physics/ramp"), folder, {
    recursive: true,
  });
  const dir = path.join(root, "build", slug);
  expect(await build([slug, "--variant", "write"], root)).toBe(0);
  // Recreate the old layout with real IRs and a PDF beside unrelated theme files.
  rmSync(path.join(dir, ".sheetsmith-worksheet-v1"), { force: true });
  const assets = [
    "theme-assets-extra-1.png",
    "figures/logo.png",
    "overflow/old.txt",
  ];
  for (const asset of assets) {
    mkdirSync(path.dirname(path.join(dir, asset)), { recursive: true });
    writeFileSync(path.join(dir, asset), "keep");
  }
  const intact = (where: string) => {
    for (const name of ["ir.json", "ir.student.json", "theme-assets.pdf"]) {
      expect(existsSync(path.join(where, name)), name).toBe(true);
    }
    for (const asset of assets) {
      expect(readFileSync(path.join(where, asset), "utf8")).toBe("keep");
    }
  };
  const file = path.join(folder, "document.yaml");
  const source = readFileSync(file, "utf8");
  writeFileSync(file, "title: [\n");
  expect(check([slug], root)).toBe(1);
  expect(await build([slug], root)).toBe(1);
  intact(dir);

  writeFileSync(file, source);
  expect(await build([slug, "--variant", "key"], root)).toBe(0);
  expect(check([slug], root)).toBe(0);
  const old = readdirSync(path.join(root, "build")).filter((name) =>
    name.startsWith(".sheetsmith-legacy-"),
  );
  expect(old).toHaveLength(1);
  for (const backup of old) intact(path.join(root, "build", backup, slug));
  expect(existsSync(path.join(dir, "theme-assets.pdf"))).toBe(false);
  expect(existsSync(path.join(dir, "theme-assets-key.pdf"))).toBe(true);
});

it("a link cannot redirect shared staging to a worksheet", async () => {
  const built = path.join(root, "build/ramp");
  mkdirSync(built, { recursive: true });
  writeFileSync(output(".sheetsmith-stage-v1"), "");
  writeFileSync(output("theme.json"), "keep");
  symlinkSync(built, path.join(root, "build/.sheetsmith"), "dir");
  await expect(build(["ramp"], root)).rejects.toMatchObject({
    code: "build/output-names",
  });
  expect(readFileSync(output("theme.json"), "utf8")).toBe("keep");
});
