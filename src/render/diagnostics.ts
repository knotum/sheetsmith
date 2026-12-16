/**
 * Typst's diagnostics (spec: _Render pipeline_, step 4, _Rules of the arc_: "A Typst warning … fails the build").
 * Typst runs with `--diagnostic-format short`, one `file:line:col: warning: message` line per diagnostic. Any
 * output of a successful run counts as a warning, so an unknown kind of message fails the build too rather than
 * passing unseen. Slice A6 adds the full parsing (`typst/warning` with the document's position where Typst's
 * points into the IR, and the layout markers); this is the minimal form that makes every warning fail.
 *
 * Typst never sees author syntax, only the IR, so its diagnostics point into Sheetsmith's own package: they come
 * from a theme value (most often a font family that the theme's `fonts/` does not hold) or are bugs in Sheetsmith,
 * named with the document and variant, and carry no place in a file until slice A6 maps them.
 */
import type { Diagnostic } from "../errors.ts";
import type { TypstResult } from "./typst.ts";

const LINE = /^(.*?): (warning|error): (.*)$/;

const HINT =
  "Typst reports this about Sheetsmith's package or the theme, not about the document. For an unknown font family, check the theme's font tokens and that its fonts/ directory holds those fonts; otherwise please report it with the document and the theme.";

/** The diagnostics of one Typst run for `what` ("pendulum, write"); none for a clean run. */
export function typstDiagnostics(
  result: TypstResult,
  what: string,
): Diagnostic[] {
  const lines = result.stderr
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (result.exitCode !== 0) {
    return [
      {
        code: "typst/error",
        message: `Typst failed for ${what}: ${lines.join(" | ") || `exit code ${result.exitCode}`}`,
        hint: HINT,
      },
    ];
  }
  return lines.map((line) => {
    const match = LINE.exec(line);
    return {
      code: "typst/warning",
      message:
        match === null
          ? `Typst printed for ${what}: ${line}`
          : `Typst warns for ${what}: ${match[3] ?? ""} (at ${match[1] ?? ""})`,
      hint: HINT,
    };
  });
}
