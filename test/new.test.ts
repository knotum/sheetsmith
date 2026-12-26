/**
 * Contract (docs/testing.md): `sheetsmith new` creates a worksheet that checks clean, and a refusal or a failure on
 * the way leaves the disk as it was. Every case runs the command on a real temporary folder.
 */
import {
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

import { checkContent } from "../src/check.ts";
import { newDocument } from "../src/cli/new.ts";
import { UsageError } from "../src/cli/usage.ts";
import { SheetsmithError } from "../src/errors.ts";
import { toolDir } from "../src/paths.ts";
import { toolVersion } from "../src/version.ts";

let dir: string;
let stdout: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-new-"));
  stdout = "";
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    stdout += String(text);
    return true;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

/** Every entry below the folder, with the text of the files. */
const tree = () =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .map((entry) => {
      const file = path.join(entry.parentPath, entry.name);
      return `${path.relative(dir, file)} ${entry.isFile() ? readFileSync(file, "utf8") : ""}`;
    })
    .sort();

/** Writes files; a name that ends in `/` is an empty folder, a text that starts with `->` a link. */
function given(files: Readonly<Record<string, string>>): void {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(dir, name);
    mkdirSync(name.endsWith("/") ? file : path.dirname(file), {
      recursive: true,
    });
    if (text.startsWith("->")) symlinkSync(text.slice(2), file);
    else if (!name.endsWith("/")) writeFileSync(file, text);
  }
}

const config = (rest: string) => `tool: ${toolVersion}\n${rest}`;
const maths = config("subjects:\n  maths: { en: Maths }\n");

it.each([
  "Adding numbers",
  "Year 5: it's #1 & more",
  'He said "hi" \\ $5',
  "null",
  "- 1.0",
  " Größe ",
])("a new folder gets a worksheet with the title %j", (title) => {
  given({ ".git/": "" });
  expect(newDocument(["null/sums", `--title=${title}`], dir)).toBe(0);
  const report = checkContent({ cwd: dir });
  expect(report.diagnostics).toEqual([]);
  expect(report.irs.map(({ meta }) => meta.title)).toEqual([title]);
});

it("prints commands for a root with a space and a quote", () => {
  expect(newDocument(["maths/sums", "--root", "Kim's sheets"], dir)).toBe(0);
  expect(stdout).toContain(" build sums --root 'Kim'\\''s sheets'\n");
  expect(stdout).toContain("Kim's sheets/build/sums/sums.pdf");
});

it.each([
  { configured: "de-CH", args: [], lang: "de-CH" },
  { configured: "de-CH", args: ["--lang", "de"], lang: "de-CH" },
  { configured: "de", args: ["--lang", "en"], lang: "en" },
])(
  "in a root with lang $configured, $args gives $lang and keeps the config",
  ({ configured, args, lang }) => {
    const text = config(
      `lang: ${configured}\nsuffixes: { write: -blatt }\nsubjects:\n  maths: { en: Maths, de: Mathe }\n`,
    );
    given({ "sheetsmith.config.yaml": text, "documents/maths/": "" });
    expect(
      newDocument(["maths/sums", ...args], path.join(dir, "documents/maths")),
    ).toBe(0);
    const report = checkContent({ cwd: dir });
    expect(report.diagnostics).toEqual([]);
    expect(report.irs.map(({ meta }) => meta.lang)).toEqual([lang]);
    expect(stdout).toContain("sums-blatt.pdf");
    expect(readFileSync(path.join(dir, "sheetsmith.config.yaml"), "utf8")).toBe(
      text,
    );
  },
);

it.each([
  {
    name: "a folder with other files and no --root",
    files: { "notes.txt": "mine" },
    args: ["maths/sums"],
    code: "new/not-empty",
  },
  {
    name: "a --root with a documents folder but no config",
    files: { "a/documents/letter.txt": "mine" },
    args: ["maths/sums", "--root", "a"],
    code: "new/not-empty",
  },
  {
    name: "a --root that is a file",
    files: { a: "mine" },
    args: ["maths/sums", "--root", "a"],
    code: "new/not-a-folder",
  },
  {
    name: "a --root inside another content root",
    files: { "sheetsmith.config.yaml": maths },
    args: ["maths/sums", "--root", "sheets"],
    code: "new/nested-root",
  },
  {
    name: "a --root that links to nothing",
    files: { a: "->missing" },
    args: ["maths/sums", "--root", "a"],
    code: "new/not-a-folder",
  },
  // The unusable title is refused after the root and before any write, so these cannot write to the checkout.
  ...[
    { folder: "sheets", code: "new/tool-folder" },
    { folder: "build", code: "new/tool-folder" },
    { folder: "build/new-test", code: "new/title" },
  ].map(({ folder, code }) => ({
    name: `a --root at ${folder} in the tool's own folder, and an unusable title`,
    files: {},
    args: ["maths/sums", "--title={{5}}", "--root", path.join(toolDir, folder)],
    code,
  })),
  {
    name: "a worksheet that exists",
    files: {
      "sheetsmith.config.yaml": maths,
      "documents/maths/sums/document.yaml": "mine",
    },
    args: ["maths/sums"],
    code: "new/exists",
  },
  {
    name: "a slug of another subject",
    files: {
      "sheetsmith.config.yaml": maths,
      "documents/physics/sums/document.yaml": "mine",
    },
    args: ["maths/sums"],
    code: "config/duplicate-slug",
  },
  {
    name: "a subject folder that links elsewhere",
    files: {
      "a/sheetsmith.config.yaml": maths,
      "outside/": "",
      "a/documents/maths": "->../../outside",
    },
    args: ["maths/sums", "--root", "a"],
    code: "new/not-a-folder",
  },
  {
    name: "a title with a gap",
    files: {},
    args: ["maths/sums", "--title", "{{5}}"],
    code: "new/title",
  },
  {
    // The name is too long for the file system, which only shows once the folders above it are made.
    name: "a failure after the first folders",
    files: {},
    args: [`maths/${"a".repeat(300)}`, "--root", "a/b"],
    code: "new/write-failed",
  },
])("$name: $code, and nothing changes", ({ files, args, code }) => {
  given(files);
  const before = tree();
  let error: unknown;
  try {
    newDocument(args, dir);
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(SheetsmithError);
  expect((error as SheetsmithError).code).toBe(code);
  expect(tree()).toEqual(before);
});

it.each([
  {
    args: ["physics/fall"],
    error: "sheetsmith.config.yaml:3:3 lint/unknown-subject ",
    line: '"physics: { en: Physics, de: Physik }"',
  },
  {
    args: ["maths/sums", "--lang", "de"],
    error: "sheetsmith.config.yaml:3:10 lint/subject-name ",
    line: '"maths: { en: Maths, de: Mathematik }"',
  },
])(
  "$args names the config line to write and leaves the config alone",
  ({ args, error, line }) => {
    given({ "sheetsmith.config.yaml": maths });
    const before = tree();
    expect(newDocument(args, dir)).toBe(1);
    expect(stdout.startsWith(error)).toBe(true);
    expect(stdout).toContain(line);
    expect(tree()).toEqual(before);
  },
);

it.each([
  [],
  ["sums"],
  ["../maths/sums"],
  ["maths/../sums"],
  ["/maths/sums"],
  ["Maths/sums"],
  ["maths/sums", "more"],
  ["maths/theme-assets"],
  ["maths/sums", "--lang", "fr"],
  ["maths/sums", "--root", ""],
  ["maths/sums", "--title", "a\nb"],
])("refuses the command line %j", (...args) => {
  expect(() => newDocument(args, dir)).toThrow(UsageError);
  expect(tree()).toEqual([]);
});
