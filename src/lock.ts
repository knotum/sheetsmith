/**
 * One writer per content root: `sheetsmith build`, `check` and `handout` write below the same `build/` (the staged
 * package and theme, each document's IR and output), so two of them at once would remove files the other is rendering
 * from. Each command holds this lock while it writes there, `handout` until its copies are in place.
 *
 * The lock is the folder `build/.sheetsmith-lock` with one empty file, the marker, whose name says who holds it:
 * `<pid>.<nonce>.<scope>`. It is prepared beside its place and renamed into it, which succeeds only where no folder or
 * an empty one is, so a held lock always has its marker. As it lies in the folder it protects, every path to that
 * folder leads to the same lock.
 *
 * A command that was killed leaves its marker behind. The next one removes exactly that file, but only when the
 * holder is certain to have ended: the marker is of this scope, where a pid means the same process, and no process
 * has the pid. The nonce keeps a slow command from removing a newer lock. Anything else counts as held.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { hostname } from "node:os";
import path from "node:path";

import { SheetsmithError } from "./errors.ts";

/** Hidden, so it never meets a document's folder: a slug does not start with a dot. */
const LOCK_DIR = ".sheetsmith-lock";
const MARKER = /^([1-9]\d*)\.[0-9a-f]{16}\.([0-9a-f]{16}|unknown)$/;

/** How often to try again after the lock changed hands or a killed command's marker was removed. */
const ATTEMPTS = 10;

/**
 * Takes the lock of the content root `root` (as `findRoot` returns it) without waiting. The caller releases it in a
 * `finally`, once nothing it started still writes to or reads from `build/`. It is not reentrant: `buildContent` and
 * `checkContent` do not take it, so a command can hold it across a build and what it does with the output.
 *
 * @returns releases the lock; calling it again does nothing
 * @throws {SheetsmithError} `build/busy` while another command, or this process, holds it or may hold it;
 *   `build/lock` when the file system refuses it
 */
export function lockBuild(root: string): () => void {
  const build = path.join(root, "build");
  const lock = path.join(build, LOCK_DIR);
  const scope = pidScope();
  const marker = `${process.pid}.${randomBytes(8).toString("hex")}.${scope ?? "unknown"}`;
  let prepared: string | undefined;
  try {
    mkdirSync(build, { recursive: true });
    prepared = mkdtempSync(`${lock}-`);
    writeFileSync(path.join(prepared, marker), "", { flag: "wx" });
    for (let attempt = 1; ; attempt += 1) {
      try {
        renameSync(prepared, lock);
        return () => {
          removeMarker(lock, marker);
        };
      } catch (error) {
        clearEnded(lock, scope);
        if (attempt === ATTEMPTS) throw error;
      }
    }
  } catch (error) {
    if (prepared !== undefined) removeMarker(prepared, marker);
    if (error instanceof SheetsmithError) throw error;
    // The code only: Node's message holds the absolute path.
    const { code = "unknown error" } = error as NodeJS.ErrnoException;
    throw new SheetsmithError(
      "build/lock",
      `cannot create build/${LOCK_DIR} in the content root (${code})`,
      "Check that build/ is a folder you can write to, then run the command again.",
    );
  }
}

/** Makes way at `lock` if its holder has ended or let go. @throws {SheetsmithError} `build/busy` otherwise */
function clearEnded(lock: string, scope: string | undefined): void {
  let names: string[];
  try {
    // A link is not followed: nothing outside this place is read or removed.
    if (!lstatSync(lock).isDirectory()) throw busy();
    names = readdirSync(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw busy();
  }
  const [name = "", ...others] = names;
  if (names.length > 0) {
    const [, pid, holder] = MARKER.exec(name) ?? [];
    if (others.length > 0 || pid === undefined || holder !== scope) {
      throw busy();
    }
    if (!hasEnded(Number(pid))) throw busy(pid);
  }
  removeMarker(lock, name);
}

/** Removes the file `marker` from the lock folder `dir`, and the folder if that leaves it empty. */
function removeMarker(dir: string, marker: string): void {
  if (marker !== "") rmSync(path.join(dir, marker), { force: true });
  try {
    rmdirSync(dir);
  } catch {
    // Already gone, or another command's by now. An empty folder does not hold the lock.
  }
}

/** Whether certainly no process has the pid. Signal 0 only asks; EPERM means that there is one. */
function hasEnded(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

/**
 * Within what a pid names one process, as an opaque digest: on Linux this boot of the kernel and the PID namespace,
 * as containers and sandboxes have their own; elsewhere the host. Undefined when it cannot be told.
 */
function pidScope(): string | undefined {
  let identity: string;
  try {
    identity =
      process.platform === "linux"
        ? readFileSync("/proc/sys/kernel/random/boot_id", "utf8") +
          readlinkSync("/proc/self/ns/pid")
        : `${process.platform} ${hostname()}`;
  } catch {
    return undefined;
  }
  return createHash("sha256").update(identity).digest("hex").slice(0, 16);
}

const busy = (pid?: string): SheetsmithError =>
  new SheetsmithError(
    "build/busy",
    pid === undefined
      ? `build/${LOCK_DIR} in the content root says that another sheetsmith command is using build/; whether it still runs cannot be told from here`
      : `another sheetsmith command (process ${pid}) is using build/ in the content root`,
    `Wait until it has finished, then run this command again. Only if no sheetsmith command uses this content root any more, on any machine or in any container, delete build/${LOCK_DIR}.`,
  );
