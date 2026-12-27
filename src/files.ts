/** File system questions that several modules ask. */
import { createHash } from "node:crypto";
import { createReadStream, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";

/** Whether `file` exists and is a regular file (or a link to one), not a directory. */
export const isFile = (file: string): boolean =>
  statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

/**
 * Whether the file `target` lies outside the directory `root`: by its path, or, for a file that exists, by where its
 * symbolic links lead, since a reader follows them.
 */
export function liesOutside(root: string, target: string): boolean {
  if (isOutside(root, target)) return true;
  return isFile(target) && isOutside(realpathSync(root), realpathSync(target));
}

/** Whether the path `target` lies outside the directory `root`, without following links. */
function isOutside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return (
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  );
}

/** The SHA-256 of `file`, in hex. */
export async function sha256(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}
