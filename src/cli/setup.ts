/**
 * `sheetsmith setup`: downloads, verifies and caches the pinned Typst (E-09), then runs it once and reports the
 * version it prints. Says whether it used the cache, so a second run visibly makes no download.
 */
import path from "node:path";

import { ensureTypst, runTypst, type InstallOrigin } from "../render/typst.ts";
import { RunnerError } from "../render/toolchain.ts";

const HOW: Readonly<Record<InstallOrigin, string>> = {
  installed: "found in the cache, nothing downloaded",
  tarball:
    "verified the cached tarball against toolchain.json and extracted it, nothing downloaded",
  downloaded: "downloaded, verified against toolchain.json and extracted",
};

/** @returns the process exit code */
export async function setup(): Promise<number> {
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

  // The binary itself must report the pinned version: a pin whose version and hashes disagree stops here.
  const { exitCode, stdout, stderr } = await runTypst(["--version"]);
  const reported = stdout.trim();
  if (exitCode !== 0 || !reported.startsWith(`typst ${install.version} `)) {
    throw new RunnerError(
      "runner/toolchain",
      `the cached Typst reports "${reported || stderr.trim()}", but toolchain.json pins ${install.version}`,
      `Delete ${where} and run \`sheetsmith setup\` again; if it persists, the pin's version and hashes disagree.`,
    );
  }
  process.stdout.write(`  typst --version: ${reported}\n`);
  return 0;
}
