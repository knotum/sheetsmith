/**
 * The pinned Typst runner (E-09), adapted from knotum Site's `packages/print-kit/bin/typst.mjs`.
 *
 * Sheetsmith runs only the Typst release pinned in `toolchain.json`, never a Typst on the `PATH`. On first use the
 * release tarball for this platform is downloaded over https into the tool's `.cache/` (gitignored); its SHA-256 is
 * checked against the pin before anything is extracted, and a tarball already in the cache is checked the same way.
 * The extracted binary carries a stamp of the tarball hash it came from, so a changed pin is never served by an old
 * binary; an install whose binary or stamp is missing is extracted again. After that, no command needs the network
 * for Typst, and Typst itself runs without it: a package missing from `vendor/` fails instead of being downloaded.
 *
 * Dependency-free: Node and `tar` with xz support. Pin, cache and `fetch` can be injected, so tests run on a
 * temporary pin and cache without network.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import {
  chmod,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";

import { toolPaths } from "../paths.ts";
import { readToolchain, RunnerError, targetTriple } from "./toolchain.ts";

/** The part of the Fetch API the download uses; tests pass a stub. */
export type Fetch = (url: string) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  /** The final URL after redirects; it must still be https. */
  readonly url: string;
  readonly body:
    ReadableStream<Uint8Array> | globalThis.ReadableStream<Uint8Array> | null;
}>;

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

/**
 * Returns the pinned, verified Typst binary, downloading and extracting it first when the cache does not hold it.
 */
export async function ensureTypst(
  options: RunnerOptions = {},
): Promise<TypstInstall> {
  const toolchain = options.toolchain ?? toolPaths.toolchain;
  const cacheDir = options.cacheDir ?? toolPaths.cache;
  const pin = readToolchain(toolchain);
  const target = targetTriple(options.platform, options.arch);
  const expected = pin.sha256[target];
  if (expected === undefined) {
    throw new RunnerError(
      "runner/toolchain",
      `${toolchain} pins no SHA-256 for ${target}`,
      "Add the SHA-256 of the release asset for this platform to toolchain.json.",
    );
  }

  const versionDir = path.join(cacheDir, `typst-${pin.version}`);
  const installDir = path.join(versionDir, target);
  const url = pin.url
    .replaceAll("{version}", pin.version)
    .replaceAll("{target}", target);
  const install = (origin: InstallOrigin): TypstInstall => ({
    version: pin.version,
    target,
    binary: path.join(installDir, "typst"),
    versionDir,
    url,
    origin,
  });

  if (await isComplete(installDir, expected)) return install("installed");

  await mkdir(versionDir, { recursive: true });
  const tarball = path.join(versionDir, `typst-${target}.tar.xz`);
  let origin: InstallOrigin = "tarball";
  if (existsSync(tarball)) {
    const actual = await sha256(tarball);
    if (actual !== expected) {
      throw mismatch(
        tarball,
        expected,
        actual,
        `If the pin is right, delete ${versionDir} and run \`sheetsmith setup\` again.`,
      );
    }
  } else {
    await download(url, tarball, expected, options.fetch ?? globalThis.fetch);
    origin = "downloaded";
  }
  await extract(tarball, target, installDir, expected);
  return install(origin);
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
      `Delete ${versionDir} and run \`sheetsmith setup\` again; it downloads, verifies and extracts the pinned Typst anew.`,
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

async function sha256(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

function mismatch(
  source: string,
  expected: string,
  actual: string,
  hint: string,
): RunnerError {
  return new RunnerError(
    "runner/checksum",
    [
      `SHA-256 mismatch for ${source}`,
      `  pinned  ${expected} (toolchain.json)`,
      `  actual  ${actual}`,
      "The runner never runs an unverified Typst.",
    ].join("\n"),
    hint,
  );
}

/** Downloads `url` to a temporary file and moves it to `file` only when its SHA-256 equals `expected`. */
async function download(
  url: string,
  file: string,
  expected: string,
  fetchImpl: Fetch,
): Promise<void> {
  const failed = (message: string) =>
    new RunnerError(
      "runner/download",
      message,
      "Check the network connection and run `sheetsmith setup` again; after setup, no command needs the network.",
    );

  let response: Awaited<ReturnType<Fetch>>;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    const { message, cause } = error as Error & { cause?: Error };
    throw failed(
      `cannot download Typst from ${url}: ${cause?.message ?? message}`,
    );
  }
  if (!response.ok || response.body === null) {
    throw failed(`downloading ${url} failed with HTTP ${response.status}`);
  }
  if (!response.url.startsWith("https://")) {
    throw failed(`${url} redirected to ${response.url}, which is not https`);
  }

  const partial = `${file}.${randomUUID()}.part`;
  const hash = createHash("sha256");
  try {
    await pipeline(
      Readable.fromWeb(response.body as ReadableStream<Uint8Array>),
      async function* (chunks: AsyncIterable<Buffer>) {
        for await (const chunk of chunks) {
          hash.update(chunk);
          yield chunk;
        }
      },
      createWriteStream(partial),
    );
    const actual = hash.digest("hex");
    if (actual !== expected) {
      throw mismatch(
        url,
        expected,
        actual,
        "The download does not match the pin, and nothing was cached. Never change the pin to make it match.",
      );
    }
    await rename(partial, file);
  } finally {
    await rm(partial, { force: true });
  }
}

/**
 * Extracts the verified tarball into a temporary directory and moves the result into place in one rename, so a
 * second runner started at the same time sees either nothing or a complete binary.
 */
async function extract(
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
