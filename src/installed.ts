/**
 * The installed copy (docs/specs/install.md): the tool unpacked from a release archive, with its own Node and Typst.
 * The list of files at the top of the archive marks it, as a checkout has none. It runs the same source as a checkout
 * and differs only where it asks here. Only `update` uses the network. Repairs run `install.sh` again.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { isFile, sha256 } from "./files.ts";
import { toolDir } from "./paths.ts";
import { toolVersion } from "./version.ts";

/** Every other file of the archive with its SHA-256, in the format that `sha256sum -c` and `shasum -a 256 -c` read. */
export const FILE_LIST = "files.sha256";

/** Whether this is an installed copy and not a checkout. */
export const isInstalled = existsSync(path.join(toolDir, FILE_LIST));

/**
 * The folder with all installed versions, or undefined in a checkout and in an unpacked archive. `install.sh` names
 * a copy `<version>`. An archive unpacks to `sheetsmith-<version>`. The parent can have any name, as the launcher
 * resolves links and `$XDG_DATA_HOME/sheetsmith` can be one.
 */
export const versionsDir =
  isInstalled && path.basename(toolDir) === toolVersion
    ? path.dirname(toolDir)
    : undefined;

/** The command that installs or repairs exactly `version`, indented to stand alone on its line in a hint. */
export const installLine = (version: string): string =>
  `    curl -fsSL https://github.com/knotum/sheetsmith/releases/download/v${version}/install.sh | sh`;

/**
 * What to do in an installed copy when a file of the tool is missing or damaged. The user once pasted one command and
 * never saw `install.sh`, so this is a command too, alone on its line. It names this version, as the newest one would
 * be installed beside this copy. `src/bundle/launcher.sh` and `bin/sheetsmith.mjs` say the same without
 * this file.
 */
export const REPAIR_COPY =
  "To repair Sheetsmith, paste this line into a terminal. Your worksheets stay as they are.\n" +
  installLine(toolVersion);

/** What to do when a file of the tool is missing or damaged: `checkout` tells it to someone who runs a checkout. */
export const repairHint = (checkout: string): string =>
  isInstalled ? REPAIR_COPY : checkout;

/** The files of the copy in `dir`: path below it, with `/`, to SHA-256. */
function listedFiles(dir: string): Map<string, string> {
  const lines = readFileSync(path.join(dir, FILE_LIST), "utf8").split("\n");
  return new Map(
    lines
      .filter((line) => line !== "")
      .map((line) => [line.slice(66), line.slice(0, 64)]),
  );
}

/**
 * Compares this copy, or only its files `names`, with the list. `dir` can be the folder of another version.
 *
 * @returns how many files it read, and those that are missing, changed or not in the list
 */
export async function checkFiles(
  names?: readonly string[],
  dir: string = toolDir,
): Promise<{ readonly count: number; readonly damaged: readonly string[] }> {
  const listed = listedFiles(dir);
  const checked = names ?? [...listed.keys()];
  const damaged: string[] = [];
  for (const name of checked) {
    const file = path.join(dir, name);
    if (!isFile(file) || (await sha256(file)) !== listed.get(name)) {
      damaged.push(name);
    }
  }
  return { count: checked.length, damaged };
}
