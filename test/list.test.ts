/**
 * Contract (docs/specs/list.md): `sheetsmith list` finds worksheets by their metadata, prints no other content, names
 * what it could not search whatever the query, and leaves the content root as it was, also during a build.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { list } from "../src/cli/list.ts";
import { toolDir } from "../src/paths.ts";
import { toolVersion } from "../src/version.ts";

let dir: string;
let stdout: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-list-"));
  stdout = "";
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    stdout += String(text);
    return true;
  });
  write(
    "sheets/sheetsmith.config.yaml",
    `tool: ${toolVersion}\nlang: de\nsubjects:\n  maths: { en: Maths, de: Mathematik }\n  physics: { en: Physics, de: Physik }\n`,
  );
  cpSync(
    path.join(toolDir, "fixtures/content/documents/maths/lineare-funktionen"),
    path.join(dir, "sheets/documents/maths/lineare-funktionen"),
    { recursive: true },
  );
  write("sheets/documents/physics/pendel/document.yaml", PENDULUM);
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

function write(name: string, text: string): void {
  const file = path.join(dir, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

const PENDULUM = `schema: 1
kind: worksheet
title: Das Federpendel
subject: physics
level: uni
topic: Schwingungen
unit: Mechanik
tags: [Übung]
authors: [SECRET]
params: { g: { value: SECRET } }
meta: { note: SECRET }
lead: SECRET
given: [{ label: SECRET, value: SECRET }]
items:
  - part: { id: a, prompt: SECRET, solution: SECRET, result: SECRET }
`;

/** Runs the command in the folder above the content root. */
function run(...args: string[]) {
  stdout = "";
  const status = list([...args, "--root", "sheets", "--format", "json"], dir);
  const json = JSON.parse(stdout) as {
    documents: { slug: string; file: string }[];
    skipped: string[];
    errors: { code: string; file: string }[];
  };
  return { status, json, slugs: json.documents.map(({ slug }) => slug) };
}

const both = ["lineare-funktionen", "pendel"];

it.each([
  { query: [], slugs: both },
  { query: ["Mathematik linear"], slugs: ["lineare-funktionen"] },
  { query: ["TARIF", "maths"], slugs: ["lineare-funktionen"] },
  { query: ["u\u0308bung mechanik"], slugs: ["pendel"] },
  { query: ["de"], slugs: both },
  { query: ["pe"], slugs: [] },
  { query: ["linear physik"], slugs: [] },
  { query: [".*"], slugs: [] },
  { query: ["SECRET"], slugs: [] },
])("$query finds $slugs", ({ query, slugs }) => {
  expect(run(...query)).toMatchObject({ status: 0, slugs });
});

it("prints the listed metadata and nothing else of a worksheet", () => {
  expect(run("pendel").json.documents).toEqual([
    {
      slug: "pendel",
      subject: "physics",
      subject_name: "Physik",
      title: "Das Federpendel",
      topic: "Schwingungen",
      unit: "Mechanik",
      level: "uni",
      lang: "de",
      duration: null,
      tags: ["Übung"],
      file: "sheets/documents/physics/pendel/document.yaml",
    },
  ]);
  stdout = "";
  expect(list(["tarif", "--root", "sheets"], dir)).toBe(0);
  expect(stdout).toBe(
    [
      "lineare-funktionen  Fahrräder mieten: Welcher Tarif passt?",
      "  Mathematik · years 8-9 · de · 45 min · Lineare Funktionen",
      "  sheets/documents/maths/lineare-funktionen/document.yaml",
      '1 of 2 worksheets matched "tarif".',
      "",
    ].join("\n"),
  );
});

it.each([
  { root: "tutor's $(x) sheets", start: "'tutor'\\''s $(x) sheets", end: "'" },
  { root: "-sheets", start: "./-sheets", end: "" },
  { root: "-my sheets", start: "'./-my sheets", end: "'" },
])("quotes paths in $root, but not in JSON", ({ root, start, end }) => {
  renameSync(path.join(dir, "sheets"), path.join(dir, root));
  const file = "documents/physics/pendel/document.yaml";
  expect(list(["pendel", `--root=${root}`], dir)).toBe(0);
  expect(stdout.split("\n")[2]).toBe(`  ${start}/${file}${end}`);
  stdout = "";
  expect(list(["pendel", `--root=${root}`, "--format=json"], dir)).toBe(0);
  expect(JSON.parse(stdout)).toMatchObject({
    root,
    documents: [{ file: `${root}/${file}` }],
  });
});

it("names what it cannot search,without quoting it, and changes nothing during a build", () => {
  const documents = "sheets/documents";
  // `check` quotes this result in its message and its hint.
  write(
    `${documents}/maths/broken/document.yaml`,
    PENDULUM.replace("result: SECRET", "result: 3.14159"),
  );
  write(`${documents}/maths/misnamed/document.yml`, PENDULUM);
  mkdirSync(path.join(dir, documents, "maths/draft"));
  write(`${documents}/physics/lineare-funktionen/document.yaml`, PENDULUM);
  write("sheets/build/.sheetsmith-lock/holder", "");
  const tree = () =>
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .map((entry) => {
        const file = path.join(entry.parentPath, entry.name);
        return `${file} ${entry.isFile() ? readFileSync(file, "utf8") : ""}`;
      })
      .sort();
  const before = tree();

  const { status, slugs, json } = run("tarif");
  expect({ status, slugs }).toEqual({
    status: 1,
    slugs: ["lineare-funktionen"],
  });
  expect(json.skipped.toSorted()).toEqual([
    `${documents}/maths/broken/document.yaml`,
    `${documents}/maths/draft`,
    `${documents}/maths/misnamed/document.yml`,
  ]);
  expect(json.errors.map(({ code, file }) => `${code} ${file}`)).toEqual([
    `config/missing-document ${documents}/maths/draft`,
    `config/missing-document ${documents}/maths/misnamed/document.yml`,
    `config/duplicate-slug ${documents}/physics/lineare-funktionen/document.yaml`,
    `list/invalid-document ${documents}/maths/broken/document.yaml`,
  ]);
  expect(stdout).not.toMatch(/SECRET|3\.14/);
  expect(tree()).toEqual(before);
});
