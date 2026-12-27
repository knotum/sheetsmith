/**
 * Which suffixes have been used in one worksheet's private build folder. A partial build can
 * leave other variants in place, but an old solution must never stay at a new student path.
 */
import { randomUUID } from "node:crypto";
import {
  lstatSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { z } from "zod";

import { suffix, type Config } from "../config/schema.ts";
import { SheetsmithError } from "../errors.ts";
import { variant, variants, type Variant } from "../schema/shared.ts";

export const OUTPUT_NAMES = "suffixes.json";
const names = z.partialRecord(variant, suffix).refine((entries) => {
  const folded = Object.values(entries).map((value) => value.toLowerCase());
  return new Set(folded).size === folded.length;
});
const record = (entries: z.infer<typeof names>) =>
  JSON.stringify(entries) + "\n";

/** Report a locked PDF or an inaccessible folder in the same form as other build failures. */
export function updateOutputFiles(slug: string, update: () => void): void {
  try {
    update();
  } catch (error) {
    if (error instanceof SheetsmithError) throw error;
    const { code, path: file } = error as NodeJS.ErrnoException;
    if (typeof code !== "string") throw error;
    const blocked = file === undefined ? "" : ` at ${path.basename(file)}`;
    throw new SheetsmithError(
      "build/output-names",
      `cannot update the output files in build/${slug}/ (${code}${blocked})`,
      "Check permissions and whether a folder is in the way. Close any open PDFs and rebuild all variants. Earlier files may be out of date.",
    );
  }
}

/** Match only numbered previews of this literal name, including any dots in the suffix. */
export const previewOf = (name: string, file: string): boolean =>
  file.startsWith(name) && /^-\d+\.png$/.test(file.slice(name.length));

/** Without a valid record we cannot tell which earlier files belong to which variant. */
function previous(file: string): z.infer<typeof names> {
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return {};
  const source = readFileSync(file, "utf8");
  try {
    const entries = names.safeParse(JSON.parse(source)).data;
    // Only the format we write. Parsing alone silently discards duplicate keys.
    return entries && record(entries) === source ? entries : {};
  } catch (error) {
    if (error instanceof SyntaxError) return {};
    throw error;
  }
}

/**
 * Under the build lock, before any variant starts writing. Retire only old names of renamed
 * variants. Even two unselected variants can exchange names. Keep the others across partial builds.
 */
export function prepareOutputs(
  dir: string,
  slug: string,
  suffixes: Config["suffixes"],
  selected: readonly Variant[],
): void {
  const file = path.join(dir, OUTPUT_NAMES);
  const last = previous(file);
  const known: z.infer<typeof names> = {};
  const retired: string[] = [];
  for (const role of variants) {
    const old = last[role];
    if (old !== undefined && old !== suffixes[role]) {
      retired.push(slug + old);
    }
    if (selected.includes(role) || old === suffixes[role]) {
      known[role] = suffixes[role];
    }
  }
  if (retired.length > 0) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const { name } = entry;
      if (
        retired.some((old) => name === old + ".pdf" || previewOf(old, name))
      ) {
        rmSync(path.join(dir, name));
      }
    }
  }

  // Record the names before rendering so even an interrupted build can be cleaned up.
  const partial = `${file}.${randomUUID()}.part`;
  writeFileSync(partial, record(known), { flag: "wx" });
  try {
    renameSync(partial, file);
  } finally {
    rmSync(partial, { force: true });
  }
}
