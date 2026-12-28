/**
 * The pinned Typst runner (E-09), adapted from knotum Site's `packages/print-kit/bin/typst.mjs`.
 *
 * Sheetsmith runs only the Typst release pinned in `toolchain.json`, never a Typst on the `PATH`. On first use the
 * release tarball for this platform is downloaded over https into the tool's `.cache/` (gitignored); its SHA-256 is
 * checked against the pin before anything is extracted, and a tarball already in the cache is checked the same way.
 * The extracted binary carries a stamp of the tarball hash it came from, so a changed pin is never served by an old
 * binary; an install whose binary or stamp is missing is extracted again. After that, no command needs the network
 * for Typst, and Typst itself runs without it: a package missing from `vendor/` fails instead of being downloaded.
 * An installed copy (docs/specs/install.md) has the extracted binary in the same place and never downloads it.
 *
 * Dependency-free: Node and `tar` with xz support. Pin, cache and `fetch` can be injected, so tests run on a
 * temporary pin and cache without network.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import {
  chmod,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import { checkFiles, isInstalled, REPAIR_COPY } from "../installed.ts";
import { toolDir, toolPaths } from "../paths.ts";
import { ensureDownload, type Fetch } from "./download.ts";
import {
  pinnedRelease,
  RunnerError,
  targetTriple,
  type Release,
} from "./toolchain.ts";

/** Where the pin and the cache are, and how to download; every field defaults to the tool's own. */
export interface RunnerOptions {
  readonly toolchain?: string;
  readonly cacheDir?: string;
  readonly platform?: string;
  readonly arch?: string;
  readonly fetch?: Fetch;
}

/**
 * How `ensureTypst` got the binary: it was `installed` already (no work at all), it was extracted from a verified
 * `tarball` in the cache, or the tarball was first `downloaded`.
 */
export type InstallOrigin = "installed" | "tarball" | "downloaded";

export interface TypstInstall {
  readonly version: string;
  readonly target: string;
  /** The verified binary; run it only through `runTypst`. */
  readonly binary: string;
  /** The cache directory of this version: the tarball and the extracted binary. */
  readonly versionDir: string;
  /** The URL the tarball comes from (downloaded only when it is not in the cache). */
  readonly url: string;
  readonly origin: InstallOrigin;
}

/** The tarball hash an extracted binary came from; written last, so a half-extracted binary is never used. */
const STAMP = "tarball.sha256";

/** Where the pinned Typst lies in the cache, whether or not it is there. */
export interface TypstPlace extends Release {
  readonly versionDir: string;
  readonly tarball: string;
  /** The extracted release: the binary, its licence and its stamp. */
  readonly installDir: string;
}

/** The pinned Typst of this (or the given) platform and its place in the cache. */
export function typstPlace(options: RunnerOptions = {}): TypstPlace {
  const release = pinnedRelease(
    options.toolchain ?? toolPaths.toolchain,
    "typst",
    targetTriple(options.platform, options.arch),
  );
  const { version, target } = release;
  const versionDir = path.join(
    options.cacheDir ?? toolPaths.cache,
    `typst-${version}`,
  );
  return {
    ...release,
    versionDir,
    tarball: path.join(versionDir, `typst-${target}.tar.xz`),
    installDir: path.join(versionDir, target),
  };
}

/**
 * Makes sure that the verified release tarball of `place` is in the cache.
 *
 * @returns whether it was there or had to be downloaded
 */
export const ensureTypstTarball = (
  place: TypstPlace,
  fetch?: Fetch,
): Promise<"cached" | "downloaded"> =>
  ensureDownload(place, place.tarball, {
    name: "Typst",
    command: "`sheetsmith setup`",
    fetch,
  });

/**
 * Returns the pinned, verified Typst binary. A checkout downloads and extracts it first when its cache does not hold
 * it. An installed copy came with it and never downloads.
 */
export async function ensureTypst(
  options: RunnerOptions = {},
): Promise<TypstInstall> {
  const place = typstPlace(options);
  const { version, target, url, versionDir, tarball, installDir } = place;
  const binary = path.join(installDir, "typst");
  const install = (origin: InstallOrigin): TypstInstall => ({
    version,
    target,
    binary,
    versionDir,
    url,
    origin,
  });

  if (isInstalled) {
    // Once per run: a build starts Typst many times.
    intact ??= requireIntact(binary);
    await intact;
    return install("installed");
  }
  if (await isComplete(installDir, place.sha256)) return install("installed");
  const source = await ensureTypstTarball(place, options.fetch);
  await extractTypst(tarball, target, installDir, place.sha256);
  return install(source === "cached" ? "tarball" : "downloaded");
}

let intact: Promise<void> | undefined;

/**
 * Compares the Typst of an installed copy with the copy's list of files. A cut-off file could otherwise even run: the
 * system hands an empty one to the shell, which ends with success. The list says nothing about the right to execute.
 */
async function requireIntact(binary: string): Promise<void> {
  const name = path.relative(toolDir, binary).split(path.sep).join("/");
  const { damaged } = await checkFiles([name]);
  if (damaged.length === 0 && (statSync(binary).mode & 0o111) !== 0) return;
  throw new RunnerError(
    "runner/checksum",
    `${binary} is missing, damaged or not executable`,
    REPAIR_COPY,
  );
}

/** A signal ended Typst before it finished, such as Ctrl-C, which a terminal sends to it as well. */
export class TypstKilledError extends RunnerError {
  signal: NodeJS.Signals | null = null;
}

/** What one Typst run printed and how it ended. A non-zero exit code is a result, not an exception. */
export interface TypstResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface TypstRunOptions extends RunnerOptions {
  /** The working directory of the Typst process; relative paths in `args` resolve against it. */
  readonly cwd?: string;
}

/**
 * Runs the pinned Typst with `args` and captures its output. The rendering slices build `args` (root, package
 * paths, fonts, inputs); this function only guarantees which binary runs and with which environment.
 */
export async function runTypst(
  args: readonly string[],
  options: TypstRunOptions = {},
): Promise<TypstResult> {
  const { binary, versionDir } = await ensureTypst(options);
  const execError = (message: string, ErrorType = RunnerError) =>
    new ErrorType(
      "runner/exec",
      message,
      // The Typst of an installed copy was just found intact, so another copy of it would fail in the same way.
      isInstalled
        ? "The file is complete, but this computer did not run it to the end. Close other programs to free memory, and check that programs may run from this folder."
        : `Delete ${versionDir} and run \`sheetsmith setup\` again; it downloads, verifies and extracts the pinned Typst anew.`,
    );
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd: options.cwd,
      env: typstEnvironment(process.env),
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
    child.on("error", (error) => {
      reject(execError(`cannot run ${binary}: ${error.message}`));
    });
    child.on("close", (code, signal) => {
      if (code === null) {
        const message = `${binary} was stopped by signal ${String(signal)}`;
        reject(Object.assign(execError(message, TypstKilledError), { signal }));
        return;
      }
      resolve({
        exitCode: code,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
      });
    });
  });
}

/**
 * A proxy that nothing listens on. Typst's only network access is downloading a `@preview` package missing from the
 * package cache; routed here, it fails at once with Typst's own error and writes nothing (E-09: after setup, no
 * command makes a network request, and packages come only from `vendor/`).
 */
const NO_NETWORK = "http://127.0.0.1:9";

/** The proxy variables Typst's HTTP client reads, in both spellings. */
const PROXY_VARIABLES = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"].flatMap(
  (name) => [name, name.toLowerCase()],
);

/** Every spelling of these is dropped from the caller's environment; only `PROXY_VARIABLES` are set again. */
const NETWORK_VARIABLES = new Set([
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
]);

/**
 * The environment for Typst: the caller's, without the variables Typst reads in place of its flags
 * (`TYPST_FONT_PATHS`, `TYPST_PACKAGE_PATH`, `SOURCE_DATE_EPOCH`, …), and with every proxy pointing at
 * `NO_NETWORK`. Only the arguments Sheetsmith passes decide fonts, packages and timestamps, so a user's shell cannot
 * change the bytes of a build, and a package that is not vendored fails instead of being downloaded.
 */
function typstEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  const kept = Object.entries(env).filter(
    (entry): entry is [string, string] =>
      entry[1] !== undefined &&
      !entry[0].startsWith("TYPST_") &&
      entry[0] !== "SOURCE_DATE_EPOCH" &&
      !NETWORK_VARIABLES.has(entry[0].toUpperCase()),
  );
  const proxies = PROXY_VARIABLES.map((name): [string, string] => [
    name,
    NO_NETWORK,
  ]);
  return Object.fromEntries([...kept, ...proxies]);
}

/** An install is complete when its binary exists and its stamp names the pinned tarball. */
async function isComplete(
  installDir: string,
  expected: string,
): Promise<boolean> {
  return (
    existsSync(path.join(installDir, "typst")) &&
    (await readStamp(installDir)) === expected
  );
}

async function readStamp(installDir: string): Promise<string | undefined> {
  try {
    return (await readFile(path.join(installDir, STAMP), "utf8")).trim();
  } catch {
    return undefined;
  }
}

/**
 * Extracts the verified tarball into a temporary directory and moves the result into place in one rename, so a
 * second runner started at the same time sees either nothing or a complete binary.
 */
export async function extractTypst(
  tarball: string,
  target: string,
  installDir: string,
  expected: string,
): Promise<void> {
  const scratch = path.join(
    path.dirname(installDir),
    `.extract-${randomUUID()}`,
  );
  await mkdir(scratch, { recursive: true });
  try {
    const result = spawnSync("tar", ["-xJf", tarball, "-C", scratch], {
      encoding: "utf8",
    });
    if (result.error !== undefined || result.status !== 0) {
      throw new RunnerError(
        "runner/extract",
        `tar could not extract ${tarball}: ${result.error?.message ?? result.stderr.trim()}`,
        "The runner needs tar with xz support (Debian: apt-get install xz-utils).",
      );
    }
    const extracted = path.join(scratch, `typst-${target}`);
    if (!existsSync(path.join(extracted, "typst"))) {
      throw new RunnerError(
        "runner/extract",
        `${tarball} holds no typst-${target}/typst`,
        "The pinned release changed its layout; the runner needs an update.",
      );
    }
    await chmod(path.join(extracted, "typst"), 0o755);
    await writeFile(path.join(extracted, STAMP), `${expected}\n`);

    // Rename first and never remove a matching install: another runner may have moved its copy into place since
    // this one checked, and may be running that binary. Renaming onto a non-empty directory fails.
    try {
      await rename(extracted, installDir);
    } catch {
      // Another runner moved its copy into place first; it came from the same verified tarball.
      if (await isComplete(installDir, expected)) return;
      // A stale install from an older pin, or a damaged one (no binary, no stamp): replace it.
      await rm(installDir, { recursive: true, force: true });
      try {
        await rename(extracted, installDir);
      } catch (retryError) {
        if (!(await isComplete(installDir, expected))) throw retryError;
      }
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
