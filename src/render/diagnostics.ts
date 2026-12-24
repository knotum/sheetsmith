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
 * A character no font of the theme can print is the author's to fix too. It is named with its code point but has no
 * place: Typst gives none, and the character can come from the worksheet, a figure, the config or the theme.
 * Anything else is a bug in Sheetsmith: it has no place in an author's file, and its message names the document,
 * the variant and Typst's position in the tool's `typst/` package, for the bug report.
 */
import path from "node:path";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import { toolPaths } from "../paths.ts";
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

/** Text without a glyph, as Typst's `repr` quotes it. The family is optional. */
const MISSING_GLYPH =
  /^(?:PDF\/\S+ error: )?the text `"(?<text>.+)"` could not be displayed(?: with (?:font `"(?<family>.+)"`|[a-z ]+))?$/;

const GLYPH_HINT =
  "Replace the character in the worksheet, for example an emoji with a word, or use a theme whose fonts/ holds a font with it. If the worksheet does not contain it, look in its figures, the config and the theme.";

const BUG_HINT =
  "Typst reports this about Sheetsmith's package, not about the document: it is a bug in Sheetsmith. Please report it with a minimal made-up example that shows it, never with your worksheet, and remove anything private from this message.";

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
  const glyph = MISSING_GLYPH.exec(message)?.groups;
  if (glyph?.text !== undefined) {
    const font =
      glyph.family === undefined
        ? "the theme's fonts"
        : `the font "${glyph.family}"`;
    return {
      code,
      message: `Typst ${severity === "error" ? "fails" : "warns"} for ${run.what}: the character "${glyph.text}" (${codePoints(glyph.text)}) could not be displayed with ${font}`,
      hint: GLYPH_HINT,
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

/** The code points of a text in Typst's `repr`, which writes invisible characters as `\u{200d}`: "U+200D". */
function codePoints(repr: string): string {
  return repr
    .replace(/\\u\{([0-9a-f]+)\}|\\(["\\])/g, (_, hex?: string, char = "") =>
      hex === undefined
        ? String(char)
        : String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/./gsu, (char) => {
      const hex = (char.codePointAt(0) ?? 0).toString(16).toUpperCase();
      return `U+${hex.padStart(4, "0")} `;
    })
    .trimEnd();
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
    : { key, location: theme.locate(["font", key]) };
}

/** A file of the staged package as the file in the tool's `typst/` it is a copy of. */
function sourceFile(file: string): string {
  const prefix = `${packageSpec}/`;
  return file.startsWith(prefix)
    ? path.join(toolPaths.typst, file.slice(prefix.length))
    : file;
}
