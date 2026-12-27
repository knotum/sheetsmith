/**
 * Contract (docs/testing.md): `sheetsmith new` creates a worksheet that checks clean, and a refusal or a failure on
 * the way leaves the disk as it was. Every case runs the command on a real temporary folder.
 */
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
  expect(
    newDocument(["maths/theme-assets", "--root", "Teacher's sheets"], dir),
  ).toBe(0);
  expect(stdout).toContain(
    " build theme-assets --root 'Teacher'\\''s sheets'\n",
  );
  expect(stdout).toContain(
    "Teacher's sheets/build/theme-assets/theme-assets.pdf",
  );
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

it("an unfinished draft blocks only its own slug across subjects", () => {
  given({ "sheetsmith.config.yaml": maths, "documents/physics/quiz/": "" });
  const before = tree();
  expect(() => newDocument(["maths/quiz"], dir)).toThrow(
    expect.objectContaining({
      code: "config/missing-document",
      location: {
        file: path.join(dir, "documents/physics/quiz"),
        line: 1,
        column: 1,
      },
    }),
  );
  expect(tree()).toEqual(before);
  expect(newDocument(["maths/sums"], dir)).toBe(0);
});

const fixtures = path.join(toolDir, "fixtures/content/documents");

it.each([
  { fixture: "sketches", image: "figures/bands.png" },
  // Only the solution shows this one; the other image is a canvas.
  { fixture: "drawing", image: "figures/lens-rays.svg" },
])(
  "a copy of $fixture holds the text and the named images only, and can be edited alone",
  ({ fixture, image }) => {
    const original = path.join(fixtures, "physics", fixture);
    const folder = `a/documents/physics/${fixture}`;
    given({
      "a/sheetsmith.config.yaml": config(
        "subjects:\n  physics: { en: Natural science, de: Naturkunde }\n",
      ),
    });
    cpSync(original, path.join(dir, folder), { recursive: true });
    given({
      [`${folder}/.env`]: "mine",
      [`${folder}/figures/spring.py`]: "mine",
      [`${folder}/notes.txt`]: "mine",
    });
    const before = tree();
    const from = `${folder}/document.yaml`;
    const args = ["physics/copy", "--root", "b", "--from", from];
    expect(newDocument(args, dir)).toBe(0);
    expect(tree().filter((entry) => /^a\b/.test(entry))).toEqual(before);

    const copy = path.join(dir, "b/documents/physics/copy");
    const files = readdirSync(original, { recursive: true, encoding: "utf8" });
    expect(files).toContain(image);
    expect(readdirSync(copy, { recursive: true }).sort()).toEqual(files.sort());
    for (const file of files.filter((name) => name.includes("."))) {
      expect(readFileSync(path.join(copy, file))).toEqual(
        readFileSync(path.join(original, file)),
      );
    }
    expect(checkContent({ cwd: path.join(dir, "b") }).diagnostics).toEqual([]);
    expect(
      readFileSync(path.join(dir, "b/sheetsmith.config.yaml"), "utf8"),
    ).toContain("physics: { en: Natural science, de: Naturkunde }");

    const edited = path.join(copy, "document.yaml");
    writeFileSync(edited, `${readFileSync(edited, "utf8")}# mine\n`);
    const after = tree();
    expect(() => newDocument(args, dir)).toThrow("already exists");
    expect(tree()).toEqual(after);
  },
);

const sheet = (figure = "") => `# A comment to keep
schema: 1
kind: worksheet
title: Summen
subject: maths
topic: Addition
level: { from: 5 }
items:
${figure}  - part: { id: z, prompt: Rechne., solution: '5' }
`;
const picture = (src: string, more = ", source: own, license: MIT") =>
  sheet(`  - figure: { src: ${src}, alt: A box${more} }\n`);
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>';
const source = "a/documents/maths/old";
const german = config("lang: de-CH\nsubjects:\n  maths: { de: Rechnen }\n");

it("a copy must reach its image without the original slug", () => {
  const from = `${source}/document.yaml`;
  const args = ["maths/x", "--root=b", "--from", from];
  given({
    "a/sheetsmith.config.yaml": german,
    [from]: picture("../old/figures/box.svg"),
    [`${source}/figures/box.svg`]: svg,
  });
  expect(checkContent({ cwd: path.join(dir, "a") }).diagnostics).toEqual([]);
  const before = tree();
  expect(newDocument(args, dir)).toBe(1);
  expect(stdout).toContain(`${from}:9:20 new/from-figure`);
  expect(stdout).toContain('"figures/box.svg"');
  expect(tree()).toEqual(before);

  given({ [from]: picture("figures/../figures/box.svg") });
  expect(newDocument(args, dir)).toBe(0);
  expect(checkContent({ cwd: path.join(dir, "b") }).diagnostics).toEqual([]);
});

it("a copy in a new root takes the original's language and subject name", () => {
  given({
    "a/sheetsmith.config.yaml": german,
    [`${source}/document.yaml`]: sheet(),
  });
  const from = `${source}/document.yaml`;
  expect(newDocument(["maths/x", "--root=b", "--from", from], dir)).toBe(0);
  const report = checkContent({ cwd: path.join(dir, "b") });
  expect(report.diagnostics).toEqual([]);
  expect(
    report.irs.map(({ meta, labels }) => [meta.lang, labels.subject]),
  ).toEqual([["de-CH", "Rechnen"]]);

  // The way out of new/from-language: with a lang of its own, that copy goes into a root in another language.
  const copy = "b/documents/maths/x/document.yaml";
  given({
    [copy]: `lang: de-CH\n${sheet()}`,
    "c/sheetsmith.config.yaml": config("subjects:\n  maths: { de: Mathe }\n"),
  });
  expect(newDocument(["maths/x", "--root=c", "--from", copy], dir)).toBe(0);
  const { irs } = checkContent({ cwd: path.join(dir, "c") });
  expect(irs.map(({ meta }) => meta.lang)).toEqual(["de-CH"]);
});

it.each([
  { from: "license: MIT\n", note: "MIT for the original, none for the copy" },
  { to: "license: MIT\n", note: "none for the original, MIT for the copy" },
  { from: "license: MIT\n", to: "license: MIT\n" },
  { own: "license: CC0-1.0\n", to: "license: MIT\n" },
])(
  "a copy from a root with $from to one with $to, own $own, notes: $note",
  ({ from = "", to, own = "", note }) => {
    const text = own + sheet();
    given({
      "a/sheetsmith.config.yaml": german + from,
      [`${source}/document.yaml`]: text,
      ...(to && { "b/sheetsmith.config.yaml": german + to }),
    });
    const args = ["maths/x", "--root=b", "--from", `${source}/document.yaml`];
    expect(newDocument(args, dir)).toBe(0);
    if (note === undefined) expect(stdout).not.toContain("note:");
    else expect(stdout).toContain(note);
    // The note is all: no file gains or loses a licence.
    const written = (name: string) =>
      readFileSync(path.join(dir, "b", name), "utf8");
    expect(written("documents/maths/x/document.yaml")).toBe(text);
    expect(written("sheetsmith.config.yaml").includes("license")).toBe(
      to !== undefined,
    );
  },
);

it.each([
  { name: "a missing file", from: "a/none.yaml", code: "new/from-file" },
  { name: "a folder", from: source, code: "new/from-file" },
  {
    name: "a document.yaml outside a content root",
    files: { "b/documents/maths/old/document.yaml": sheet() },
    from: "b/documents/maths/old/document.yaml",
    code: "new/from-file",
  },
  {
    name: "a linked document.yaml",
    files: { "a/documents/maths/link/document.yaml": "->../old/document.yaml" },
    from: "a/documents/maths/link/document.yaml",
    code: "new/from-file",
  },
  {
    name: "a worksheet behind a linked folder",
    files: { "a/documents/maths/link": "->old" },
    from: "a/documents/maths/link/document.yaml",
    code: "new/from-file",
  },
  { name: "another subject", args: ["art/x"], code: "new/from-subject" },
  { name: "a taken slug", args: ["maths/old"], code: "new/exists" },
  {
    // Not the missing German name: adding it would be in vain.
    name: "a root in another language and no lang",
    files: { "b/sheetsmith.config.yaml": maths },
    args: ["maths/x", "--root", "b"],
    code: "new/from-language",
  },
  { name: "an invalid original", text: "a: 1\n", code: "schema/unknown-key" },
  {
    name: "an image beside the worksheet's folder",
    files: { "a/documents/maths/box.svg": svg },
    text: picture("../box.svg"),
    code: "new/from-figure",
  },
  {
    name: "a hidden image",
    files: { [`${source}/.git/box.svg`]: svg },
    text: picture(".git/box.svg"),
    code: "new/from-figure",
  },
  {
    name: "a linked image",
    files: { [`${source}/box.svg`]: svg, [`${source}/link.svg`]: "->box.svg" },
    text: picture("link.svg"),
    code: "new/from-figure",
  },
  {
    name: "an image that needs its script",
    files: { [`${source}/box.svg`]: svg, [`${source}/box.py`]: "" },
    text: picture("box.svg", ""),
    code: "new/from-figure",
  },
])(
  "refuses to copy $name: $code, and nothing changes",
  ({ files = {}, text = sheet(), from, args = ["maths/x"], code }) => {
    given({
      "a/sheetsmith.config.yaml": german,
      [`${source}/document.yaml`]: text,
      ...files,
    });
    const before = tree();
    const root = args.includes("--root") ? [] : ["--root", "a"];
    const file = from ?? `${source}/document.yaml`;
    let codes: string;
    try {
      expect(newDocument([...args, ...root, "--from", file], dir)).toBe(1);
      codes = stdout;
    } catch (error) {
      if (!(error instanceof SheetsmithError)) throw error;
      codes = error.code;
    }
    expect(codes).toContain(code);
    expect(tree()).toEqual(before);
  },
);

it("a copy that fails at an image removes the files before it", () => {
  // The image's path is just short enough for the file system. With a longer slug it is too long.
  const limit = process.platform === "darwin" ? 1024 : 4096;
  let folder = "f";
  while (path.join(dir, source, folder).length < limit - 150) {
    folder += `/${"f".repeat(50)}`;
  }
  given({
    "a/sheetsmith.config.yaml": german,
    [`${source}/document.yaml`]: picture(`${folder}/box.svg`),
    [`${source}/${folder}/box.svg`]: svg,
  });
  const copy = (slug: string) =>
    newDocument(
      [`maths/${slug}`, "--root=a", "--from", `${source}/document.yaml`],
      dir,
    );
  const before = tree();
  expect(() => copy("a".repeat(200))).toThrow("ENAMETOOLONG");
  expect(tree()).toEqual(before);
  expect(copy("new")).toBe(0);
});

it.each([
  ["maths/sums", "--from", ""],
  ["maths/sums", "--from", "a/document.yaml", "--title", "Mine"],
  ["maths/sums", "--from", "a/document.yaml", "--lang", "de"],
  [],
  ["sums"],
  ["../maths/sums"],
  ["maths/../sums"],
  ["/maths/sums"],
  ["Maths/sums"],
  ["maths/sums", "more"],
  ["maths/sums", "--lang", "fr"],
  ["maths/sums", "--root", ""],
  ["maths/sums", "--title", "a\nb"],
])("refuses the command line %j", (...args) => {
  expect(() => newDocument(args, dir)).toThrow(UsageError);
  expect(tree()).toEqual([]);
});
