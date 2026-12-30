/**
 * Contract (docs/specs/install.md, "Archive"): a finished archive holds all it needs and runs where nothing is set up.
 * `just bundle-test <archive>` names the archive; the runs are skipped for one of another system. The copy is unpacked
 * below `build/`, as it is large, and made read-only. The worksheets lie in the system's temporary folder, outside
 * any repository.
 *
 * "No network" has to hold on every system, and macOS and Linux share no way to cut it off without administrator
 * rights. So the commands also run with a hook in the copy's own Node that records every socket and name lookup, also
 * one whose failure the tool would hide. Typst is a program of its own: it gets a proxy that does not exist
 * (`src/render/typst.ts`), so a build that needed the network would fail.
 *
 * Below `build/`, Node also finds the packages of the checkout. So the hook records every module from outside the copy.
 */
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { archive, requireArchive, system, version } from "./archive.ts";

let unpacked: string;
let copy: string;
let work: string;
/** A folder for a PATH with a `node` and a `git` that only record that they were called. */
let fakes: string;
let calls: string;

beforeAll(() => {
  requireArchive();
  mkdirSync(path.join(toolDir, "build"), { recursive: true });
  unpacked = mkdtempSync(path.join(toolDir, "build", "archive test "));
  const { status, stderr } = spawnSync("tar", ["-xzf", archive], {
    cwd: unpacked,
    encoding: "utf8",
  });
  expect([status, stderr]).toEqual([0, ""]);
  copy = path.join(unpacked, `sheetsmith-${version}`);
  setWritable(copy, false);

  work = mkdtempSync(path.join(tmpdir(), "sheetsmith-archive-"));
  calls = path.join(work, "calls");
  fakes = path.join(work, "fakes");
  mkdirSync(fakes);
  for (const name of ["node", "git"]) {
    const file = path.join(fakes, name);
    writeFileSync(file, `#!/bin/sh\necho ${name} >>'${calls}'\nexit 1\n`);
    chmodSync(file, 0o755);
  }
});
afterAll(() => {
  if (unpacked) {
    if (existsSync(copy)) setWritable(copy, true);
    rmSync(unpacked, { recursive: true, force: true });
  }
  if (work) rmSync(work, { recursive: true, force: true });
});

/** Everything below `folder` that is no folder, as paths with `/`. */
const entries = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => ({
      name: path
        .relative(folder, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
      isFile: entry.isFile(),
    }));

/** Takes the right to write from everything in `folder`, or gives it back to the owner. */
function setWritable(folder: string, writable: boolean): void {
  const change = (file: string) => {
    const mode = statSync(file).mode & 0o777;
    chmodSync(file, writable ? mode | 0o200 : mode & 0o555);
  };
  if (writable) change(folder);
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) setWritable(file, writable);
    else change(file);
  }
  if (!writable) change(folder);
}

const read = (name: string) => readFileSync(path.join(copy, name), "utf8");

it("holds one folder with exactly the listed files, as the system's checksum tool confirms", () => {
  expect(readdirSync(unpacked)).toEqual([`sheetsmith-${version}`]);
  const found = entries(copy);
  expect(found.filter(({ isFile }) => !isFile)).toEqual([]);
  const listed = read("files.sha256").trimEnd().split("\n");
  expect(listed.map((line) => line.slice(66)).sort()).toEqual(
    found
      .map(({ name }) => name)
      .filter((name) => name !== "files.sha256")
      .sort(),
  );
  // install.sh takes the one that is there. A system can have both.
  const results = [
    ["sha256sum", "-c", "files.sha256"],
    ["shasum", "-a", "256", "-c", "files.sha256"],
  ].flatMap(([tool = "", ...args]) => {
    const { error, status } = spawnSync(tool, args, { cwd: copy });
    return error === undefined ? [status] : [];
  });
  expect(new Set(results)).toEqual(new Set([0]));
});

it("holds all data files, and nothing that only a checkout needs", () => {
  expect(readdirSync(copy).sort()).toEqual([
    ".cache",
    "LICENSE",
    "bin",
    "files.sha256",
    "install.sh",
    "locales",
    "node_modules",
    "package.json",
    "runtime",
    "schema",
    "src",
    "themes",
    "toolchain.json",
    "typst",
    "vendor",
  ]);
  const names = (folder: string) =>
    entries(folder)
      .map(({ name }) => name)
      .sort();
  // The runs below use only some of the fonts and none of the schemas.
  for (const data of ["locales", "schema", "themes/default", "typst", "vendor"])
    expect(names(path.join(copy, data)), data).toEqual(
      names(path.join(toolDir, data)),
    );
  expect(readdirSync(path.join(copy, "themes"))).toEqual(["default"]);
  // Those that E-15 names.
  expect(readdirSync(path.join(copy, "node_modules")).sort()).toEqual([
    "commander",
    "katex",
    "unpdf",
    "yaml",
    "zod",
  ]);
  expect(
    names(path.join(copy, "src")).filter((name) =>
      /\.test\.|generate|field-reference|probe|bundle/.test(name),
    ),
  ).toEqual([]);
});

it("carries the licence of every part", () => {
  const names = entries(copy).map(({ name }) => name);
  const texts = (pattern: RegExp) =>
    names.filter((name) => pattern.test(name)).map(read);
  const mit = /Permission is hereby granted, free of charge/;
  const apache = /Apache License\s+Version 2\.0/;
  const openFont = /SIL OPEN FONT LICENSE/i;

  expect(read("LICENSE")).toMatch(mit);
  expect(read("runtime/LICENSE")).toContain("Node.js is licensed for use");
  expect(texts(/^\.cache\/typst-[^/]+\/[^/]+\/LICENSE$/)).toEqual([
    expect.stringMatching(apache),
  ]);
  expect(texts(/^\.cache\/typst-[^/]+\/[^/]+\/NOTICE$/)).toHaveLength(1);
  expect(texts(/^vendor\/preview\/mitex\/[^/]+\/LICENSE$/)).toEqual([
    expect.stringMatching(apache),
  ]);

  for (const name of readdirSync(path.join(copy, "node_modules"))) {
    expect(read(`node_modules/${name}/LICENSE`)).toMatch(
      /Permission (?:is hereby granted, free of charge|to use, copy, modify)/,
    );
  }
  // unpdf's own licence does not cover the pdf.js in it.
  expect(read("node_modules/unpdf/dist/licenses/LICENSE_PDFJS")).toMatch(
    apache,
  );

  // Every font, with the licence of its family beside it.
  const fonts = names.filter((name) => /\.(?:ttf|otf|woff2?)$/.test(name));
  expect(fonts.length).toBeGreaterThan(0);
  for (const font of fonts) {
    const [, family = ""] =
      /^(themes\/default\/fonts\/\w+)-\w+\.\w+$/.exec(font) ?? [];
    expect(texts(new RegExp(`^${family}-LICENSE\\.\\w+$`)), font).toEqual([
      expect.stringMatching(openFont),
    ]);
  }
});

describe.skipIf(system !== `${process.platform}-${process.arch}`)(
  "on its own system",
  () => {
    type Env = Record<string, string>;
    let content: string;
    const title = 'It\'s  "2 * 3" $HOME';

    /** A relative link to the launcher from another folder, and a second link to the first. */
    let link: string;
    let secondLink: string;
    beforeAll(() => {
      const bin = path.join(unpacked, "my bin");
      mkdirSync(bin);
      link = path.join(bin, "sheetsmith");
      symlinkSync(`../sheetsmith-${version}/bin/sheetsmith`, link);
      secondLink = path.join(work, "sheetsmith");
      symlinkSync(link, secondLink);
      content = path.join(work, "my sheets");
      mkdirSync(content);
    });

    const run = (
      program: string,
      args: readonly string[],
      env: Env = {},
      cwd = content,
    ) => {
      const { status, stdout, stderr } = spawnSync(program, args, {
        cwd,
        env,
        encoding: "utf8",
      });
      return { status, stdout, stderr };
    };
    const succeeded = (stdout: string) => ({
      status: 0,
      stdout: expect.stringContaining(stdout) as string,
      stderr: "",
    });

    /** The way from an empty folder to a handout that was read, and what each command prints on it. */
    const steps: readonly (readonly [args: string[], printed: string])[] = [
      [["--version"], `${version}\n`],
      [["setup"], " is complete: all "],
      [["new", "--help"], "\n  sheetsmith new maths/class-trip "],
      [["new", "maths/trip", "--title", title], "\n  sheetsmith build trip\n"],
      [["check", "trip"], ""],
      [["build", "trip", "--png"], "Built 4 PDFs."],
      [["handout", "trip"], "Created 1 student PDF."],
      [["inspect", "handout/trip/trip.pdf"], `Title: ${title}\n`],
    ];

    it.each([
      { name: "an empty environment, through a relative link", env: {} },
      {
        name: "a PATH with another node and a git, and options for another Node, through two links",
        env: { NODE_OPTIONS: "--no-such-option", NODE_PATH: "/nowhere" },
      },
    ])("goes from new to handout and inspect with $name", ({ env }) => {
      const isEmpty = Object.keys(env).length === 0;
      const cwd = path.join(content, isEmpty ? "empty" : "foreign");
      mkdirSync(cwd);
      for (const [args, printed] of steps) {
        expect(
          run(
            isEmpty ? link : secondLink,
            args,
            isEmpty ? {} : { ...env, PATH: fakes },
            cwd,
          ),
          args.join(" "),
        ).toEqual(succeeded(printed));
      }
      // Neither the node nor, outside a repository, the git of the PATH.
      expect(existsSync(calls)).toBe(false);
      if (isEmpty) return;
      // Below .git, the same git is asked, so the line above can fail.
      mkdirSync(path.join(cwd, ".git"));
      run(link, ["build", "trip"], { PATH: fakes }, cwd);
      expect(readFileSync(calls, "utf8")).toMatch(/^(?:git\n)+$/);
    });

    it("passes on the exit status and a signal", async () => {
      expect(run(link, ["no-such-command"]).status).toBe(2);
      const cwd = path.join(content, "watched");
      mkdirSync(cwd);
      expect(run(link, ["new", "maths/trip"], {}, cwd).status).toBe(0);
      const child = spawn(link, ["watch", "trip"], {
        cwd,
        env: {},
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
        expect(await exited).toEqual([0, null]);
      } finally {
        child.kill("SIGKILL");
      }
    });

    it("builds a German worksheet with formulas, a plot and code", () => {
      const cwd = path.join(content, "formulas");
      mkdirSync(cwd);
      const from = path.join(
        toolDir,
        "fixtures/content/documents/maths/plot/document.yaml",
      );
      const created = run(
        link,
        ["new", "maths/graph", "--from", from],
        {},
        cwd,
      );
      expect(created).toEqual(succeeded("\n  sheetsmith build graph\n"));
      const built = run(link, ["build", "graph"], {}, cwd);
      expect(built).toEqual(succeeded("Built 4 PDFs."));
    });

    /**
     * Runs the copy's Node with the hook. The launcher drops NODE_OPTIONS, so this starts Node as the launcher does.
     * `outside` lists the network use and the modules that are not in the copy.
     */
    const recorded = (cwd: string, ...args: string[]) => {
      const log = path.join(work, "outside");
      rmSync(log, { force: true });
      const inside = pathToFileURL(`${realpathSync(copy)}/`).href;
      const hook = `import { createHook } from "node:async_hooks";
        import { appendFileSync } from "node:fs";
        import { registerHooks } from "node:module";
        const record = (line) => appendFileSync(${JSON.stringify(log)}, line + "\\n");
        createHook({ init(id, type) {
          if (/^(?:TCP|UDP|TLS|QUERY|GETADDRINFO|GETNAMEINFO)/.test(type)) record(type);
        } }).enable();
        registerHooks({ resolve(specifier, context, next) {
          const found = next(specifier, context);
          if (found.url.startsWith("file:") && !found.url.startsWith(${JSON.stringify(inside)})) record(found.url);
          return found;
        } });`;
      const result = run(
        path.join(copy, "runtime/node"),
        [
          "--import",
          `data:text/javascript,${encodeURIComponent(hook)}`,
          ...args,
        ],
        {},
        cwd,
      );
      const outside = existsSync(log) ? readFileSync(log, "utf8") : "";
      return { ...result, outside };
    };
    const program = () => path.join(copy, "bin/sheetsmith.mjs");

    it("uses no network and no package from outside the copy", () => {
      const cwd = path.join(content, "offline");
      mkdirSync(cwd);
      for (const [args, printed] of steps) {
        expect(recorded(cwd, program(), ...args), args.join(" ")).toEqual({
          ...succeeded(printed),
          outside: "",
        });
      }
      // The hook sees a module, a lookup and a connection, so an empty record means something.
      const module = pathToFileURL(path.join(toolDir, "src/version.ts")).href;
      const attempt = `await import(${JSON.stringify(module)});
        await fetch('http://localhost:65530').catch(() => 0)`;
      const { outside } = recorded(cwd, "--input-type=module", "-e", attempt);
      expect(outside).toContain(`${module}\n`);
      expect(outside).toContain("GETADDRINFO");
      expect(outside).toContain("TCPCONNECT");
    });

    it("refuses worksheets below its own build folder", () => {
      const root = path.join(copy, "build/sheets");
      const { status, stderr } = run(link, ["new", "maths/x", "--root", root]);
      expect([status, stderr]).toEqual([
        1,
        expect.stringMatching(/^new\/tool-folder /),
      ]);
    });

    /** The command that repairs exactly this version, alone on its line so that a terminal can copy it. */
    const repair = `\n    curl -fsSL https://github.com/knotum/sheetsmith/releases/download/v${version}/install.sh | sh\n`;

    /** Damages the file `name` of the copy while `check` runs. */
    const whileDamaged = (name: string, damage: string, check: () => void) => {
      const file = path.join(copy, name);
      const kept = `${file}.kept`;
      const folder = path.dirname(file);
      chmodSync(folder, 0o755);
      renameSync(file, kept);
      try {
        if (damage !== "removed") {
          const bytes = readFileSync(kept);
          // One bit, which no short run of a program would notice.
          bytes[bytes.length >> 1] = (bytes[bytes.length >> 1] ?? 0) ^ 1;
          writeFileSync(file, damage === "emptied" ? "" : bytes);
          chmodSync(file, damage === "unreadable" ? 0 : 0o755);
        }
        check();
      } finally {
        rmSync(file, { force: true });
        renameSync(kept, file);
        chmodSync(folder, 0o555);
      }
    };

    it.each(["removed", "emptied", "changed"])(
      "with its Typst %s, names the command that repairs it and uses no network",
      (damage) => {
        const cwd = path.join(content, damage);
        mkdirSync(cwd);
        expect(run(link, ["new", "maths/trip"], {}, cwd).status).toBe(0);
        const typst = entries(copy).find(({ name }) =>
          /^\.cache\/.*\/typst$/.test(name),
        );
        whileDamaged(typst?.name ?? "", damage, () => {
          for (const args of [["build", "trip"], ["setup"]]) {
            const { status, stdout, stderr, outside } = recorded(
              cwd,
              program(),
              ...args,
            );
            expect([status, outside]).toEqual([1, ""]);
            expect(stdout + stderr).toMatch(/runner\/checksum [^]*typst/);
            expect(stdout + stderr).toContain(repair);
          }
        });
      },
    );

    it.each(["emptied", "unreadable"])(
      "with its installer %s, update names the command that repairs it",
      (damage) => {
        whileDamaged("install.sh", damage, () => {
          const { status, stderr } = run(link, ["update"]);
          expect(status).toBe(1);
          expect(stderr).toMatch(/^runner\/checksum .*install\.sh/);
          expect(stderr).toContain(repair);
        });
      },
    );

    it("with its PDF reader removed, inspect names the command that repairs it", () => {
      whileDamaged("src/pdf.ts", "removed", () => {
        const { status, stderr } = run(link, ["inspect", "any.pdf"]);
        expect(status).toBe(1);
        expect(stderr).toMatch(/^runner\/checksum .*pdf\.ts.*\n {2}hint: /);
        expect(stderr).toContain(repair);
      });
    });

    it.each([
      // The system can run an empty program without an error.
      ["runtime/node", "emptied"],
      ["runtime/node", "removed"],
      // Loaded before any command runs.
      ["src/ir/build.ts", "removed"],
      ["src/cli/main.ts", "emptied"],
      // Only the list shows this one.
      ["locales/de.yaml", "changed"],
    ])(
      "with %s %s, setup names the file and the command that repairs it",
      (name, damage) => {
        whileDamaged(name, damage, () => {
          const { status, stdout, stderr } = run(link, ["setup"]);
          expect([status, stdout]).toEqual([1, ""]);
          expect(stderr).toContain(name);
          expect(stderr).toMatch(/\n {2}hint: /);
          expect(stderr).toContain(repair);
        });
      },
    );
  },
);
