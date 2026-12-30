/**
 * Hands a project command to the installed version named by its pin (docs/specs/install.md, I-12).
 * The selected version validates the arguments because supported options can vary between releases.
 */
import {
  accessSync,
  constants,
  lstatSync,
  readdirSync,
  readFileSync,
} from "node:fs";
import path from "node:path";
import type { ParseArgsOptionsConfig } from "node:util";

import { findRoot } from "../config/discover.ts";
import { otherPin, type PinnedVersion } from "../config/load.ts";
import { SheetsmithError } from "../errors.ts";
import {
  checkFiles,
  FILE_LIST,
  installLine,
  versionsDir,
} from "../installed.ts";
import { refuseToolFolder } from "../new/create.ts";
import { toolVersion } from "../version.ts";
import { stopForHelp } from "./usage.ts";

/** They run before the copy can report damage itself. An empty or cut-off one can end with success. */
const ENTRY_FILES = ["bin/sheetsmith", "bin/sheetsmith.mjs"] as const;

/**
 * Replaces this process when a project needs another version. The arguments, standard streams, working
 * directory and process ID stay the same.
 *
 * @param argv the command's name and its arguments
 * @param options the command's own options, so that no value is taken for `--root` or `--help`
 * @returns an error for the command to report in its own format, or undefined to run the command here
 * @throws {HelpRequest} for `--help`, even if the pinned version is missing
 */
export async function startPinned(
  argv: readonly string[],
  options: ParseArgsOptionsConfig,
  cwd: string = process.cwd(),
): Promise<SheetsmithError | undefined> {
  if (versionsDir === undefined) return undefined;
  const { root } = stopForHelp(argv.slice(1), options);
  // `--root` without a folder is a usage error of the command.
  if (root !== undefined && (typeof root !== "string" || root === "")) {
    return undefined;
  }
  const pin = pinFrom(cwd, root, argv[0] === "new");
  if (pin === undefined) return undefined;

  // A version has no slash, so this is always a direct neighbour.
  const copy = path.join(versionsDir, pin.version);
  const problem =
    (await problemOf(copy, pin.version)) ??
    start(path.join(copy, "bin", "sheetsmith"), argv);
  // `install.sh` also switches the command, hence two lines.
  return new SheetsmithError(
    "config/tool-version",
    `this content repository pins sheetsmith ${pin.version}, ${problem}`,
    `Nothing was built or changed. Paste both lines into a terminal, in this order. The first installs or repairs sheetsmith ${pin.version}. The second makes ${toolVersion} the default.\n` +
      `${installLine(pin.version)}\n${installLine(toolVersion)}`,
    pin.location,
  );
}

/** Without a content root there is no pin: `new` creates a root, and every other command reports it. */
function pinFrom(
  cwd: string,
  root: string | undefined,
  creating: boolean,
): PinnedVersion | undefined {
  let project: string;
  try {
    project = findRoot(cwd, root);
  } catch (error) {
    if (error instanceof SheetsmithError) return undefined;
    throw error;
  }
  const pin = otherPin(project);
  // The other version can protect only its own installation folder.
  if (creating && pin !== undefined) refuseToolFolder(project);
  return pin;
}

/** Returns only if the system refuses. The launcher drops NODE_OPTIONS and the like. */
function start(launcher: string, argv: readonly string[]): string {
  try {
    // The first argument is the program's own name.
    process.execve?.(launcher, [launcher, ...argv]);
    return "which this system cannot start";
  } catch (error) {
    const { code = "unknown error" } = error as NodeJS.ErrnoException;
    return `which the system does not start (${code})`;
  }
}

async function problemOf(
  copy: string,
  version: string,
): Promise<string | undefined> {
  // Compare names directly. A pin can be longer than a path allows, and macOS usually ignores case in paths.
  try {
    if (!readdirSync(path.dirname(copy)).includes(version)) {
      return "which is not installed";
    }
  } catch {
    return "but the folder of installed versions cannot be read";
  }
  return (await canStart(copy, version))
    ? undefined
    : `whose installed copy is damaged: ${copy}`;
}

/**
 * Whether `copy` is a folder of `install.sh` with this version and its programs. Links do not count, as they can lead to
 * a foreign program. Node is too large to hash on every start. The copy itself reports damage to its other files.
 */
async function canStart(copy: string, version: string): Promise<boolean> {
  try {
    if (!lstatSync(copy).isDirectory()) return false;
    for (const dir of ["bin", "runtime"]) {
      if (!lstatSync(path.join(copy, dir)).isDirectory()) return false;
    }
    for (const name of [FILE_LIST, "package.json", ...ENTRY_FILES]) {
      if (!lstatSync(path.join(copy, name)).isFile()) return false;
    }
    for (const name of ["bin/sheetsmith", "runtime/node"]) {
      const program = path.join(copy, name);
      const info = lstatSync(program);
      if (!info.isFile() || info.size === 0) return false;
      accessSync(program, constants.X_OK);
    }
    const { damaged } = await checkFiles(ENTRY_FILES, copy);
    if (damaged.length > 0) return false;
    const manifest = JSON.parse(
      readFileSync(path.join(copy, "package.json"), "utf8"),
    ) as { readonly version?: unknown } | null;
    return manifest?.version === version;
  } catch {
    // Missing, unreadable or no JSON.
    return false;
  }
}
