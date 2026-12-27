/**
 * `sheetsmith setup`: downloads, verifies and caches the pinned Typst (E-09), then runs it once and reports the
 * version it prints. Says whether it used the cache, so a second run visibly makes no download. An installed copy has
 * nothing to set up: there it compares every file with the copy's list instead, and downloads nothing.
 */
import path from "node:path";

import { checkFiles, isInstalled, REPAIR_COPY } from "../installed.ts";
import { toolDir } from "../paths.ts";
import { ensureTypst, runTypst, type InstallOrigin } from "../render/typst.ts";
import { RunnerError } from "../render/toolchain.ts";
import { toolVersion } from "../version.ts";

const HOW: Readonly<Record<InstallOrigin, string>> = {
  installed: "found in the cache, nothing downloaded",
  tarball:
    "verified the cached tarball against toolchain.json and extracted it, nothing downloaded",
  downloaded: "downloaded, verified against toolchain.json and extracted",
};

/** @returns the process exit code */
export async function setup(): Promise<number> {
  if (isInstalled) return confirmCopy();
  const install = await ensureTypst();
  // Relative when the cache is below the working directory (running from the tool's own checkout), else absolute:
  // from a content repository, a relative path would climb out through a chain of `..`.
  const relative = path.relative(process.cwd(), install.versionDir);
  const where =
    relative === "" || relative.startsWith("..") || path.isAbsolute(relative)
      ? install.versionDir
      : relative;
  process.stdout.write(
    `Typst ${install.version} (${install.target}): ${HOW[install.origin]}.\n` +
      `  cache: ${where}\n`,
  );
  if (install.origin === "downloaded") {
    process.stdout.write(`  from:  ${install.url}\n`);
  }

  const reported = await reportedVersion(
    install.version,
    `Delete ${where} and run \`sheetsmith setup\` again; if it persists, the pin's version and hashes disagree.`,
  );
  process.stdout.write(`  typst --version: ${reported}\n`);
  return 0;
}

/** What `setup` does in an installed copy. */
async function confirmCopy(): Promise<number> {
  const { count, damaged } = await checkFiles();
  if (damaged.length > 0) {
    throw new RunnerError(
      "runner/checksum",
      [
        `files of the copy in ${toolDir} are missing or damaged:`,
        ...damaged.slice(0, 5).map((name) => `  ${name}`),
        ...(damaged.length > 5 ? [`  and ${damaged.length - 5} more`] : []),
      ].join("\n"),
      REPAIR_COPY,
    );
  }
  const { version } = await ensureTypst();
  const reported = await reportedVersion(version, REPAIR_COPY);
  process.stdout.write(
    `Sheetsmith ${toolVersion} is complete: all ${count} files are in place, nothing downloaded.\n` +
      `  typst --version: ${reported}\n`,
  );
  return 0;
}

/** Runs Typst, which must report the pinned `version`: a pin whose version and hashes disagree stops here. */
async function reportedVersion(version: string, hint: string): Promise<string> {
  const { exitCode, stdout, stderr } = await runTypst(["--version"]);
  const reported = stdout.trim();
  if (exitCode !== 0 || !reported.startsWith(`typst ${version} `)) {
    throw new RunnerError(
      "runner/toolchain",
      `the cached Typst reports "${reported || stderr.trim()}", but toolchain.json pins ${version}`,
      hint,
    );
  }
  return reported;
}
