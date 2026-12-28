/**
 * Contract (docs/specs/install.md, "First-steps guide"): a reader who pastes the commands of the guides, one after
 * another, gets from the installation to a handout. `just bundle-test <archive>` runs it, on the archive's own system.
 *
 * Every `sh` block of a page runs line by line, in the order of the page, in a home folder below `build/`. The `PATH`
 * has no Node and no `curl`. A person's shell reads the profile first, as a new terminal does, and so finds `sheetsmith`
 * where `install.sh` put it. An agent's shell reads no profile, so it calls `~/.local/bin/sheetsmith`.
 *
 * `special` names each command that does not simply run, and `others` says what the reader does with each block that
 * holds no commands. A new command in a guide therefore runs, and a new block of another kind fails until it is listed.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import {
  archive,
  linkRelease,
  linkTools,
  PROFILE,
  requireArchive,
  thisSystem,
  TOOLS,
  version,
} from "./archive.ts";

const INSTALL =
  "curl -fsSL https://github.com/knotum/sheetsmith/releases/latest/download/install.sh | sh";

interface Guide {
  readonly reader: "person" | "agent";
  /** What an earlier page left behind. */
  readonly before?: readonly string[];
  /** By command: the reason why it does not run, or what to do in its place. */
  readonly special: Readonly<Record<string, string | (() => void)>>;
  /** One entry for each block that is not `sh`, in the order of the page. */
  readonly others: readonly ((block: string) => void)[];
}

let base: string;
let home: string;
let env: Record<string, string>;

/** The page that is being read, and the folder its reader is in. */
let page: string;
let reader: Guide["reader"];
let cwd: string;
/** What the last command printed, first on standard output and then on standard error. */
let printed: string;
/** Every file and folder that was in the worksheet folder after a command. */
let seen: Set<string>;

beforeAll(() => {
  requireArchive();
  mkdirSync(path.join(toolDir, "build"), { recursive: true });
  base = mkdtempSync(path.join(toolDir, "build", "guide test "));
  const folder = (name: string) => {
    mkdirSync(path.join(base, name));
    return path.join(base, name);
  };
  home = folder("home");
  env = {
    HOME: home,
    PATH: linkTools(folder("tools"), [...TOOLS, "sh"]),
    SHELL: "/bin/bash",
    INSTALLER: path.join(toolDir, "install.sh"),
    RELEASE: linkRelease(folder("release")),
    FOLDER: path.join(base, "folder"),
  };
});
beforeEach(() => {
  cwd = home;
  printed = "";
  seen = new Set();
  rmSync(path.join(home, "my-sheets"), { recursive: true, force: true });
});
afterAll(() => {
  if (base) rmSync(base, { recursive: true, force: true });
});

/** Runs `line` as the reader types it. The next one starts in the folder where this one ended. */
function run(line: string, expected = 0): void {
  const typed =
    reader === "agent"
      ? line.replace(/^sheetsmith /, "~/.local/bin/$&")
      : `if [ -f ~/${PROFILE} ]; then . ~/${PROFILE}; fi\n${line}`;
  const { status, signal, stdout, stderr } = spawnSync(
    reader === "agent" ? "/bin/sh" : "/bin/bash",
    ["-c", `${typed}\nstatus=$?; pwd >"$FOLDER"; exit $status`],
    // A command that waits for Ctrl-C would block the timeout of Vitest too.
    { cwd, env, encoding: "utf8", timeout: 120_000 },
  );
  printed = stdout + stderr;
  if (status !== expected) {
    throw new Error(
      `${line}\nended with status ${signal ?? status}, not ${expected}:\n${printed}`,
    );
  }
  cwd = readFileSync(path.join(base, "folder"), "utf8").trimEnd();
  const sheets = path.join(home, "my-sheets");
  if (!existsSync(sheets)) return;
  for (const name of readdirSync(sheets, { recursive: true })) {
    seen.add(String(name));
  }
}

/** Text that the page has to say, as the test does it. */
function said(text: string): string {
  expect(page).toContain(text);
  return text;
}

/** Changes a file of the worksheet folder as the page says. Returns what puts the old text back. */
function edit(name: string, change: (text: string) => string): () => void {
  const file = path.join(home, "my-sheets", name);
  const before = readFileSync(file, "utf8");
  const after = change(before);
  expect(after, `the change to ${name} finds its place`).not.toBe(before);
  writeFileSync(file, after);
  return () => {
    writeFileSync(file, before);
  };
}

/** The part of `document` with the id that `block` has is replaced by `block`. */
const replacePart = (document: string, block: string): string => {
  const [, id = ""] = /^ +id: (\S+)$/m.exec(block) ?? [];
  const part = new RegExp(
    `^  - part:\\n      id: ${id}\\n(?:    .*\\n|\\n)*`,
    "m",
  );
  return document.replace(part, () => block);
};

/** What the reader does with a block that is no command. */
const isPrinted = (block: string) => {
  expect(printed).toContain(block.trimEnd());
};
const replaces = (name: string) => (block: string) =>
  void edit(name, () => block);
const isOnlyShown = () => undefined;

const TRIP = "documents/maths/class-trip/document.yaml";
const SPRING = "documents/physics/spring/document.yaml";
const LESSON = "documents/maths/brueche-addieren/document.yaml";
const CONFIG = "sheetsmith.config.yaml";
const WATCH = "runs until Ctrl-C. installed.archive.test.ts stops it";

const GUIDES: Readonly<Record<string, Guide>> = {
  // Runs first: the other pages start with the installed copy.
  "index.md": {
    reader: "person",
    special: {
      // The files come from the archive under test in place of the release.
      [INSTALL]: () => {
        run('cat "$INSTALLER" | sh -s -- --from "$RELEASE"');
      },
    },
    others: [
      isPrinted,
      (block) => {
        const [, from = "", to = ""] =
          /Change `([^`]+)` to `([^`]+)`/.exec(page) ?? [];
        // The page shows the part without the indentation that it has in the file.
        edit(TRIP, (text) => {
          const indent = /^( *)- part:\n +id: duration$/m.exec(text)?.[1] ?? "";
          const part = block.replace(/^(?=.)/gm, indent);
          expect(text).toContain(part);
          return text.replace(part, () => part.replace(from, to));
        });
        run("sheetsmith check class-trip");
        run("sheetsmith build class-trip");
      },
      isPrinted,
      (block) => {
        expect(readFileSync(path.join(cwd, CONFIG), "utf8")).toBe(block);
      },
    ],
  },

  "agent-guide.md": {
    reader: "agent",
    special: { "sheetsmith watch spring --variant write": WATCH },
    others: [
      // The brief: how to install, and the short way for an agent that cannot open the page.
      (block) => {
        expect(block).toContain(`\n${INSTALL}\n`);
        expect(block).toContain(
          "https://docs.knotum.io/sheetsmith/agent-guide",
        );
        const [, sheetsmith = ""] =
          /The command is (\S+)\.\n/.exec(block) ?? [];
        const [schema = ""] = /~\/\S+\.json/.exec(block) ?? [];
        run(`cat ${schema.replace("<version>", version)}`);
        run("mkdir brief && cd brief");
        const commands = [...block.matchAll(/"([a-z]+ [^"]+)"/g)];
        expect(commands).not.toEqual([]);
        for (const [, command = ""] of commands) {
          const filled = command.replace("<subject>", "maths");
          run(`${sheetsmith} ${filled.replace("<slug>", "brief")}`);
        }
        run("cd ~");
      },
      replaces(SPRING),
      isOnlyShown, // The alt text of another chart.
      (block) => void edit(SPRING, (text) => replacePart(text, block)),
      (block) => {
        const squares = (size: string) =>
          edit(SPRING, (text) => text.replace("squares: 60mm", size));
        const undo = squares(said("squares: 120mm"));
        run("sheetsmith build spring --png", 1);
        isPrinted(block);
        undo();
        const undoFitting = squares(said("squares: 95mm"));
        run("sheetsmith build spring");
        undoFitting();
      },
      (block) => {
        for (const file of block.trimEnd().split("\n")) {
          expect([...seen]).toContain(file);
        }
      },
    ],
  },

  "first-lesson.md": {
    reader: "person",
    special: {
      "sheetsmith check brueche-addieren --require-key": () => {
        // The lesson that the page links to, pasted over the sample.
        said(`(../../fixtures/content/${LESSON})`);
        const lesson = path.join(toolDir, "fixtures/content", LESSON);
        replaces(LESSON)(readFileSync(lesson, "utf8"));
        run("sheetsmith check brueche-addieren --require-key");
      },
      "sheetsmith build brueche-addieren": () => {
        run("sheetsmith build brueche-addieren");
        said("one page each");
        expect(printed.match(/\(1 page\)$/gm)).toHaveLength(4);
      },
      "sheetsmith watch brueche-addieren --variant write": WATCH,
      "sheetsmith build brueche-addieren --variant write --png": () => {
        const undo = edit(LESSON, (text) =>
          text.replace("squares: 30mm", said("squares: 60mm")),
        );
        run("sheetsmith build brueche-addieren --variant write --png", 1);
        isPrinted(said("layout/page-budget"));
        undo();
      },
    },
    others: [
      (block) => void edit(LESSON, (text) => replacePart(text, block)),
      (block) => {
        const before = said("header_fields: []");
        edit(LESSON, (text) => text.replace(before, block.trimEnd()));
      },
      // The same head with numbered problems in place of the exercises.
      (block) => {
        const undo = edit(
          LESSON,
          (text) => text.slice(0, text.indexOf("items:\n")) + block,
        );
        run("sheetsmith check brueche-addieren");
        undo();
      },
      (block) =>
        void edit(CONFIG, (text) => text.replace(/^subjects:\n[^]*/m, block)),
    ],
  },

  "handout.md": {
    reader: "person",
    before: [
      "mkdir my-sheets",
      "cd my-sheets",
      "sheetsmith new maths/class-trip --lang en",
    ],
    special: {},
    others: [
      isPrinted,
      isPrinted,
      isOnlyShown, // Lines for .gitignore.
      isPrinted,
      (block) => {
        run("sheetsmith handout class-trip --png --format json");
        expect(JSON.parse(printed)).toMatchObject(
          JSON.parse(`{${block}}`) as object,
        );
      },
    ],
  },
};

/** Runs `action`. What fails in it names the place in the guide. */
function at(place: string, action: () => void): void {
  try {
    action();
  } catch (error) {
    if (error instanceof Error) error.message = `${place}\n${error.message}`;
    throw error;
  }
}

describe.skipIf(!archive.endsWith(`-${thisSystem}.tar.gz`))(
  "on its own system",
  { timeout: 600_000 },
  () => {
    it.each(Object.keys(GUIDES))("%s works as printed", (name) => {
      const guide = GUIDES[name];
      if (guide === undefined) return;
      page = readFileSync(path.join(toolDir, "docs/public", name), "utf8");
      reader = guide.reader;
      at(`docs/public/${name}: before the page`, () => {
        for (const line of guide.before ?? []) run(line);
      });

      const special = new Map(Object.entries(guide.special));
      const others = [...guide.others];
      // A block in a list is indented as a whole.
      const fences = /^( *)```(\w*)\n([^]*?)^\1```$/gm;
      // A fence in another form, which the reader sees as a block too, would be left out.
      expect(page.match(/^\s*(?:```|~~~)/gm), name).toHaveLength(
        2 * [...page.matchAll(fences)].length,
      );
      for (const fence of page.matchAll(fences)) {
        const [, indent = "", language = "", indented = ""] = fence;
        const block = indented.replaceAll(new RegExp(`^${indent}`, "gm"), "");
        const line = page.slice(0, fence.index).split("\n").length;
        const place = `docs/public/${name}:${line}`;
        if (language !== "sh") {
          const action = others.shift();
          at(`${place}: the block marked "${language}"`, () => {
            if (action === undefined) throw new Error("is new. See `others`");
            action(block);
          });
          continue;
        }
        for (const [index, command] of block.trimEnd().split("\n").entries()) {
          const action = special.get(command);
          special.delete(command);
          if (typeof action === "string") continue;
          at(
            `docs/public/${name}:${line + 1 + index}: ${command}`,
            action ??
              (() => {
                run(command);
              }),
          );
        }
      }
      // Nothing that this test expects is gone from the page.
      expect([...special.keys(), ...others.map(String)], name).toEqual([]);

      const text = page.replaceAll(fences, "");
      for (const [, file = ""] of text.matchAll(/`([^`\s<*]+)`/g)) {
        // An error code such as `handout/exists` is no path.
        const isPath =
          /^(?:build|documents|handout)\/(?:.*\/)?$|\.(?:pdf|png|yaml)$/;
        if (!isPath.test(file)) continue;
        const wanted = `/${file.replace(/\/$/, "")}`;
        expect(
          [...seen].some((found) => `/${found}`.endsWith(wanted)),
          `docs/public/${name} names ${file}, which no command wrote`,
        ).toBe(true);
      }
    });
  },
);
