/**
 * The pins of `toolchain.json` and the platforms they apply to: Typst (E-09), and the Node that the archives ship
 * (docs/specs/install.md, I-05). Adapted from knotum Site's `packages/print-kit/bin/typst.mjs`, the same pin format and
 * the same targets.
 */
import { readFileSync } from "node:fs";

import { SheetsmithError } from "../errors.ts";
import { repairHint } from "../installed.ts";

/**
 * A failure of the pinned runner (`runner/<name>`). It concerns the tool's setup, not an author's file, so it has no
 * location; the CLI reports it like every other error, without a stack: these are problems the user can fix.
 */
export class RunnerError extends SheetsmithError {
  override name = "RunnerError";
}

/** A pinned release: `{version}` and `{target}` in `url` are filled in per platform. */
export interface Pin {
  readonly version: string;
  readonly url: string;
  readonly sha256: Readonly<Record<string, string>>;
}

/** Node's `<platform>-<arch>`, mapped to the target triple of Typst's release assets. */
const TARGETS: Readonly<Record<string, string>> = {
  "darwin-arm64": "aarch64-apple-darwin",
  "darwin-x64": "x86_64-apple-darwin",
  "linux-arm64": "aarch64-unknown-linux-musl",
  "linux-x64": "x86_64-unknown-linux-musl",
};

/** The systems Sheetsmith runs on, as `<platform>-<arch>`; the targets of Node's own releases have the same names. */
export const SYSTEMS: readonly string[] = Object.keys(TARGETS);

/** The target triple of this (or the given) platform. */
export function targetTriple(
  platform: string = process.platform,
  arch: string = process.arch,
): string {
  const target = TARGETS[`${platform}-${arch}`];
  if (target === undefined) {
    throw new RunnerError(
      "runner/platform",
      `no Typst build is pinned for ${platform}-${arch}`,
      `Sheetsmith runs on ${SYSTEMS.join(", ")}.`,
    );
  }
  return target;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Reads and checks the pin of `tool`: a version, an https URL template with a `{target}` placeholder and a SHA-256 per
 * target. A broken pin stops the runner before anything is downloaded.
 */
export function readToolchain(
  file: string,
  tool: "typst" | "node" = "typst",
): Pin {
  const broken = (reason: string) =>
    new RunnerError(
      "runner/toolchain",
      `${file}: ${reason}`,
      repairHint(
        "Restore toolchain.json from the repository; the pin changes only together with every SHA-256 value.",
      ),
    );

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw broken(
      `cannot read the pin of ${tool} (${(error as Error).message})`,
    );
  }
  const pin = isRecord(parsed) ? parsed[tool] : undefined;
  if (!isRecord(pin)) throw broken(`\`${tool}\` is not an object`);
  const { version, url, sha256 } = pin;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw broken(`\`${tool}.version\` is not a version such as 0.15.1`);
  }
  if (typeof url !== "string" || !url.startsWith("https://")) {
    throw broken(`\`${tool}.url\` is not an https URL`);
  }
  if (!url.includes("{target}")) {
    throw broken(`\`${tool}.url\` has no {target} placeholder`);
  }
  if (
    !isRecord(sha256) ||
    !Object.values(sha256).every(
      (hash) => typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash),
    )
  ) {
    throw broken(`a \`${tool}.sha256\` value is not 64 lowercase hex digits`);
  }
  return { version, url, sha256: sha256 as Record<string, string> };
}

/** A release for one target: where it comes from and what it must hash to. */
export interface Release {
  readonly version: string;
  readonly target: string;
  readonly url: string;
  readonly sha256: string;
}

/**
 * The release that `file` pins for `target`.
 *
 * @throws {RunnerError} `runner/toolchain` when the pin is broken or names no SHA-256 for `target`
 */
export function pinnedRelease(
  file: string,
  tool: "typst" | "node",
  target: string,
): Release {
  const { version, url, sha256 } = readToolchain(file, tool);
  const expected = sha256[target];
  if (expected === undefined) {
    throw new RunnerError(
      "runner/toolchain",
      `${file} pins no SHA-256 of ${tool} for ${target}`,
      repairHint(
        "Add the SHA-256 of the release asset for this platform to toolchain.json.",
      ),
    );
  }
  return {
    version,
    target,
    url: url.replaceAll("{version}", version).replaceAll("{target}", target),
    sha256: expected,
  };
}
