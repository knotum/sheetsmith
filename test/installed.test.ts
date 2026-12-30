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
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { typstPlace } from "../src/render/typst.ts";
import { toolVersion } from "../src/version.ts";

let dir: string;
let copy: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-installed-"));
  copy = path.join(dir, "sheetsmith", toolVersion);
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

/** Runs `program` in `cwd`. A download would print FETCHED. */
const runIn = (cwd: string, args: readonly string[], program = copy) =>
  spawnSync(
    process.execPath,
    [
      "--import",
      "data:text/javascript,globalThis.fetch=()=>{console.log('FETCHED');throw new Error('no network')}",
      path.join(program, "bin", "sheetsmith.mjs"),
      ...args,
    ],
    { cwd, encoding: "utf8", input: "typed\n" },
  );
const sheetsmith = (...args: string[]) => runIn(dir, args);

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

describe("in a content repository that pins another version", () => {
  const OTHER = "0.0.1";
  let other: string;
  let project: string;
  let pdf: string;

  function recordFiles(): void {
    const list = ["bin/sheetsmith", "bin/sheetsmith.mjs", "package.json"].map(
      (name) => {
        const bytes = readFileSync(path.join(other, name));
        return `${createHash("sha256").update(bytes).digest("hex")}  ${name}\n`;
      },
    );
    writeFileSync(path.join(other, "files.sha256"), list.join(""));
  }

  /** The other version stands for any release, also one that cannot choose a version: it prints what it gets. */
  beforeEach(() => {
    other = path.join(dir, "sheetsmith", OTHER);
    project = path.join(dir, "pinned");
    pdf = path.join(project, "build", "sums", "sums.pdf");
    for (const folder of [other, project]) {
      rmSync(folder, { recursive: true, force: true });
    }
    const files = {
      [path.join(other, "bin/sheetsmith")]:
        "#!/bin/sh\necho OTHER\nprintf '%s\\n' \"$@\"\ncat\nexit 7\n",
      [path.join(other, "runtime/node")]: "#!/bin/sh\n",
      [path.join(other, "bin/sheetsmith.mjs")]: "process.exitCode = 7;\n",
      [path.join(other, "package.json")]: JSON.stringify({ version: OTHER }),
      [path.join(project, "sheetsmith.config.yaml")]:
        `tool: ${OTHER}\nsubjects:\n  maths: { en: Maths }\n`,
      [pdf]: "kept",
    };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text, { mode: 0o755 });
    }
    recordFiles();
  });

  it.each([
    { from: "pinned", args: ["build", "sums"] },
    { from: "pinned/build", args: ["watch", "sums"] },
    { from: "pinned", args: ["handout", "sums"] },
    { from: "pinned", args: ["new", "maths/more"] },
    // Only the pinned version can say whether it knows an option.
    { from: "pinned", args: ["check", "--option-of-another-version"] },
    { from: ".", args: ["list", "--root=pinned", "--", "--help", "a  b", ""] },
    {
      from: ".",
      args: ["new", "maths/x", "--title", "--help", "--root", "pinned"],
    },
  ])("starts that version from $from with $args", ({ from, args }) => {
    const { status, stdout, stderr } = runIn(path.join(dir, from), args);
    expect([status, stdout, stderr]).toEqual([
      7,
      ["OTHER", ...args, "typed", ""].join("\n"),
      "",
    ]);
  });

  it.each([
    { from: "pinned", args: ["--version"], status: 0 },
    { from: "pinned", args: ["upgrade", "--dry-run"], status: 0 },
    { from: "pinned", args: ["build", "--help"], status: 0 },
    { from: "pinned", args: ["setup"], status: 1 },
    { from: "pinned", args: ["inspect", "no.pdf"], status: 1 },
    {
      from: "pinned",
      args: ["new", "maths/x", "--root", "../fresh"],
      status: 0,
    },
    // Text after `--` is no option.
    { from: ".", args: ["list", "--", "--root=pinned"], status: 1 },
  ])("keeps the default from $from for $args", ({ from, args, status }) => {
    const result = runIn(path.join(dir, from), args);
    expect(result.status).toBe(status);
    expect(result.stdout).not.toContain("OTHER");
  });

  /** What installs the missing version, and what brings back the default that this moves. */
  const install = (version: string) =>
    `\n    curl -fsSL https://github.com/knotum/sheetsmith/releases/download/v${version}/install.sh | sh`;
  const HINT = install(OTHER) + install(toolVersion);

  it("refuses new inside the default copy before starting the pinned one", () => {
    const root = path.join(copy, "pinned");
    mkdirSync(root);
    writeFileSync(
      path.join(root, "sheetsmith.config.yaml"),
      `tool: ${OTHER}\nsubjects: {}\n`,
    );
    const result = runIn(dir, ["new", "maths/sums", "--root", root]);
    expect([result.status, result.stderr]).toEqual([
      1,
      expect.stringContaining("new/tool-folder"),
    ]);
    expect(existsSync(path.join(root, "documents"))).toBe(false);
  });

  function addWorksheet(): void {
    const document = path.join(project, "documents/maths/sums");
    mkdirSync(document, { recursive: true });
    writeFileSync(path.join(document, "document.yaml"), "title: Sums\n");
  }

  it("leaves PDFs in place if the pin has changed since the command started", () => {
    addWorksheet();
    // Enter after version selection, as when another process replaces the config before the build reads it.
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        'import { build } from "./src/cli/build.ts"; process.exitCode = await build(["sums", "--format", "json"], process.argv[1])',
        project,
      ],
      { cwd: copy, encoding: "utf8" },
    );
    expect([result.status, result.stderr]).toEqual([1, ""]);
    const { errors } = JSON.parse(result.stdout) as { errors: unknown[] };
    expect(errors).toContainEqual(
      expect.objectContaining({ code: "config/tool-version" }),
    );
    expect(readFileSync(pdf, "utf8")).toBe("kept");
  });

  it("chooses the version before applying its YAML lint rules", () => {
    rmSync(other, { recursive: true });
    addWorksheet();
    writeFileSync(
      path.join(project, "sheetsmith.config.yaml"),
      `tool: ${OTHER}\ntheme: default # school\nsubjects: {}\n`,
    );
    const result = runIn(project, ["build", "sums", "--format", "json"]);
    expect([result.status, readFileSync(pdf, "utf8")]).toEqual([1, "kept"]);
    expect(JSON.parse(result.stdout)).toMatchObject({
      errors: [{ code: "config/tool-version" }],
    });
  });

  it("finds the other version through a linked data folder", () => {
    const data = path.dirname(copy);
    const target = path.join(dir, "versions");
    renameSync(data, target);
    symlinkSync(target, data);
    try {
      const { status, stdout } = runIn(project, ["build", "sums"]);
      expect([status, stdout]).toEqual([7, "OTHER\nbuild\nsums\ntyped\n"]);
    } finally {
      rmSync(data);
      renameSync(target, data);
    }
  });

  it.each([["build"], ["check"], ["list"], ["handout", "sums"]])(
    "%s reports a missing version as JSON and leaves the build alone",
    (...args) => {
      rmSync(other, { recursive: true });
      const result = runIn(project, [...args, "--format", "json"]);
      expect([result.status, result.stderr]).toEqual([1, ""]);
      const { errors } = JSON.parse(result.stdout) as { errors: unknown };
      expect(errors).toEqual([
        {
          file: "sheetsmith.config.yaml",
          line: 1,
          column: 7,
          code: "config/tool-version",
          message: expect.stringContaining(
            `${OTHER}, which is not installed`,
          ) as string,
          hint: expect.stringContaining(HINT) as string,
        },
      ]);
      expect(readFileSync(pdf, "utf8")).toBe("kept");
    },
  );

  it.each([
    ["watch", "sums"],
    ["new", "maths/more"],
  ])("%s %s names a missing version and how to install it", (...args) => {
    rmSync(other, { recursive: true });
    const { status, stderr } = runIn(project, args);
    expect([status, stderr]).toEqual([1, expect.stringContaining(HINT)]);
    expect(existsSync(path.join(project, "documents"))).toBe(false);
    expect(readFileSync(pdf, "utf8")).toBe("kept");
  });

  it.each([
    {
      name: "without its Node",
      damage: () => {
        rmSync(path.join(other, "runtime/node"));
      },
    },
    {
      name: "with a truncated launcher",
      damage: () => {
        writeFileSync(path.join(other, "bin/sheetsmith"), "#!/bin/sh\n");
      },
    },
    {
      name: "with an empty entry point",
      damage: () => {
        writeFileSync(path.join(other, "bin/sheetsmith.mjs"), "");
      },
    },
    {
      name: "that holds another version",
      damage: () => {
        writeFileSync(path.join(other, "package.json"), '{"version":"0.0.2"}');
        recordFiles();
      },
    },
    {
      name: "that is a link",
      damage: () => {
        const elsewhere = path.join(dir, "elsewhere");
        renameSync(other, elsewhere);
        symlinkSync(elsewhere, other);
      },
    },
  ])("does not start a copy $name", ({ damage }) => {
    damage();
    const { status, stdout, stderr } = runIn(project, ["build"]);
    expect([status, stdout]).toEqual([1, ""]);
    expect(stderr).toContain("whose installed copy is damaged");
    expect(stderr).toContain(HINT);
    expect(readFileSync(pdf, "utf8")).toBe("kept");
  });

  it("reports a launcher that the system refuses as JSON", () => {
    writeFileSync(path.join(other, "bin/sheetsmith"), "#!/nowhere/sh\n");
    recordFiles();
    const result = runIn(project, ["build", "--format", "json"]);
    // On a failed execve, Node can print its own warning on stderr.
    expect(result.status).toBe(1);
    expect(result.stderr).not.toContain("config/tool-version");
    expect(JSON.parse(result.stdout)).toMatchObject({
      root: null,
      documents: [],
      errors: [{ code: "config/tool-version" }],
    });
    expect(readFileSync(pdf, "utf8")).toBe("kept");
  });

  it("reports a pin that is too long for a folder name", () => {
    const config = path.join(project, "sheetsmith.config.yaml");
    writeFileSync(config, `tool: 1.0.0-${"a".repeat(300)}\nsubjects: {}\n`);
    const { status, stderr } = runIn(project, ["build"]);
    expect([status, stderr]).toEqual([
      1,
      expect.stringContaining("which is not installed"),
    ]);
  });

  it("starts nothing beside an unpacked archive", () => {
    const archive = path.join(dir, "sheetsmith", `sheetsmith-${toolVersion}`);
    cpSync(copy, archive, { recursive: true });
    const { status, stdout } = runIn(project, ["check"], archive);
    expect(status).toBe(1);
    expect(stdout).toContain(
      `pins sheetsmith ${OTHER}, but this is sheetsmith ${toolVersion}`,
    );
  });
});
