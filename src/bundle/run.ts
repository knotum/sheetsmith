/**
 * `just bundle [system]`: builds the archive that `install.sh` installs (docs/specs/install.md), for one system (this
 * one by default) or for `all` four, into `build/archives/`, with their checksums in `SHA256SUMS`. It downloads the
 * pinned Node and Typst into `.cache/` first. The same commit gives the same bytes.
 */
import { randomUUID } from "node:crypto";
import {
  createWriteStream,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

import { formatDiagnostic } from "../cli/report.ts";
import { SheetsmithError } from "../errors.ts";
import { sha256 } from "../files.ts";
import { toolDir } from "../paths.ts";
import { SYSTEMS } from "../render/toolchain.ts";
import { toolVersion } from "../version.ts";
import {
  commitDate,
  fileList,
  hasUncommittedChanges,
  launcher,
  runtimePackages,
  runtimes,
  toolFiles,
} from "./contents.ts";
import { tar } from "./tar.ts";

const [asked = "", ...rest] = process.argv.slice(2);
const system = asked === "" ? `${process.platform}-${process.arch}` : asked;
const systems = system === "all" ? SYSTEMS : [system];

if (rest.length > 0 || !systems.every((name) => SYSTEMS.includes(name))) {
  process.stderr.write(
    `Usage: just bundle [${SYSTEMS.join("|")}|all]\nThere is no archive for ${[system, ...rest].join(" ")}.\n`,
  );
  process.exitCode = 2;
} else {
  try {
    await bundle(systems);
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    process.stderr.write(formatDiagnostic(error, process.cwd()));
    process.exitCode = 1;
  }
}

async function bundle(systems: readonly string[]): Promise<void> {
  const folder = path.join(toolDir, "build", "archives");
  mkdirSync(folder, { recursive: true });
  const mtime = commitDate();
  const shared = [launcher(), ...toolFiles(), ...runtimePackages()];
  const sums: string[] = [];
  for (const system of systems) {
    const files = [...shared, ...(await runtimes(system))].sort((a, b) =>
      a.name < b.name ? -1 : 1,
    );
    const top = `sheetsmith-${toolVersion}`;
    const inFolder = [fileList(files), ...files].map((file) => ({
      ...file,
      name: `${top}/${file.name}`,
    }));
    const name = `${top}-${system}.tar.gz`;
    const archive = path.join(folder, name);
    // Its own name for each run, as two at a time would write into the same file.
    const partial = `${archive}.${randomUUID()}.part`;
    try {
      await pipeline(
        Readable.from(tar(inFolder, mtime), { objectMode: false }),
        createGzip({ level: 9 }),
        createWriteStream(partial),
      );
      renameSync(partial, archive);
    } finally {
      rmSync(partial, { force: true });
    }
    sums.push(`${await sha256(archive)}  ${name}\n`);
    process.stdout.write(`${path.relative(process.cwd(), archive)}\n`);
  }
  // Only the archives of this run, so an older one beside them is never vouched for.
  writeFileSync(path.join(folder, "SHA256SUMS"), sums.join(""));
  if (hasUncommittedChanges()) {
    process.stdout.write(
      "note: the archive holds changes that are not committed. Never publish it.\n",
    );
  }
}
