/**
 * `sheetsmith upgrade [--root <dir>] [--dry-run]` moves the project's `tool` pin to the running version.
 * Changing only the version's characters preserves comments, quotes and layout. The command works offline,
 * refuses downgrades and leaves worksheets and `build/` alone.
 * Success (0) includes an already current pin. A failed upgrade (1) or usage error (2) leaves the config intact.
 */
import { randomUUID } from "node:crypto";
import {
  accessSync,
  closeSync,
  constants,
  fchmodSync,
  fchownSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { findRoot } from "../config/discover.ts";
import { CONFIG_FILE, pinIn, type Pin } from "../config/load.ts";
import { configSchema } from "../config/schema.ts";
import { SheetsmithError } from "../errors.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { compareVersions, toolVersion } from "../version.ts";
import { loadYamlFile } from "../yaml/load.ts";
import { invocation, rootFlag } from "./new.ts";
import { displayPath, formatDiagnostic, visible } from "./report.ts";
import { parseCommandLine, UsageError } from "./usage.ts";

/** The version and the exact text that was validated, without a byte order mark. */
interface ProjectPin extends Pin {
  readonly source: string;
}

/** @returns the process exit code */
export function upgrade(
  args: readonly string[],
  cwd: string = process.cwd(),
): number {
  const { root, dryRun } = parseUpgradeArgs(args);
  let pin: Validated<ProjectPin>;
  try {
    pin = readProjectPin(findRoot(cwd, root, regularConfig));
    if (pin.ok && pin.value.version !== toolVersion && !dryRun)
      writePin(pin.value);
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    pin = { ok: false, diagnostics: [error] };
  }
  if (!pin.ok) {
    process.stdout.write(
      `${pin.diagnostics.map((diagnostic) => formatDiagnostic(diagnostic, cwd)).join("")}Nothing was changed.\n`,
    );
    return 1;
  }

  const { version, location } = pin.value;
  const config = visible(displayPath(cwd, location.file));
  const command = (name: string) =>
    visible(`  ${invocation(cwd)} ${name}${rootFlag(root)}\n`);
  if (version === toolVersion) {
    process.stdout.write(
      `${config} already pins sheetsmith ${toolVersion}. Nothing was changed.\n`,
    );
  } else if (dryRun) {
    process.stdout.write(
      `Would change tool in ${config} from ${version} to ${toolVersion}. Nothing was changed.\n\nStop any running watch and copy build/ first. Then run this command to apply the change.\n${command("upgrade")}`,
    );
  } else {
    process.stdout.write(
      [
        `Changed tool in ${config} from ${version} to ${toolVersion}.\n`,
        "\nBuilding replaces the PDFs in build/. To compare the pages, copy that folder first.\n",
        "\nNext, check and rebuild every worksheet, then look at the pages.\n",
        command("check"),
        command("build --png"),
        "\nExisting handouts keep their old PDFs.\n",
      ].join(""),
    );
  }
  return 0;
}

/** Reads the config as `loadConfig` does, but accepts a pin of another version. */
function readProjectPin(root: string): Validated<ProjectPin> {
  const loaded = loadYamlFile(path.join(root, CONFIG_FILE));
  if (!loaded.ok) return loaded;
  const { yaml } = loaded;
  // A later version can have keys that this one would tell the user to delete.
  const pin = pinIn(yaml);
  if (pin !== undefined && compareVersions(pin.version, toolVersion) > 0) {
    const { version, location } = pin;
    throw new SheetsmithError(
      "upgrade/newer-pin",
      `this content repository pins sheetsmith ${version}, which is newer than this sheetsmith ${toolVersion}`,
      `Update Sheetsmith to ${version} or later instead.`,
      location,
    );
  }
  const config = validate(configSchema, yaml, "config");
  if (!config.ok) return config;
  if (pin === undefined) throw new Error("a valid config has no tool scalar");
  return { ok: true, value: { ...pin, source: yaml.source } };
}

/** Only an absent entry allows the search to continue. Never open a pipe or follow a broken or shared link. */
function regularConfig(file: string): boolean {
  const location = { file, line: 1, column: 1 };
  let entry;
  try {
    entry = lstatSync(file, { throwIfNoEntry: false });
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOTDIR") return false;
    if (code === undefined) throw error;
    throw new SheetsmithError(
      "yaml/unreadable",
      `cannot check ${CONFIG_FILE} (${code})`,
      "Check the folder's permissions or select a project with --root <folder>.",
      location,
    );
  }
  if (entry === undefined) return false;
  if (entry.isSymbolicLink()) {
    throw new SheetsmithError(
      "upgrade/linked-config",
      `${CONFIG_FILE} is a symbolic link, and other content repositories may share its target`,
      "Run the command in the folder that holds the file itself, or replace the link with a copy of the file.",
      location,
    );
  }
  if (!entry.isFile()) {
    throw new SheetsmithError(
      "yaml/unreadable",
      `${CONFIG_FILE} is not a regular file`,
      "Replace it with a regular file or select a project with --root <folder>.",
      location,
    );
  }
  return true;
}

/**
 * Replaces the config in one step, so that it is always either the old or the new one.
 *
 * @throws {SheetsmithError} `upgrade/write-failed` when the file system refuses it or the config has just changed
 */
function writePin({ version, source, offset, location }: ProjectPin): void {
  const { file } = location;
  const partial = `${file}.${randomUUID()}.part`;
  let created = false;
  const failed = (reason: string) =>
    new SheetsmithError(
      "upgrade/write-failed",
      `cannot update ${CONFIG_FILE} (${reason})`,
      "Check that you can write to the file and its folder and that no other program is changing it, then run the command again.",
      location,
    );
  try {
    // Renaming would replace a write-protected file too.
    accessSync(file, constants.W_OK);
    const original = statSync(file);
    const current = readFileSync(file, "utf8");
    // The loader drops a byte order mark, but the file keeps it.
    const mark = current.startsWith("\uFEFF") ? "\uFEFF" : "";
    if (current !== mark + source) throw failed("it has just changed");
    if (!source.startsWith(version, offset))
      throw failed("cannot locate the version");
    const before = source.slice(0, offset);
    const after = source.slice(offset + version.length);
    const handle = openSync(partial, "wx", 0o600);
    created = true;
    try {
      writeFileSync(handle, mark + before + toolVersion + after);
      // In a shared folder, the new file can start with a different group or mode.
      const { uid, gid } = fstatSync(handle);
      if (uid !== original.uid || gid !== original.gid) {
        try {
          fchownSync(handle, original.uid, original.gid);
        } catch {
          throw new SheetsmithError(
            "upgrade/write-failed",
            `cannot keep the owner and group of ${CONFIG_FILE}`,
            "Ask the file's owner to run the upgrade with access to the file's group.",
            location,
          );
        }
      }
      fchmodSync(handle, original.mode & 0o777);
      fsyncSync(handle);
    } finally {
      closeSync(handle);
    }
    const latest = lstatSync(file);
    if (
      !latest.isFile() ||
      latest.ino !== original.ino ||
      latest.ctimeMs !== original.ctimeMs ||
      readFileSync(file, "utf8") !== current
    ) {
      throw failed("it has just changed");
    }
    renameSync(partial, file);
    created = false;
  } catch (error) {
    if (error instanceof SheetsmithError) throw error;
    const { code } = error as NodeJS.ErrnoException;
    if (typeof code !== "string") throw error;
    throw failed(code);
  } finally {
    if (created) rmSync(partial, { force: true });
  }
}

function parseUpgradeArgs(args: readonly string[]) {
  const { positionals, values } = parseCommandLine(args, {
    root: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  });
  const [extra] = positionals;
  if (extra !== undefined) {
    throw new UsageError(`unexpected argument "${extra}"`);
  }
  return { root: values.root, dryRun: values["dry-run"] };
}
