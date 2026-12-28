/**
 * What the tests of a finished archive (`*.archive.test.ts`) share: the archive that `just bundle-test <archive>`
 * names, a release folder for `install.sh --from`, and a `PATH` without Node, `curl` and `wget`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { toolDir } from "../src/paths.ts";

export const archive = path.resolve(
  toolDir,
  process.env.SHEETSMITH_ARCHIVE ?? "",
);
/** The version and the system in the name of the archive. */
export const [, version = "", system = ""] =
  /^sheetsmith-(.+?)-((?:linux|darwin)-\w+)\.tar\.gz$/.exec(
    path.basename(archive),
  ) ?? [];
export const thisSystem = `${process.platform}-${process.arch}`;

export function requireArchive(): void {
  if (version === "") {
    throw new Error("name an archive: just bundle-test <archive>");
  }
}

/** What bash reads in a new terminal, and so where `install.sh` puts the `PATH` line. */
export const PROFILE =
  process.platform === "darwin" ? ".bash_profile" : ".bashrc";

/** The programs of the system that `install.sh` may use, without those that download. */
// prettier-ignore
export const TOOLS = [
  "cat", "find", "getconf", "grep", "gzip", "id", "ldd", "ln", "mkdir", "mv", "readlink", "rm", "rmdir", "sed",
  "sha256sum", "shasum", "sysctl", "tar", "uname",
];

export const findTool = (name: string): string | undefined =>
  ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]
    .map((bin) => path.join(bin, name))
    .find((file) => existsSync(file));

/** Fills the empty folder `bin` with scripts that start the programs `names` of the system, as far as it has them. */
export function linkTools(bin: string, names: readonly string[]): string {
  for (const name of names) {
    const file = findTool(name);
    if (file === undefined) continue;
    writeFileSync(path.join(bin, name), `#!/bin/sh\nexec ${file} "$@"\n`, {
      mode: 0o755,
    });
  }
  return bin;
}

/** Makes the empty folder `release` one for `install.sh --from`, with the finished archive and its `SHA256SUMS`. */
export function linkRelease(release: string): string {
  const name = path.basename(archive);
  symlinkSync(archive, path.join(release, name));
  const { stdout } = spawnSync(
    findTool("shasum") ?? "",
    ["-a", "256", archive],
    { encoding: "utf8" },
  );
  const line = `${stdout.slice(0, 64)}  ${name}\n`;
  writeFileSync(path.join(release, "SHA256SUMS"), line);
  return release;
}
