/**
 * What the print renderer sets, as far as the probe can tell (spec: _Math_, E-06): `support.json`, which the probe
 * (`probe/run.ts`, `just math-support`) writes from every command, environment and delimiter KaTeX defines, with the
 * versions it ran with. The lint (`mitex.ts`) reads it as an allowlist: a name that is not there, or has another
 * result than those below, is `math/unsupported`.
 */
import support from "./support.json" with { type: "json" };

/** The result of a name that prints. */
export const PRINTS = "prints";

/** The result of a font switch or an infix fraction, which mitex sets only with something after it in its group. */
export const PRINTS_BEFORE = "prints only with something after it in its group";

/** The result of a command whose optional argument in brackets does not print: mitex sets the brackets as text. */
export const PRINTS_PLAIN = "prints only without an optional argument";

/** The result of a delimiter after `\left` that needs one of `CLOSING` after `\right`; Typst fails on it otherwise. */
export const PRINTS_CLOSED = "prints only with a closing bracket after \\right";

/** What closes a delimiter with the result `PRINTS_CLOSED`; the probe checks both sides of this list. */
export const CLOSING: ReadonlySet<string> = new Set([
  "\\rfloor",
  "\\rceil",
  "\\rgroup",
  "\\rmoustache",
  "⌋",
  "⌉",
  "⟩",
  "⟯",
  "⎱",
]);

/** `support.json`. Every other result says why the name is refused. */
export interface Support {
  /** The versions the probe ran with. */
  readonly versions: Readonly<Record<string, string>>;
  /** By the command as an author writes it, backslash included. */
  readonly commands: Readonly<Record<string, string>>;
  readonly environments: Readonly<Record<string, string>>;
  /** The delimiters by where they stand: after a sizing command (`\bigl`) or after `\left`, `\middle`, `\right`. */
  readonly delimiters: Readonly<
    Record<
      "sized" | "left" | "middle" | "right",
      Readonly<Record<string, string>>
    >
  >;
}

export const SUPPORT: Support = support;

/** Whether `result` is one of a name that prints. */
export const isPrinted = (result: string | undefined): boolean =>
  result === PRINTS || result === PRINTS_BEFORE || result === PRINTS_PLAIN;
