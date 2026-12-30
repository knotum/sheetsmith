/**
 * The tool's own version, read from its `package.json`. A content repository pins exactly this version in its
 * config (`tool:`), so the version has one source: the package manifest that npm installs.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { toolDir } from "./paths.ts";

const manifest = JSON.parse(
  readFileSync(path.join(toolDir, "package.json"), "utf8"),
) as { readonly version: string };

export const toolVersion: string = manifest.version;

/**
 * Orders two versions of the form that the config's `tool` takes, by semantic versioning: a prerelease comes before
 * its release. Negative when `a` is older than `b`, positive when it is newer, else 0.
 */
export function compareVersions(a: string, b: string): number {
  const [coreA = "", prereleaseA] = a.split(/-(.*)/);
  const [coreB = "", prereleaseB] = b.split(/-(.*)/);
  const core = compareIdentifiers(coreA, coreB);
  if (core !== 0) return core;
  if (prereleaseA === undefined || prereleaseB === undefined) {
    return (
      Number(prereleaseA === undefined) - Number(prereleaseB === undefined)
    );
  }
  return compareIdentifiers(prereleaseA, prereleaseB);
}

/** Numbers by value and before text, text by character code; of two lists that start the same, the shorter first. */
function compareIdentifiers(a: string, b: string): number {
  const left = a.split(".");
  const right = b.split(".");
  for (const [index, x] of left.entries()) {
    const y = right[index];
    if (y === undefined) return 1;
    if (isNumber(x) !== isNumber(y)) return isNumber(x) ? -1 : 1;
    const result = isNumber(x) ? order(BigInt(x), BigInt(y)) : order(x, y);
    if (result !== 0) return result;
  }
  return left.length - right.length;
}

const isNumber = (identifier: string): boolean => /^\d+$/.test(identifier);

const order = <T extends string | bigint>(x: T, y: T): number =>
  x < y ? -1 : x > y ? 1 : 0;
