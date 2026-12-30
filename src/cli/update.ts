/**
 * `sheetsmith update` (docs/specs/install.md): the only command of an installed copy that uses the network, and only
 * when asked. The copy's own `install.sh` does the work, so an update downloads, checks, locks and stops as an
 * installation does. Nothing that it reads about the newest release is run.
 */
import path from "node:path";

import { SheetsmithError } from "../errors.ts";
import {
  checkFiles,
  FILE_LIST,
  isInstalled,
  REPAIR_COPY,
} from "../installed.ts";
import { toolDir } from "../paths.ts";
import { RunnerError } from "../render/toolchain.ts";
import { parseCommandLine, UsageError } from "./usage.ts";

const INSTALLER = "install.sh";

/**
 * Replaces this process with the installer, so signals and the exit status are the installer's.
 *
 * @throws {SheetsmithError} `update/checkout`, `runner/checksum`
 */
export async function update(args: readonly string[]): Promise<number> {
  const { values, positionals } = parseCommandLine(args, {
    check: { type: "boolean" },
  });
  if (positionals.length > 0) {
    throw new UsageError(`unexpected argument "${positionals[0] ?? ""}"`);
  }
  if (!isInstalled) {
    throw new SheetsmithError(
      "update/checkout",
      "this Sheetsmith runs from a checkout, which `update` does not change",
      "Update the checkout with git. `sheetsmith update` is for a copy that install.sh installed.",
    );
  }
  const script = path.join(toolDir, INSTALLER);
  // A script that is cut off does nothing and still ends with success.
  if (!(await isIntact())) {
    throw new RunnerError(
      "runner/checksum",
      `cannot verify ${script}: it or ${FILE_LIST} is missing, damaged or unreadable`,
      REPAIR_COPY,
    );
  }
  if (process.execve === undefined) {
    throw new Error("this system cannot replace a process");
  }
  return process.execve("/bin/sh", [
    "sh",
    script,
    values.check === true ? "--check-update" : "--update",
  ]);
}

/** Whether the installer matches the list. If the system refuses to read either file, it does not count as intact. */
async function isIntact(): Promise<boolean> {
  try {
    return (await checkFiles([INSTALLER])).damaged.length === 0;
  } catch (error) {
    // Only errors of the system have an errno. Node's own ERR_* codes are bugs and keep their stack.
    if (typeof (error as NodeJS.ErrnoException).errno !== "number") throw error;
    return false;
  }
}
