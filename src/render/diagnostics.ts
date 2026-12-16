/**
 * Typst's diagnostics (spec: _Render pipeline_, step 4; _Rules of the arc_: "A Typst warning … fails the build").
 * Typst runs with `--diagnostic-format short`, which prints one line per diagnostic:
 * `<file>:<line>:<column>: warning: <message>`, or without a place `warning: <message>` (and `error` alike).
 * Every line becomes a diagnostic: `typst/warning` for a warning, `typst/error` for an error, and `typst/warning`
 * for any other output of a run, so a message of an unknown form fails the build rather than passing unseen.
 *
 * Typst never sees author syntax, only the IR (E-02), so its positions point into Sheetsmith's own package. A
 * diagnostic is placed in the author's files where its cause is known: "unknown font family" names a family that a
 * font token of the theme names and its `fonts/` does not hold, so it is reported at that token in `tokens.json`.
 * Anything else is a bug in Sheetsmith: it has no place in an author's file, and its message names the document,
 * the variant and Typst's position in the tool's `typst/` package, for the bug report.
 */
import path from "node:path";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import { toolPaths } from "../paths.ts";
import { locatePath } from "../schema/validate.ts";
import type { Theme } from "../theme/load.ts";
import { packageSpec } from "./stage.ts";
import type { TypstResult } from "./typst.ts";

/** What a Typst run was for. */
export interface TypstRun {
  /** The document and variant, such as "pendulum, write". */
  readonly what: string;
  readonly theme: Theme;
}

const LINE =
  /^(?:(?<file>.+?):(?<line>\d+):(?<column>\d+): )?(?<severity>warning|error): (?<message>.*)$/;

const UNKNOWN_FONT = /^unknown font family: (?<family>.+)$/;

const BUG_HINT =
  "Typst reports this about Sheetsmith's package, not about the document: it is a bug in Sheetsmith. Please report it with the document, the theme and this message.";

/** The diagnostics of one Typst run; none for a clean run. */
export function typstDiagnostics(
  result: TypstResult,
  run: TypstRun,
): Diagnostic[] {
  const found = result.stderr
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => fromLine(line, run));
  if (
    result.exitCode !== 0 &&
    !found.some(({ code }) => code === "typst/error")
  ) {
    found.push({
      code: "typst/error",
      message: `Typst failed for ${run.what} with exit code ${result.exitCode}`,
      hint: BUG_HINT,
    });
  }
  return found;
}

function fromLine(line: string, run: TypstRun): Diagnostic {
  const groups = LINE.exec(line)?.groups;
  if (groups?.severity === undefined || groups.message === undefined) {
    return {
      code: "typst/warning",
      message: `Typst printed for ${run.what}: ${line}`,
      hint: BUG_HINT,
    };
  }
  const { severity, message } = groups;
  const code = severity === "error" ? "typst/error" : "typst/warning";
  const family = UNKNOWN_FONT.exec(message)?.groups?.family;
  const token = family === undefined ? undefined : fontToken(run.theme, family);
  if (family !== undefined && token !== undefined) {
    return {
      code,
      message: `Typst ${severity === "error" ? "fails" : "warns"} for ${run.what}: the font family "${family}" of the token font.${token.key} is not in the theme's fonts/`,
      hint: "Typst uses only the fonts in the theme's fonts/ directory: add the family's font files there (TTF or OTF), or name a family that is there.",
      location: token.location,
    };
  }
  const place =
    groups.file === undefined
      ? ""
      : ` (at ${sourceFile(groups.file)}:${groups.line ?? ""}:${groups.column ?? ""})`;
  return {
    code,
    message: `Typst ${severity === "error" ? "fails" : "warns"} for ${run.what}: ${message}${place}`,
    hint: BUG_HINT,
  };
}

/** The first font token naming `family` (Typst prints families in lower case), with its place in `tokens.json`. */
function fontToken(
  theme: Theme,
  family: string,
): { key: string; location: SourceLocation } | undefined {
  const key = Object.entries(theme.tokens.font).find(
    ([, name]) => name.toLowerCase() === family,
  )?.[0];
  return key === undefined
    ? undefined
    : { key, location: locatePath(theme.tokensFile, ["font", key]) };
}

/** A file of the staged package as the file in the tool's `typst/` it is a copy of. */
function sourceFile(file: string): string {
  const prefix = `${packageSpec}/`;
  return file.startsWith(prefix)
    ? path.join(toolPaths.typst, file.slice(prefix.length))
    : file;
}
