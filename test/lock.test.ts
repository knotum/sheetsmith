/**
 * Contract: one writer per content root (docs/testing.md). Another process holds the lock while the CLI runs here, and
 * is then killed. No Typst: a busy build stops before it renders.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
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
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { build } from "../src/cli/build.ts";
import { check } from "../src/cli/check.ts";
import { lockBuild } from "../src/lock.ts";
import { toolDir } from "../src/paths.ts";

let scratch: string;
let root: string;
beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "sheetsmith-lock-"));
  root = path.join(scratch, "root");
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
  rmSync(scratch, { recursive: true, force: true });
});

it("a root another process holds is busy under every path, others are free, and a killed holder leaves no lock", async () => {
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const other = path.join(scratch, "other");
  const alias = path.join(scratch, "alias");
  cpSync(root, other, { recursive: true });
  symlinkSync(root, alias, "dir");
  expect(check(["ramp", "--root", "root"], scratch)).toBe(0);
  expect(stdout.mock.calls.join("")).toContain(" root/build/ramp/ir.json.\n");
  const ir = path.join(root, "build", "ramp", "ir.json");
  const before = readFileSync(ir, "utf8");
  // This document fails its check, which removes the IR when nothing else uses the root.
  const file = path.join(root, "documents", "physics", "ramp", "document.yaml");
  writeFileSync(file, "schema: 1\n");

  const lock = pathToFileURL(path.join(toolDir, "src", "lock.ts")).href;
  const holder = spawn(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import { lockBuild } from ${JSON.stringify(lock)};
       const release = lockBuild(${JSON.stringify(root)});
       process.stdin.resume().on("end", release);
       process.stdout.write("held");`,
    ],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  try {
    await once(holder.stdout, "data");
    for (const dir of [root, alias]) {
      for (const command of [check, build]) {
        stdout.mockClear();
        const args = ["--root", dir, "--format", "json"];
        expect(await command(args, scratch)).toBe(1);
        expect(JSON.parse(stdout.mock.calls.join(""))).toMatchObject({
          root: null,
          documents: [],
          errors: [{ code: "build/busy", file: null }],
        });
      }
      await expect(build(["--root", dir], scratch)).rejects.toMatchObject({
        code: "build/busy",
      });
    }
    expect(readFileSync(ir, "utf8")).toBe(before);
    expect(check(["--root", other], scratch)).toBe(0);
  } finally {
    const exited = once(holder, "exit");
    holder.kill("SIGKILL");
    await exited;
  }

  // The dead holder's marker, as if from another container, with a file beside it, or not a marker at all: it may be
  // held, so nothing is removed.
  const held = path.join(root, "build", ".sheetsmith-lock");
  const [marker = ""] = readdirSync(held);
  expect(marker).toMatch(/^\d+\.[0-9a-f]{16}\.[0-9a-f]{16}$/);
  const foreign = marker.replace(/[^.]+$/, "0".repeat(16));
  for (const names of [[foreign], ["notes.txt"], [marker, "notes.txt"]]) {
    rmSync(held, { recursive: true });
    mkdirSync(held);
    for (const name of names) writeFileSync(path.join(held, name), "");
    expect(() => lockBuild(root)).toThrow("cannot be told from here");
    expect(readdirSync(held).sort()).toEqual([...names].sort());
  }
  rmSync(path.join(held, "notes.txt"));

  // Both failed commands get the lock now, and leave nothing of it.
  expect(check([], root)).toBe(1);
  stdout.mockClear();
  expect(await build(["--variant", "key", "--format", "json"], root)).toBe(1);
  const nothing = { variant: "key", pages: null, max: null, pdf: null };
  expect(JSON.parse(stdout.mock.calls.join(""))).toMatchObject({
    root: ".",
    documents: [{ slug: "ramp", variants: [{ ...nothing, pngs: [] }] }],
    errors: expect.arrayContaining([
      expect.objectContaining({ file: path.relative(root, file), line: 1 }),
    ]) as unknown,
  });
  expect(readdirSync(path.dirname(ir))).toEqual([]);
  expect(readdirSync(path.join(root, "build"))).toEqual(["ramp"]);
});

it("a lock that cannot be taken is an error with a hint, and a root without a config stays untouched", async () => {
  writeFileSync(path.join(root, "build"), "a file");
  await expect(build([], root)).rejects.toMatchObject({ code: "build/lock" });
  expect(readFileSync(path.join(root, "build"), "utf8")).toBe("a file");

  const empty = mkdtempSync(path.join(scratch, "empty-"));
  await expect(build(["--root", empty], scratch)).rejects.toMatchObject({
    code: "config/not-found",
  });
  expect(readdirSync(empty)).toEqual([]);
});
