/**
 * Downloads of pinned releases: Typst (`typst.ts`), and the Node that the archives ship (`src/bundle/`). A file reaches
 * its place in the cache only when its SHA-256 equals the pin, and one that is there already is checked on every use.
 */
import { createHash, randomUUID } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";

import { sha256 } from "../files.ts";
import { RunnerError, type Release } from "./toolchain.ts";

/** The part of the Fetch API the download uses; tests pass a stub. */
export type Fetch = (url: string) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  /** The final URL after redirects; it must still be https. */
  readonly url: string;
  readonly body:
    ReadableStream<Uint8Array> | globalThis.ReadableStream<Uint8Array> | null;
}>;

interface DownloadOptions {
  /** What is downloaded, for the messages. */
  readonly name: string;
  /** The command to run again after a failure. */
  readonly command: string;
  readonly fetch?: Fetch | undefined;
}

/**
 * Makes sure that `file` holds the pinned `release`, downloading it when it is not there.
 *
 * @throws {RunnerError} `runner/checksum` when the file or the download does not match the pin, `runner/download`
 */
export async function ensureDownload(
  release: Release,
  file: string,
  options: DownloadOptions,
): Promise<"cached" | "downloaded"> {
  await mkdir(path.dirname(file), { recursive: true });
  if (!existsSync(file)) {
    await download(release, file, options);
    return "downloaded";
  }
  const actual = await sha256(file);
  if (actual !== release.sha256) {
    throw mismatch(
      file,
      release.sha256,
      actual,
      options.name,
      `If the pin is right, delete ${path.dirname(file)} and run ${options.command} again.`,
    );
  }
  return "cached";
}

function mismatch(
  source: string,
  expected: string,
  actual: string,
  name: string,
  hint: string,
): RunnerError {
  return new RunnerError(
    "runner/checksum",
    [
      `SHA-256 mismatch for ${source}`,
      `  pinned  ${expected} (toolchain.json)`,
      `  actual  ${actual}`,
      `Sheetsmith never uses an unverified ${name}.`,
    ].join("\n"),
    hint,
  );
}

/** What went wrong in a request: fetch puts it into the cause. */
function reason(error: unknown): string {
  const { message, cause } = error as Error & { cause?: Error };
  return cause?.message ?? message;
}

/** Downloads `release` to a temporary file and moves it to `file` only when its SHA-256 equals the pin. */
async function download(
  { url, sha256: expected }: Release,
  file: string,
  { name, command, fetch: fetchImpl = globalThis.fetch }: DownloadOptions,
): Promise<void> {
  const failed = (message: string) =>
    new RunnerError(
      "runner/download",
      message,
      `Check the network connection and the free disk space, and run ${command} again; after setup, no command of Sheetsmith needs the network.`,
    );

  let response: Awaited<ReturnType<Fetch>>;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    throw failed(`cannot download ${name} from ${url}: ${reason(error)}`);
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
    ).catch((error: unknown) => {
      throw failed(`downloading ${url} broke off: ${reason(error)}`);
    });
    const actual = hash.digest("hex");
    if (actual !== expected) {
      throw mismatch(
        url,
        expected,
        actual,
        name,
        "The download does not match the pin, and nothing was cached. Never change the pin to make it match.",
      );
    }
    await rename(partial, file);
  } finally {
    await rm(partial, { force: true });
  }
}
