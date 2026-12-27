/**
 * The revision stamp (spec: _Revision stamp_): the short hash and committer date of the last commit that touched
 * the document's folder, with `+` when the folder has uncommitted changes, so a printed sheet says which state of
 * its source it shows. A folder that no commit has touched yet is uncommitted as a whole: it gets the stamp of
 * `HEAD` with `+`. Outside a git work tree (or in one without any commit) the stamp comes from `SHEETSMITH_REVISION`
 * and `SHEETSMITH_DATE` when both are set, as a platform that builds from an export sets them; otherwise there is
 * no stamp.
 *
 * The stamp's date is also the PDF's creation date (`--creation-timestamp`, midnight UTC of that day), and 0
 * without a stamp, so a build never reads the clock and the same commit gives the same bytes.
 */
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

import { SheetsmithError } from "../errors.ts";

export interface Revision {
  /** The short commit hash, with `+` for uncommitted changes; or `SHEETSMITH_REVISION`. */
  readonly revision: string;
  /** `YYYY-MM-DD`. */
  readonly date: string;
  /** Seconds since 1970 at midnight UTC of `date`, for `--creation-timestamp`. */
  readonly timestamp: number;
}

/** Seconds since 1970 at midnight UTC of the calendar date `date` (`YYYY-MM-DD`); undefined for any other text. */
function midnight(date: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const time = Date.parse(`${date}T00:00:00Z`);
  // Date.parse rolls 2026-02-30 over into March: only a date that formats back to itself exists.
  if (
    Number.isNaN(time) ||
    new Date(time).toISOString().slice(0, 10) !== date
  ) {
    return undefined;
  }
  return time / 1000;
}

/**
 * The stamp of the document folder `folder`, if it has one.
 *
 * @throws {SheetsmithError} `render/revision` when only one of the two variables is set, or the date is malformed
 */
export function revisionOf(
  folder: string,
  env: NodeJS.ProcessEnv = process.env,
): Revision | undefined {
  const fromGit = gitRevision(folder);
  if (fromGit !== undefined) return fromGit;

  const revision = env.SHEETSMITH_REVISION ?? "";
  const date = env.SHEETSMITH_DATE ?? "";
  if (revision === "" && date === "") return undefined;
  const timestamp = midnight(date);
  if (revision === "" || timestamp === undefined) {
    throw new SheetsmithError(
      "render/revision",
      `the revision stamp needs SHEETSMITH_REVISION and SHEETSMITH_DATE (YYYY-MM-DD), but got "${revision}" and "${date}"`,
      "Outside a git work tree, set both variables, such as SHEETSMITH_REVISION=1a2b3c4 SHEETSMITH_DATE=2026-01-31 (a date that exists), or neither for no stamp.",
    );
  }
  return { revision, date, timestamp };
}

/**
 * Whether `folder` or a folder above it holds `.git`: a folder, or the file of a linked work tree or a submodule. Like
 * git, it looks from where the folder really is, with links followed.
 */
function isBelowGit(folder: string): boolean {
  if (!existsSync(folder)) return false;
  let dir = realpathSync(folder);
  while (!existsSync(path.join(dir, ".git"))) {
    const parent = path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
  return true;
}

function gitRevision(folder: string): Revision | undefined {
  // Elsewhere git would find nothing. On a Mac without the developer tools, starting it can open a dialog.
  if (!isBelowGit(folder)) return undefined;
  const git = (...args: string[]) =>
    spawnSync("git", ["-C", folder, ...args], { encoding: "utf8" });
  const last = (...paths: string[]) => {
    // Someone who signs commits can have `log.showSignature` set, which prints lines before the format.
    const log = git(
      "log",
      "-1",
      "--no-show-signature",
      "--format=%h %cs",
      "--",
      ...paths,
    );
    // Not a work tree, no commit at all, or no git: no stamp from git.
    if (log.error !== undefined || log.status !== 0) return undefined;
    const [hash = "", date = ""] = log.stdout.trim().split(" ");
    const timestamp = midnight(date);
    return hash === "" || timestamp === undefined
      ? undefined
      : { hash, date, timestamp };
  };
  const folderCommit = last(".");
  // No commit has touched the folder yet: it is uncommitted as a whole, on top of HEAD.
  const commit = folderCommit ?? last();
  if (commit === undefined) return undefined;
  const dirty =
    folderCommit === undefined ||
    git("status", "--porcelain", "--", ".").stdout.trim() !== "";
  return {
    revision: dirty ? `${commit.hash}+` : commit.hash,
    date: commit.date,
    timestamp: commit.timestamp,
  };
}
