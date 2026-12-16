/**
 * The Typst pin (`toolchain.json`, E-09) and the platform it applies to. Adapted from knotum Site's
 * `packages/print-kit/bin/typst.mjs`, the same pin format and the same targets.
 */
import { readFileSync } from "node:fs";

/**
 * A failure of the pinned runner. It carries a code (`runner/<name>`) and a hint like every error the CLI reports,
 * so the CLI prints it without a stack: these are setup problems the user can fix, not bugs.
 */
export class RunnerError extends Error {
  override name = "RunnerError";
  readonly code: string;
  readonly hint: string;

  constructor(code: string, message: string, hint: string) {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}

/** The pinned Typst release: `{version}` and `{target}` in `url` are filled in per platform. */
export interface TypstPin {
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
      `Sheetsmith runs on ${Object.keys(TARGETS).join(", ")}.`,
    );
  }
  return target;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Reads and checks the pin: a version, an https URL template with a `{target}` placeholder and a SHA-256 per
 * target. A broken pin stops the runner before anything is downloaded.
 */
export function readToolchain(file: string): TypstPin {
  const broken = (reason: string) =>
    new RunnerError(
      "runner/toolchain",
      `${file}: ${reason}`,
      "Restore toolchain.json from the repository; the pin changes only together with every SHA-256 value.",
    );

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw broken(`cannot read the Typst pin (${(error as Error).message})`);
  }
  const pin = isRecord(parsed) ? parsed.typst : undefined;
  if (!isRecord(pin)) throw broken("`typst` is not an object");
  const { version, url, sha256 } = pin;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw broken("`typst.version` is not a version such as 0.15.1");
  }
  if (typeof url !== "string" || !url.startsWith("https://")) {
    throw broken("`typst.url` is not an https URL");
  }
  if (!url.includes("{target}")) {
    throw broken("`typst.url` has no {target} placeholder");
  }
  if (
    !isRecord(sha256) ||
    !Object.values(sha256).every(
      (hash) => typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash),
    )
  ) {
    throw broken("a `typst.sha256` value is not 64 lowercase hex digits");
  }
  return { version, url, sha256: sha256 as Record<string, string> };
}
