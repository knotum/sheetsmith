/**
 * Contract (docs/specs/watch.md): `watch` ends every round with a build of the sources as they are then, and leaves no
 * lock. It runs as its own process, and each step waits for what it prints, never for a time. Only for an interrupted
 * build does it run in the test's process, where the death of Typst is simulated.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { watch } from "../src/cli/watch.ts";
import { lockBuild } from "../src/lock.ts";
import { toolDir } from "../src/paths.ts";
import { pdfText } from "./pdf.ts";

/** How Typst dies in the test's own process, just after Ctrl-C reached the watch there. */
const death = vi.hoisted((): { signal: NodeJS.Signals } => ({
  signal: "SIGINT",
}));
vi.mock("../src/render/typst.ts", async (original) => {
  const real = await original<typeof import("../src/render/typst.ts")>();
  const runTypst: typeof real.runTypst = () => {
    process.emit("SIGINT", "SIGINT");
    const error = new real.TypstKilledError("runner/exec", "killed", "Again.");
    return Promise.reject(Object.assign(error, death));
  };
  return { ...real, runTypst };
});

let root: string;
/** Ends the watch if the test has not, also after a timeout. */
let end: () => Promise<unknown>;
beforeEach(() => {
  end = () => Promise.resolve();
  root = mkdtempSync(path.join(tmpdir(), "sheetsmith-watch-"));
  const ramp = path.join("documents", "physics", "ramp");
  for (const part of ["sheetsmith.config.yaml", ramp]) {
    cpSync(
      path.join(toolDir, "fixtures", "content", part),
      path.join(root, part),
      { recursive: true },
    );
  }
});
afterEach(async () => {
  await end();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it("waits for a draft, builds the last edit, recovers from broken, missing and busy sources, and stops without a lock", async () => {
  const folder = path.join(root, "documents", "physics", "ramp");
  const file = path.join(folder, "document.yaml");
  const config = path.join(root, "sheetsmith.config.yaml");
  const pdf = path.join(root, "build", "ramp", "ramp.pdf");
  const source = readFileSync(file, "utf8");
  const titled = (title: string) => source.replace("A cart on a ramp", title);
  /** Saves as many editors do: a new file takes the place of the old one. */
  const save = (target: string, text: string) => {
    writeFileSync(`${target}~`, text);
    renameSync(`${target}~`, target);
  };

  // The folder is there from the start, its document.yaml is not.
  rmSync(file);
  const bin = path.join(toolDir, "bin", "sheetsmith.mjs");
  const child = spawn(
    process.execPath,
    [bin, "watch", "ramp", "--variant", "write", "--variant", "solution"],
    { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
  );
  const exited = once(child, "exit");
  end = () => {
    child.kill("SIGKILL");
    return exited;
  };
  let printed = "";
  let seen = 0;
  child.stdout.setEncoding("utf8").on("data", (text: string) => {
    printed += text;
  });
  /** Waits for `text` after the last one waited for, and returns what was printed up to it. */
  const until = async (text: string): Promise<string> => {
    let at: number;
    while ((at = printed.indexOf(text, seen)) < 0) {
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new Error(`the watch ended: ${printed}`);
      }
      await Promise.race([once(child.stdout, "data"), exited]);
    }
    const passed = printed.slice(seen, at);
    seen = at + text.length;
    return passed;
  };
  const idle = () => until("Waiting for changes…");

  expect(await idle()).toContain("config/missing-document");
  // Even a partial first build leaves an output to remove if the folder goes away.
  const partial = `${source}\nmax_pages: { solution: 1 }\n`;
  save(file, partial);
  // An edit during a build: that build is followed by one with the edit.
  await until("Changed, building…");
  save(file, partial.replace("A cart on a ramp", "Edited meanwhile"));
  await idle();
  expect(await idle()).toContain("layout/page-budget");
  expect(await pdfText(pdf)).toContain("Edited meanwhile");

  renameSync(folder, path.join(root, "away"));
  expect(await idle()).toContain("config/unknown-slug");
  expect(existsSync(pdf)).toBe(false);

  // Another command holds the lock when the worksheet comes back.
  const release = lockBuild(root);
  renameSync(path.join(root, "away"), folder);
  save(file, titled("Back again"));
  expect(await until("Waiting for the other command")).toContain("build/busy");
  release();
  expect(await idle()).toContain("Built 2 PDFs.");
  expect(await pdfText(pdf)).toContain("Back again");

  save(file, "title: [\n");
  expect(await idle()).toContain("yaml/syntax");
  expect(existsSync(pdf)).toBe(false);

  // A theme is watched from the change of the config that names it, also while it does not exist.
  const theme = path.join(root, "theme");
  save(file, source);
  save(
    config,
    readFileSync(config, "utf8").replace("theme: default", "theme: ./theme"),
  );
  expect(await idle()).toContain("theme/not-found");
  mkdirSync(theme);
  save(path.join(theme, "tokens.json"), '{ "extends": "default" }');
  expect(await idle()).toContain("Built 2 PDFs.");
  // Only the seven changes above led to a build, never its own output.
  expect(printed.match(/Changed, building…/g)).toHaveLength(7);

  save(file, titled("Stopped while building"));
  await until("Changed, building…");
  child.kill("SIGTERM");
  expect(await exited).toEqual([0, null]);
  lockBuild(root)();
  // A signal to the watch alone lets the build finish.
  expect(await pdfText(pdf)).toContain("Stopped while building");
});

it("ends at once for a slug with neither a worksheet nor a draft", async () => {
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  await expect(watch(["unknown"], root)).rejects.toMatchObject({
    code: "config/unknown-slug",
  });
});

it("reports an interrupted build and a genuine failure when Ctrl-C comes during a build", async () => {
  let printed = "";
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    printed += String(text);
    return true;
  });
  const args = ["ramp", "--variant", "write"];

  death.signal = "SIGINT";
  expect(await watch(args, root)).toBe(0);
  expect(printed).toMatch(/PDFs may be missing.* run `build`/);
  lockBuild(root)();

  death.signal = "SIGKILL";
  await expect(watch(args, root)).rejects.toMatchObject({
    code: "runner/exec",
  });
  lockBuild(root)();
});
