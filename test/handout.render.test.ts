/**
 * Contract (docs/testing.md): no answer in a student variant, here in the folder a tutor passes on, through the real
 * command line. The content root is a copy of `fixtures/render/leak/` whose config swaps the suffixes, so its `build/`
 * holds the solution as `sentinels.pdf` and the key as `sentinels-compact.pdf`: the names of the handout's own files.
 * Every search also runs on those two as the positive control.
 *
 * Mutation probes, each failing the first test: reading `build/<slug>/<handout name>` in place of the PDF the build
 * reports (`src/cli/handout.ts`) hands out the solution, found in the text, the tags and the bytes; adding QXANSWER to
 * the title and a figure's full caption to its alt text in the student form (`src/ir/student.ts`) is found in all three.
 */
import { execFile } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

import { lockBuild } from "../src/lock.ts";
import { toolDir } from "../src/paths.ts";
import {
  foundForms,
  pageSizes,
  pdfBytes,
  pdfText,
  taggedPages,
} from "./pdf.ts";

const bin = path.join(toolDir, "bin", "sheetsmith.mjs");
let base: string;
let root: string;
beforeAll(() => {
  base = realpathSync(mkdtempSync(path.join(tmpdir(), "sheetsmith-handout-")));
  root = path.join(base, "content");
  const leak = path.join(toolDir, "fixtures", "render", "leak");
  cpSync(path.join(leak, "documents"), path.join(root, "documents"), {
    recursive: true,
  });
  writeFileSync(
    path.join(root, "sheetsmith.config.yaml"),
    `${readFileSync(path.join(leak, "sheetsmith.config.yaml"), "utf8")}
publish: [solution, key]
suffixes: { write: -solution, compact: -key, solution: '', key: -compact }
`,
  );
});
afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

const run = (args: readonly string[], cwd = root, script = bin) =>
  new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) => {
    execFile(
      process.execPath,
      [script, ...args],
      { cwd },
      (error, stdout, stderr) => {
        resolve({ code: error === null ? 0 : error.code, stdout, stderr });
      },
    );
  });
interface Json {
  handout: string | null;
  files: { variant: string; file: string; pages: number }[];
  previews?: { variant: string; pngs: string[] }[];
  errors: { code: string }[];
}
const json = async (args: readonly string[], cwd = root) => {
  const { code, stdout } = await run(
    ["handout", ...args, "--format", "json"],
    cwd,
  );
  return { code, ...(JSON.parse(stdout) as Json) };
};
const codes = ({ errors }: Json) => errors.map(({ code }) => code);
const handouts = () => {
  const folder = path.join(root, "handout");
  return existsSync(folder) ? readdirSync(folder).sort() : [];
};

/** The sentinels a PDF holds, by where they are found: its text, its tags with the alt texts, its bytes with the metadata. */
async function sentinels(pdf: string) {
  const find = (text: string) => [...new Set(text.match(/QX[A-Z]+/g))].sort();
  const bytes = pdfBytes(pdf);
  const source = readFileSync(
    path.join(root, "documents/physics/sentinels/document.yaml"),
    "utf8",
  );
  return {
    text: find((await pdfText(pdf)).replace(/\s+/g, "")),
    tags: find((await taggedPages(pdf)).join(" ")),
    bytes: find(source).filter((word) => foundForms(bytes, word).length > 0),
  };
}

it("holds fresh student PDFs only, beside a build folder whose teacher PDFs have the same names", async () => {
  const teacher = await run([
    "build",
    "--variant",
    "solution",
    "--variant",
    "key",
  ]);
  expect(teacher.code).toBe(0);
  const built = (name: string) => path.join(root, "build", "sentinels", name);
  const solution = await sentinels(built("sentinels.pdf"));
  expect(solution.text).toContain("QXSOLTEXT");
  expect(solution.tags).toContain("QXSOLFIGALT");
  expect(solution.bytes).toEqual(
    expect.arrayContaining(["QXSOLFIGALT", "QXSOLMATH", "QXHEADUTF"]),
  );
  expect((await sentinels(built("sentinels-compact.pdf"))).text).toContain(
    "QXRESULT",
  );
  // What an earlier write build could have left.
  writeFileSync(built("sentinels-solution.pdf"), "stale");

  const both = await json([
    "sentinels",
    "--variant",
    "compact",
    "--variant",
    "write",
    "--paper",
    "letter",
  ]);
  expect(both).toMatchObject({
    code: 0,
    handout: "handout/sentinels",
    errors: [],
  });
  expect(both).not.toHaveProperty("previews");
  const folder = path.join(root, "handout", "sentinels");
  expect(statSync(folder).mode & 0o777).toBe(0o700);
  expect(readdirSync(folder).sort()).toEqual([
    "sentinels-compact.pdf",
    "sentinels.pdf",
  ]);
  expect(both.files.map(({ variant, file }) => [variant, file])).toEqual([
    ["write", "handout/sentinels/sentinels.pdf"],
    ["compact", "handout/sentinels/sentinels-compact.pdf"],
  ]);
  for (const { file, pages } of both.files) {
    const pdf = path.join(root, file);
    expect(await sentinels(pdf), file).toEqual({
      text: [],
      tags: [],
      bytes: [],
    });
    // The same readers do see what a student may: the text, an authored alt text, the title and PDF/UA in the metadata.
    expect(await pdfText(pdf)).toContain("Say what changes");
    expect((await taggedPages(pdf)).join(" ")).toContain(
      "[A bob on a string.]",
    );
    expect(pdfBytes(pdf)).toMatch(/<dc:title>.*A pendulum for the leak test/s);
    expect(pdfBytes(pdf)).toContain("pdfuaid:part");
    const sizes = await pageSizes(pdf);
    expect(sizes).toEqual(Array.from({ length: pages }, () => [612, 792]));
  }

  // `pnpm inspect:pdf` shows a teacher PDF's answers in each of its parts, and none for the handout.
  const inspect = async (file: string) => {
    const script = path.join(toolDir, "test", "inspect-pdf.ts");
    const { code, stdout } = await run(
      [file, "--format", "json"],
      root,
      script,
    );
    expect(code).toBe(0);
    return JSON.parse(stdout) as {
      altTexts: string[];
      bookmarks: string[];
      pages: { text: string; readingOrder: string }[];
    };
  };
  const shown = await inspect("build/sentinels/sentinels.pdf");
  expect(shown.pages.map(({ text }) => text).join()).toContain("QXSOLTEXT");
  expect(shown.pages.map((page) => page.readingOrder).join()).toContain(
    "QXSOLFIGALT",
  );
  expect(shown.altTexts.join()).toContain("QXSOLFIGALT");
  expect(shown.altTexts.join()).toContain("QXSOLMATH");
  expect(shown.bookmarks.join()).toContain("Step – QXHEADUTF");
  const student = await inspect("handout/sentinels/sentinels.pdf");
  expect(student.altTexts).toContain("A bob on a string.");
  expect(JSON.stringify(student)).not.toMatch(/QX[A-Z]/);
});

it("gives every handout a new folder and leaves what is there alone", async () => {
  const folder = path.join(root, "handout");
  mkdirSync(path.join(folder, "sentinels"), { recursive: true });
  writeFileSync(path.join(folder, "sentinels", "mine.txt"), "mine");
  symlinkSync("nowhere", path.join(folder, "sentinels_2"));
  // Another worksheet's slug, whose handout this one must not seem to be.
  const other = path.join(root, "documents/physics/sentinels_3");
  cpSync(path.join(root, "documents/physics/sentinels"), other, {
    recursive: true,
  });
  const { code, stdout } = await run(["handout", "sentinels"]);
  rmSync(other, { recursive: true });
  expect(code).toBe(0);
  expect(stdout).toMatch(
    /^Handout: handout\/sentinels_4\n {2}sentinels\.pdf \(write, \d+ pages?\)\nCreated 1 student PDF\. Read the pages before you share the folder\.\n$/,
  );
  expect(handouts()).toEqual(["sentinels", "sentinels_2", "sentinels_4"]);
  expect(readdirSync(path.join(folder, "sentinels_4"))).toEqual([
    "sentinels.pdf",
  ]);
  expect(readFileSync(path.join(folder, "sentinels", "mine.txt"), "utf8")).toBe(
    "mine",
  );
  expect(readlinkSync(path.join(folder, "sentinels_2"))).toBe("nowhere");
});

it("--png lists the selected variants' fresh review pages in build/ and keeps them out of the handout", async () => {
  const built = path.join(root, "build", "sentinels");
  mkdirSync(built, { recursive: true });
  // The solution's page under this config, and a page an earlier write build could have left.
  for (const name of ["sentinels-1.png", "sentinels-solution-99.png"]) {
    writeFileSync(path.join(built, name), "stale");
  }
  const suffixes = { write: "-solution", compact: "-key" };
  for (const chosen of [["write", "compact"], ["write"]] as const) {
    const out = `reviewed-${chosen.length}`;
    const variants = chosen.flatMap((name) => ["--variant", name]);
    const made = await json(["sentinels", ...variants, "--out", out, "--png"]);
    expect(made.code).toBe(0);
    expect(made.previews).toEqual(
      made.files.map(({ pages }, index) => ({
        variant: chosen[index],
        pngs: Array.from(
          { length: pages },
          (_, page) =>
            `build/sentinels/sentinels${suffixes[chosen[index] ?? "write"]}-${page + 1}.png`,
        ),
      })),
    );
    for (const png of made.previews?.flatMap(({ pngs }) => pngs) ?? []) {
      expect(readFileSync(path.join(root, png)).toString("latin1", 1, 4)).toBe(
        "PNG",
      );
    }
    expect(readdirSync(path.join(root, out)).sort()).toEqual(
      made.files.map(({ file }) => path.basename(file)).sort(),
    );
  }
});

it("hands out one worksheet beside an unfinished draft, which it only names in its notes", async () => {
  const drafts = path.join(root, "documents/mathe");
  mkdirSync(path.join(drafts, "fit-probe"), { recursive: true });
  mkdirSync(path.join(drafts, "brueche"));
  writeFileSync(
    path.join(drafts, "brueche/document.yml"),
    "title: Brüche kürzen\nitems:\n  - part: { prompt: Kürze 6/8., result: QXDRAFT }\n",
  );
  try {
    expect((await run(["build", "--variant", "write"])).code).toBe(1);
    expect(codes(await json(["brueche"]))).toEqual(["config/missing-document"]);

    const { code, stdout } = await run([
      "handout",
      "sentinels",
      "--out",
      "beside-draft",
      "--format",
      "json",
    ]);
    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({
      handout: "beside-draft",
      errors: [],
      notes: [
        { file: "documents/mathe/brueche/document.yml" },
        { file: "documents/mathe/fit-probe" },
      ],
    });
    expect(stdout).not.toMatch(/QX[A-Z]/);
    const folder = path.join(root, "beside-draft");
    expect(readdirSync(folder)).toEqual(["sentinels.pdf"]);
    const pdf = path.join(folder, "sentinels.pdf");
    expect(await sentinels(pdf)).toEqual({ text: [], tags: [], bytes: [] });
    expect(pdfBytes(pdf)).not.toMatch(/fit-probe|brueche|QXDRAFT/);
  } finally {
    rmSync(drafts, { recursive: true });
  }
});

it("--out is a new folder from the working directory, never one that exists or lies among the answers or in a handout", async () => {
  const cwd = path.join(base, "elsewhere");
  mkdirSync(path.join(cwd, "empty"), { recursive: true });
  writeFileSync(path.join(cwd, "file"), "mine");
  symlinkSync("nowhere", path.join(cwd, "dangling"));
  symlinkSync(path.join(root, "build"), path.join(cwd, "linked"));
  const out = (name: string) =>
    json(["sentinels", "--root", "../content", "--out", name], cwd);
  // The name of the default folder is refused also while there is none.
  rmSync(path.join(root, "handout"), { recursive: true, force: true });
  for (const name of ["../content/handout", "../content/Handout"]) {
    expect(codes(await out(name)), name).toEqual(["handout/folder"]);
  }
  mkdirSync(path.join(root, "handout", "done"), { recursive: true });
  symlinkSync(path.join(root, "handout", "done"), path.join(cwd, "earlier"));
  for (const [name, code] of [
    ["empty", "handout/exists"],
    ["file", "handout/exists"],
    ["dangling", "handout/exists"],
    ["missing/new", "handout/folder"],
    ["linked/new", "handout/folder"],
    ["../content/documents/physics/new", "handout/folder"],
    ["../content/handout/done/new", "handout/folder"],
    ["earlier/new", "handout/folder"],
  ] as const) {
    const refused = await out(name);
    expect([refused.code, refused.handout, codes(refused)], name).toEqual([
      1,
      null,
      [code],
    ]);
  }
  expect(await out("new")).toMatchObject({
    code: 0,
    handout: "new",
    files: [{ file: "new/sentinels.pdf" }],
  });
  expect(await out("../content/handout/named")).toMatchObject({ code: 0 });
  expect(handouts()).toEqual(["done", "named"]);
  expect(readdirSync(path.join(root, "handout", "done"))).toEqual([]);
  expect(readdirSync(cwd).sort()).toEqual([
    "dangling",
    "earlier",
    "empty",
    "file",
    "linked",
    "new",
  ]);
  expect(readdirSync(path.join(cwd, "empty"))).toEqual([]);
  expect(readdirSync(path.join(cwd, "new"))).toEqual(["sentinels.pdf"]);
});

it("refuses teacher variants and a missing slug as invalid usage", async () => {
  for (const args of [
    [],
    ["sentinels", "--variant", "solution"],
    ["sentinels", "--variant", "write", "--variant", "key"],
  ]) {
    const { code, stdout } = await run([
      "handout",
      ...args,
      "--format",
      "json",
    ]);
    expect([code, stdout], args.join(" ")).toEqual([2, ""]);
  }
});

it("creates nothing when a variant fails, the root is wrong or another command builds", async () => {
  const before = handouts();
  const release = lockBuild(root);
  try {
    expect(codes(await json(["sentinels"]))).toEqual(["build/busy"]);
  } finally {
    release();
  }
  expect(codes(await json(["sentinels", "--root", ".."]))).toEqual([
    "config/not-found",
  ]);
  expect(codes(await json(["unknown"]))).toEqual(["config/unknown-slug"]);

  // One of the two variants is over its budget; the other one builds.
  const file = path.join(root, "documents/physics/sentinels/document.yaml");
  const source = readFileSync(file, "utf8");
  writeFileSync(file, `${source}max_pages: { write: 1, compact: 9 }\n`);
  try {
    const failed = await json([
      "sentinels",
      "--variant",
      "write",
      "--variant",
      "compact",
      "--png",
    ]);
    expect([failed.code, failed.handout, failed.files, codes(failed)]).toEqual([
      1,
      null,
      [],
      ["layout/page-budget"],
    ]);
    // The compact pages were drawn, but without a handout none are claimed.
    expect(failed.previews).toEqual([]);
    expect(
      existsSync(path.join(root, "build/sentinels/sentinels-key.pdf")),
    ).toBe(true);
  } finally {
    writeFileSync(file, source);
  }
  expect(handouts()).toEqual(before);
});
