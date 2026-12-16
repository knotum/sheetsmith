/**
 * Where the IR goes (spec: _Render pipeline_, step 1): `build/<slug>/ir.json` in the content root. Typst cannot read
 * outside its `--root`, so everything a render reads lies in the content root's `build/`, which a content
 * repository never commits (E-13).
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Ir } from "./schema.ts";

/** The build directory of the document `slug` in the content root `root`. */
export const buildDir = (root: string, slug: string): string =>
  path.join(root, "build", slug);

const irFile = (root: string, slug: string): string =>
  path.join(buildDir(root, slug), "ir.json");

/** Writes the IR as indented JSON with a final line feed; the same IR always gives the same bytes. @returns the file */
export function writeIr(root: string, ir: Ir): string {
  mkdirSync(buildDir(root, ir.slug), { recursive: true });
  const file = irFile(root, ir.slug);
  writeFileSync(file, `${JSON.stringify(ir, null, 2)}\n`);
  return file;
}

/** Removes the IR of the document `slug`, if one was written before, so no stale IR outlives a failed check. */
export function removeIr(root: string, slug: string): void {
  rmSync(irFile(root, slug), { force: true });
}
