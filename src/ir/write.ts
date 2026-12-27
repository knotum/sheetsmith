/**
 * Where the IR goes (spec: _Render pipeline_, step 1): `build/<slug>/ir.json` in the content root. Typst cannot read
 * outside its `--root`, so everything a render reads lies in the content root's `build/`, which a content
 * repository never commits (E-13).
 */
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { SheetsmithError } from "../errors.ts";
import { updateOutputFiles } from "../render/outputs.ts";
import type { Ir } from "./schema.ts";

/** The build directory of the document `slug` in the content root `root`. */
export const buildDir = (root: string, slug: string): string =>
  path.join(root, "build", slug);

const irFile = (root: string, slug: string): string =>
  path.join(buildDir(root, slug), "ir.json");

/** Older builds used these names even on file systems that ignore case. */
export const legacySharedName = (slug: string): boolean =>
  ["_packages", "theme-assets", "theme.json"].includes(slug.toLowerCase());

/** Older folders could hold authentic worksheet IRs and arbitrary theme assets together. */
const MARKER = ".sheetsmith-worksheet-v1";

export function worksheetMarker(
  dir: string,
  slug: string,
): "absent" | "match" | "blocked" {
  const file = path.join(dir, MARKER);
  const entry = lstatSync(file, { throwIfNoEntry: false });
  if (!entry) return "absent";
  return entry.isFile() && readFileSync(file, "utf8") === slug
    ? "match"
    : "blocked";
}

/**
 * A check writes the full IR. A build also stages the student IR, which survives
 * a failed check. The slug is exact even where Ramp and ramp open the same folder.
 */
export function irOwner(
  dir: string,
  form: "full" | "student",
): string | undefined {
  const file = path.join(dir, form === "full" ? "ir.json" : "ir.student.json");
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return undefined;
  const source = readFileSync(file, "utf8");
  try {
    const ir = JSON.parse(source) as {
      ir: number;
      form: string;
      slug: unknown;
    } | null;
    if (ir?.ir === 1 && ir.form === form && typeof ir.slug === "string") {
      return ir.slug;
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return undefined;
}

/** Move an old shared path as a whole before the first write, even if it includes a worksheet. */
function prepareFolder(root: string, slug: string): void {
  const dir = buildDir(root, slug);
  const old = lstatSync(dir, { throwIfNoEntry: false });
  const blocked = () =>
    new SheetsmithError(
      "build/output-names",
      `cannot safely write the worksheet in build/${slug}/`,
      "Check for links, unrelated files or a worksheet name that differs only in case. Keep earlier output in a separate private folder before rebuilding.",
    );
  if (old?.isSymbolicLink()) throw blocked();
  if (!legacySharedName(slug)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  if (old?.isDirectory()) {
    const marker = worksheetMarker(dir, slug);
    const files = readdirSync(dir, { withFileTypes: true });
    const owners = [irOwner(dir, "full"), irOwner(dir, "student")];
    if (
      marker === "blocked" ||
      files.some((file) => file.isSymbolicLink()) ||
      owners.some((owner) => owner !== undefined && owner !== slug)
    )
      throw blocked();
    if (marker === "match") return;
  }
  if (old) {
    const backup = mkdtempSync(path.join(root, "build", ".sheetsmith-legacy-"));
    renameSync(dir, path.join(backup, slug));
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, MARKER), slug, { flag: "wx" });
}

/** Writes the IR as indented JSON with a final line feed; the same IR always gives the same bytes. @returns the file */
export function writeIr(root: string, ir: Ir): string {
  const file = irFile(root, ir.slug);
  updateOutputFiles(ir.slug, () => {
    prepareFolder(root, ir.slug);
    writeFileSync(file, `${JSON.stringify(ir, null, 2)}\n`);
  });
  return file;
}

/** Removes the IR of the document `slug`, if one was written before, so no stale IR outlives a failed check. */
export function removeIr(root: string, slug: string): void {
  rmSync(irFile(root, slug), { force: true });
}
