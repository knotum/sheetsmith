/**
 * Contract (docs/specs/authoring.md, N-21 and N-22): a folder without a `document.yaml` fails the whole content root
 * and its own slug, but is only a note for another slug. A slug used twice fails every check.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { build } from "../src/cli/build.ts";
import { check } from "../src/cli/check.ts";
import { toolDir } from "../src/paths.ts";
import { sourceSnapshot } from "../src/sources.ts";

let root: string;
let stdout: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "sheetsmith-draft-"));
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    stdout += String(text);
    return true;
  });
  const content = path.join(toolDir, "fixtures/content");
  for (const part of ["sheetsmith.config.yaml", "documents/physics/ramp"]) {
    cpSync(path.join(content, part), path.join(root, part), {
      recursive: true,
    });
  }
  mkdirSync(path.join(root, "documents/mathe/fit-probe"), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function run(...args: string[]) {
  stdout = "";
  const status = check([...args, "--format", "json"], root);
  const json = JSON.parse(stdout) as Record<
    "errors" | "notes",
    { code: string; file: string | null }[]
  >;
  const list = (key: "errors" | "notes") =>
    json[key].map(({ code, file }) => `${code} ${file}`);
  return { status, errors: list("errors"), notes: list("notes") };
}

const draft = "config/missing-document documents/mathe/fit-probe";

it("a failed cleanup keeps the worksheet and its original diagnostic in the build report", async () => {
  const file = path.join(root, "documents/physics/ramp/document.yaml");
  writeFileSync(file, "title: [\n");
  mkdirSync(path.join(root, "build/ramp/pages.json"), { recursive: true });
  stdout = "";
  const args = ["ramp", "--variant", "compact", "--format", "json"];
  expect(await build(args, root)).toBe(1);
  expect(JSON.parse(stdout)).toMatchObject({
    root: ".",
    documents: [
      { slug: "ramp", variants: [{ variant: "compact", pdf: null }] },
    ],
    errors: [{ code: "yaml/syntax" }, { code: "build/output-names" }],
  });
});

it("a failed check or build reports skipped cleanup once for a linked build folder", async () => {
  const saved = path.join(root, "saved");
  mkdirSync(saved);
  symlinkSync(saved, path.join(root, "build"), "dir");
  rmSync(path.join(root, "documents/mathe/fit-probe"), { recursive: true });
  expect(run("ramp")).toEqual({ status: 0, errors: [], notes: [] });
  const earlier = path.join(saved, "ramp");
  writeFileSync(path.join(earlier, "ramp.pdf"), "old");
  writeFileSync(
    path.join(root, "documents/physics/ramp/document.yaml"),
    "title: [\n",
  );

  const error = {
    errors: [{ code: "yaml/syntax" }],
    notes: [{ code: "build/cleanup-skipped", file: null }],
  };
  stdout = "";
  expect(check(["ramp", "--format", "json"], root)).toBe(1);
  expect(JSON.parse(stdout)).toMatchObject({
    ...error,
    documents: [{ slug: "ramp", ir: null }],
  });
  stdout = "";
  expect(
    await build(["ramp", "--variant", "write", "--format", "json"], root),
  ).toBe(1);
  expect(JSON.parse(stdout)).toMatchObject({
    ...error,
    documents: [
      { slug: "ramp", variants: [{ variant: "write", pdf: null, pngs: [] }] },
    ],
  });
  expect(readdirSync(earlier).sort()).toEqual(["ir.json", "ramp.pdf"]);
});

it("a missing document clears its IR on check and its old outputs on build", async () => {
  expect(run("ramp").status).toBe(0);
  const built = path.join(root, "build/ramp");
  const folder = path.join(root, "documents/physics/ramp");
  renameSync(
    path.join(folder, "document.yaml"),
    path.join(folder, "document.yml"),
  );
  const files = ["pages.json", "ramp-1.png", "ramp.pdf"];
  for (const file of files) writeFileSync(path.join(built, file), "old");
  expect(run("ramp").status).toBe(1);
  expect.soft(readdirSync(built).sort()).toEqual(files);
  writeFileSync(
    path.join(built, "ir.student.json"),
    JSON.stringify({ ir: 1, form: "student", slug: "ramp" }),
  );
  const other = path.join(root, "build/fit-probe");
  mkdirSync(other);
  writeFileSync(path.join(other, "notes.pdf"), "unrelated");
  expect(await build([], root)).toBe(1);
  expect(readdirSync(built)).toEqual([]);
  expect(readdirSync(other)).toEqual(["notes.pdf"]);
});

it.each(["theme.json", "Theme-Assets", "_packages"])(
  "a worksheet named %s leaves old shared inputs intact",
  async (slug) => {
    const folder = path.join(root, "documents/physics", slug);
    const buildDir = path.join(root, "build");
    const dir = path.join(buildDir, slug);
    mkdirSync(folder);
    mkdirSync(buildDir);
    const asset = slug === "theme.json" ? slug : path.join(slug, "logo.png");
    if (slug !== "theme.json") mkdirSync(dir);
    writeFileSync(path.join(buildDir, asset), "old");
    const file = path.join(folder, "document.yaml");
    writeFileSync(file, "title: [\n");
    expect(await build([slug], root)).toBe(1);
    expect(readFileSync(path.join(buildDir, asset), "utf8")).toBe("old");

    cpSync(path.join(root, "documents/physics/ramp/document.yaml"), file);
    expect(run(slug).status).toBe(0);
    const saved = readdirSync(buildDir).filter((name) =>
      name.startsWith(".sheetsmith-legacy-"),
    );
    expect(
      saved.map((dir) => readFileSync(path.join(buildDir, dir, asset), "utf8")),
    ).toEqual(["old"]);
    expect(existsSync(path.join(dir, "ir.json"))).toBe(true);
  },
);

it("an earlier worksheet with a different case keeps its mixed folder", () => {
  const slug = "theme-assets";
  renameSync(
    path.join(root, "documents/physics/ramp"),
    path.join(root, "documents/physics", slug),
  );
  const folder = path.join(root, "build", slug);
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    path.join(folder, "ir.student.json"),
    JSON.stringify({ ir: 1, form: "student", slug: "Theme-Assets" }),
  );
  writeFileSync(path.join(folder, "ir.json"), "old asset");
  expect(run(slug).errors).toEqual(["build/output-names null"]);
  expect(readFileSync(path.join(folder, "ir.json"), "utf8")).toBe("old asset");
});

it("a differently named draft, a misplaced file alone and an unknown name keep earlier output", async () => {
  expect(run("ramp").status).toBe(0);
  const ir = path.join(root, "build/ramp/ir.json");
  expect(run("fit-probe").status).toBe(1);
  mkdirSync(path.join(root, "documents/mathe/Ramp"));
  expect(await build(["Ramp"], root)).toBe(1);
  renameSync(
    path.join(root, "documents/physics/ramp"),
    path.join(root, "away"),
  );
  await expect(build(["ramp"], root)).rejects.toMatchObject({
    code: "config/unknown-slug",
  });
  writeFileSync(path.join(root, "documents/ramp.yaml"), "");
  expect(run("ramp").status).toBe(1);
  expect(existsSync(ir)).toBe(true);
});

it("an empty folder with the watched name counts until removed, ignoring editor files", () => {
  const snapshot = sourceSnapshot(root, "ramp");
  const initial = snapshot();
  const folder = path.join(root, "documents/mathe/ramp");
  mkdirSync(folder);
  const blocked = snapshot();
  writeFileSync(path.join(folder, "document.yaml~"), "");
  expect(snapshot()).toBe(blocked);
  rmSync(folder, { recursive: true });
  expect(snapshot()).not.toBe(blocked);
  expect(snapshot()).toBe(initial);
});

it("a draft folder fails the whole root and its own slug, and is a note with its hint for another", () => {
  const failed = { status: 1, errors: [draft], notes: [] };
  expect(run()).toEqual(failed);
  expect(run("fit-probe")).toEqual(failed);
  expect(run("ramp")).toEqual({ status: 0, errors: [], notes: [draft] });
  expect(run("unknown").errors).toEqual(["config/unknown-slug null"]);

  stdout = "";
  expect(check(["ramp"], root)).toBe(0);
  expect(stdout).toMatch(
    /^note: documents\/mathe\/fit-probe:1:1 config\/missing-document .+\n {2}hint: .+\nChecked 1 document/,
  );
});

it.each([
  { file: "mathe/ramp/document.yml", slug: "ramp" },
  { file: "mathe/ramp.yaml", slug: "ramp" },
  { file: "sums/document.yaml", slug: "sums" },
])("a misplaced $file stays an error for $slug", ({ file, slug }) => {
  const target = path.join(root, "documents", file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, "");
  expect(run(slug)).toEqual({
    status: 1,
    errors: [`config/missing-document documents/${file}`],
    notes: [draft],
  });
});

it("a slug used twice fails a check of any slug", () => {
  const physics = path.join(root, "documents/physics");
  cpSync(path.join(physics, "ramp"), path.join(physics, "other"), {
    recursive: true,
  });
  cpSync(path.join(physics, "ramp"), path.join(root, "documents/sport/ramp"), {
    recursive: true,
  });
  const duplicate = "config/duplicate-slug documents/sport/ramp/document.yaml";
  expect(run("other")).toEqual({
    status: 1,
    errors: [duplicate],
    notes: [draft],
  });
  expect(run("ramp")).toMatchObject({ status: 1, notes: [draft] });
  expect(run("ramp").errors).toContain(duplicate);
});
