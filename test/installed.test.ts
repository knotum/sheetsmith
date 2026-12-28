/**
 * Contract (docs/specs/install.md): the list of files at its top makes a folder an installed copy, which calls itself
 * `sheetsmith`, keeps worksheets out of its own folder, never downloads Typst and names the command that repairs it.
 * The copy here is the checkout's source with a list, without Node and Typst. `installed.archive.test.ts` runs a
 * finished archive.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { typstPlace } from "../src/render/typst.ts";
import { toolVersion } from "../src/version.ts";

let dir: string;
let copy: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-installed-"));
  copy = path.join(dir, "copy");
  for (const name of [
    "bin",
    "locales",
    "package.json",
    "src",
    "themes",
    "toolchain.json",
    "typst",
    "vendor",
  ]) {
    cpSync(path.join(toolDir, name), path.join(copy, name), {
      recursive: true,
    });
  }
  symlinkSync(
    path.join(toolDir, "node_modules"),
    path.join(copy, "node_modules"),
  );
  writeFileSync(path.join(copy, "files.sha256"), "");
  mkdirSync(path.join(copy, "own"));
  writeFileSync(
    path.join(copy, "own", "sheetsmith.config.yaml"),
    `tool: ${toolVersion}\nsubjects:\n  maths: { en: Maths }\n`,
  );
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** Runs the copy in `dir`. A download would print FETCHED. */
const sheetsmith = (...args: string[]) =>
  spawnSync(
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      "--import",
      "data:text/javascript,globalThis.fetch=()=>{console.log('FETCHED');throw new Error('no network')}",
      path.join(copy, "bin", "sheetsmith.mjs"),
      ...args,
    ],
    { cwd: dir, encoding: "utf8" },
  );

/** The command that repairs exactly this version, alone on its line so that a terminal can copy it. */
const REPAIR = `\n    curl -fsSL https://github.com/knotum/sheetsmith/releases/download/v${toolVersion}/install.sh | sh\n`;

it("prints commands that start with sheetsmith", () => {
  expect(sheetsmith("new", "--help").stdout).toContain(
    "\n  sheetsmith new maths/class-trip --title",
  );
  const { stdout } = sheetsmith("new", "maths/sums", "--root", "printed");
  expect(stdout).toContain("\n  sheetsmith build sums --root printed\n");
});

it.each(["build/sheets", "sheets", "own"])(
  "refuses a worksheet in its own folder %s",
  (folder) => {
    const root = path.join(copy, folder);
    const { status, stderr } = sheetsmith("new", "maths/sums", "--root", root);
    expect([status, stderr]).toEqual([
      1,
      expect.stringMatching(/^new\/tool-folder [^]*--root ~\/my-sheets/m),
    ]);
    expect(existsSync(path.join(root, "documents"))).toBe(false);
  },
);

it.each(["build", "setup"])(
  "%s without its Typst names the command that repairs it and downloads nothing",
  (command) => {
    const root = path.join(dir, command);
    expect(sheetsmith("new", "maths/sums", "--root", root).status).toBe(0);
    const args = command === "build" ? ["sums", "--root", root] : [];
    const { status, stdout, stderr } = sheetsmith(command, ...args);
    expect(status).toBe(1);
    expect(stdout + stderr).toContain("runner/checksum ");
    expect(stdout + stderr).toContain(REPAIR);
    expect(stdout + stderr).not.toContain("FETCHED");
    expect(existsSync(path.join(copy, ".cache"))).toBe(false);
  },
);

it.each([
  // Another copy of an intact file would fail in the same way.
  { name: "that the system stops", mode: 0o755, code: "exec", hint: "memory" },
  {
    name: "that is not executable",
    mode: 0o644,
    code: "checksum",
    hint: REPAIR,
  },
])("setup with an intact Typst $name says what helps", (row) => {
  const { installDir } = typstPlace({ cacheDir: path.join(copy, ".cache") });
  const typst = path.join(installDir, "typst");
  const list = path.join(copy, "files.sha256");
  const script = "#!/bin/sh\nkill -9 $$\n";
  const hash = createHash("sha256").update(script).digest("hex");
  try {
    mkdirSync(installDir, { recursive: true });
    writeFileSync(typst, script);
    chmodSync(typst, row.mode);
    writeFileSync(list, `${hash}  ${path.relative(copy, typst)}\n`);
    const { status, stdout, stderr } = sheetsmith("setup");
    expect([status, stdout]).toEqual([1, ""]);
    expect(stderr).toContain(`runner/${row.code} `);
    const [, hint = ""] = stderr.split("hint: ");
    expect(hint).toContain(row.hint);
    expect(hint.includes("install.sh")).toBe(row.code === "checksum");
  } finally {
    rmSync(path.join(copy, ".cache"), { recursive: true, force: true });
    writeFileSync(list, "");
  }
});
