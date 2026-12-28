/**
 * Contract (docs/testing.md): the examples that `<command> --help` prints run as they are, one after another in an empty
 * folder, when pasted into a shell. `help.test.ts` covers `list` and `check`, which need no Typst.
 */
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";

const bin = path.join(toolDir, "bin", "sheetsmith.mjs");

/** The examples are pasted into a shell, whose `node` is the one that runs the tests. */
const exampleEnv = {
  ...process.env,
  PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ""}`,
};

/** The example lines of the help of `command`, asked for in a folder other than the one they run in. */
function printedExamples(command: string): string[] {
  const { stdout } = spawnSync(process.execPath, [bin, command, "--help"], {
    cwd: tmpdir(),
    encoding: "utf8",
  });
  const [, examples = ""] = stdout.split("\nExamples:\n");
  const lines = (examples.split("\n\n", 1)[0] ?? "").split("\n");
  if (lines.join("").trim() === "") throw new Error(`no examples: ${command}`);
  return lines;
}

/** Runs the line `example` with a POSIX shell in `cwd`. */
const runExample = (example: string, cwd: string) =>
  spawnSync("sh", ["-c", example], { cwd, env: exampleEnv, encoding: "utf8" });

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-examples-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

it("prints examples that set up, build, hand out, inspect and watch the worksheet of the first one", async () => {
  for (const command of ["setup", "new", "build", "handout", "inspect"]) {
    for (const example of printedExamples(command)) {
      const { status, stdout, stderr } = runExample(example, dir);
      expect(status, `${example}\n${stdout}${stderr}`).toBe(0);
    }
  }
  expect(readdirSync(path.join(dir, "handout")).sort()).toEqual([
    "class-trip",
    "class-trip_2",
  ]);

  // `exec` hands the signal to the command instead of the shell.
  for (const example of printedExamples("watch")) {
    const child = spawn("sh", ["-c", `exec ${example.trim()}`], {
      cwd: dir,
      env: exampleEnv,
      stdio: ["ignore", "pipe", "inherit"],
    });
    const exited = once(child, "exit");
    try {
      let printed = "";
      for await (const text of child.stdout.setEncoding("utf8")) {
        printed += String(text);
        // Once: a second signal would kill the command while it ends.
        if (!child.killed && printed.includes("Waiting for changes")) {
          child.kill("SIGINT");
        }
      }
      expect(printed).toContain("Built 1 PDF.");
      expect(await exited).toEqual([0, null]);
    } finally {
      child.kill("SIGKILL");
    }
  }
});
