/**
 * `sheetsmith watch <slug> [--root <dir>] [--variant <v>]… [--paper a4|letter] [--png]`: builds one worksheet, and
 * again after every change of its sources, until Ctrl-C (docs/specs/watch.md).
 *
 * Each round is `sheetsmith build`, which holds the content root's lock for that build only. The sources are described
 * before a build starts, so an edit during it differs from what was built and leads to another build.
 */
import { setTimeout } from "node:timers/promises";

import { findRoot } from "../config/discover.ts";
import { SheetsmithError } from "../errors.ts";
import { TypstKilledError } from "../render/typst.ts";
import { sourceSnapshot } from "../sources.ts";
import { buildText, parseBuildArgs } from "./build.ts";
import { formatDiagnostic, visible } from "./report.ts";
import { UsageError } from "./usage.ts";

/** How often to look at the sources, and how long they must stay unchanged before a build. */
const INTERVAL_MS = 250;

const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/**
 * @returns the process exit code, 0 once a signal stopped it
 * @throws {SheetsmithError} when the first build cannot start, for example `config/unknown-slug`
 */
export async function watch(
  args: readonly string[],
  cwd: string = process.cwd(),
  blocked?: SheetsmithError,
): Promise<number> {
  const { format, ...options } = parseBuildArgs(args);
  const { slug } = options;
  if (slug === undefined) {
    throw new UsageError("name the worksheet to watch: watch <slug>");
  }
  if (format !== undefined || options.pdfStandard !== undefined) {
    throw new UsageError("--format and --pdf-standard are options of build");
  }
  if (blocked !== undefined) throw blocked;
  const root = findRoot(cwd, options.root);

  // Every signal, also a repeated one, lets a running build end by itself and release its lock. The handlers stay until
  // the process ends, as a wrapper such as pnpm can pass on the same Ctrl-C a moment later.
  const stop = new AbortController();
  for (const signal of STOP_SIGNALS) {
    process.on(signal, () => {
      stop.abort();
    });
  }
  say(`Watching ${visible(slug)}. Ctrl-C stops.`);
  const snapshot = sourceSnapshot(root, slug);
  const session = {};
  const built = await rebuildOnChange(
    snapshot,
    () => buildText({ ...options, root, watch: session }, cwd),
    cwd,
    stop.signal,
  );
  say(
    built === snapshot()
      ? "Stopped."
      : "Stopped before the latest state was built. PDFs may be missing or out of date. To get them, run `build` with the same arguments.",
  );
  return 0;
}

/** @returns the sources of the last build that was not interrupted; undefined without one */
async function rebuildOnChange(
  snapshot: () => string,
  build: () => Promise<number>,
  cwd: string,
  signal: AbortSignal,
): Promise<string | undefined> {
  /** The sources of the last build; undefined before the first. */
  let built: string | undefined;
  let busy = false;
  // A function, as the signal can come during every `await`.
  const stopped = () => signal.aborted;
  while (!stopped()) {
    const sources = snapshot();
    await pause(signal);
    // Nothing to do, or still being written: look again.
    if (stopped() || sources === built || sources !== snapshot()) continue;

    if (!busy) say(built === undefined ? "Building…" : "Changed, building…");
    try {
      await build();
    } catch (error) {
      const changed = snapshot() !== sources;
      if (!(error instanceof SheetsmithError)) {
        // A file that vanishes while it is read can fail in any way. The next round builds what is there then.
        if (!changed) throw error;
      } else if (stopped() && isInterrupted(error)) {
        return undefined;
      } else if (error.code === "build/busy") {
        if (!busy) {
          process.stdout.write(formatDiagnostic(error, cwd));
          say("Waiting for the other command, then building…");
        }
        busy = true;
        continue;
      } else if (built === undefined && !changed) {
        throw error;
      } else {
        process.stdout.write(formatDiagnostic(error, cwd));
      }
    }
    busy = false;
    built = sources;
    if (!stopped()) say("Waiting for changes…");
  }
  return built;
}

/** Ctrl-C in a terminal also reaches Typst, which ends the build. Any other error is a failure to report. */
const isInterrupted = (error: SheetsmithError): boolean =>
  error instanceof TypstKilledError &&
  STOP_SIGNALS.some((signal) => signal === error.signal);

/** Waits one interval, or until the signal. */
const pause = (signal: AbortSignal): Promise<void> =>
  setTimeout(INTERVAL_MS, undefined, { signal }).catch(() => undefined);

/** Prints a line with the local time, so a repeated message is visibly new. */
function say(message: string): void {
  process.stdout.write(
    `[${new Date().toTimeString().slice(0, 8)}] ${message}\n`,
  );
}
