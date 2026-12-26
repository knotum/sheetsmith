/**
 * Contract (docs/specs/authoring.md, N-21 and N-22): a folder without a `document.yaml` fails the whole content root
 * and its own slug, but is only a note for another slug. A slug used twice fails every check.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { check } from "../src/cli/check.ts";
import { toolDir } from "../src/paths.ts";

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
