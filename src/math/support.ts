/**
 * What the print renderer is verified to set (spec: _Math_, E-06): `support.json`, which the probe (`probe.ts`, `just
 * math-support`) writes from every command and environment KaTeX defines, with the versions it ran with. The lint
 * (`mitex.ts`) reads it as an allowlist: a name that is not there, or has another result than the three below, is
 * `math/unsupported`.
 */
import support from "./support.json" with { type: "json" };

/** The result of a name that prints. */
export const PRINTS = "prints";

/** The result of a font switch or an infix fraction, which mitex sets only with something after it in its group. */
export const PRINTS_BEFORE = "prints only with something after it in its group";

/** The result of a command whose optional argument in brackets does not print: mitex sets the brackets as text. */
export const PRINTS_PLAIN = "prints only without an optional argument";

/** `support.json`. Every other result says why the name is refused. */
export interface Support {
  /** The versions the probe ran with. */
  readonly versions: Readonly<Record<string, string>>;
  /** By the command as an author writes it, backslash included. */
  readonly commands: Readonly<Record<string, string>>;
  readonly environments: Readonly<Record<string, string>>;
}

export const SUPPORT: Support = support;

/** Whether `result` is one of a name that prints. */
export const isPrinted = (result: string | undefined): boolean =>
  result === PRINTS || result === PRINTS_BEFORE || result === PRINTS_PLAIN;
