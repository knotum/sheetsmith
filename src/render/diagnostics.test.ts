/**
 * Contract "Nothing silently lost" (docs/testing.md): every line Typst prints becomes a diagnostic, and a line of an
 * unknown form fails as `typst/warning` rather than passing unseen. One row per line form of
 * `--diagnostic-format short`; expected codes and message parts are written by hand.
 */
import { expect, it } from "vitest";

import { loadTheme } from "../theme/load.ts";
import { typstDiagnostics } from "./diagnostics.ts";
import { packageSpec } from "./stage.ts";

const loaded = loadTheme("default", ".", { file: "", line: 1, column: 1 });
if (!loaded.ok) throw new Error("the default theme does not load");
const run = { what: "ramp, write", theme: loaded.value };

it.each([
  [
    "a positioned warning",
    `${packageSpec}/src/part.typ:12:3: warning: unused variable`,
    "typst/warning",
    "typst/src/part.typ:12:3)",
  ],
  [
    "a warning without a place",
    "warning: font fallback was used",
    "typst/warning",
    "Typst warns for ramp, write: font fallback was used",
  ],
  [
    "an error line",
    "render.typ:3:1: error: expected expression",
    "typst/error",
    "Typst fails for ramp, write: expected expression (at render.typ:3:1)",
  ],
  [
    "a character without a glyph",
    `${packageSpec}/src/listing.typ:40:2: error: PDF/UA-1 error: the text \`"🙂"\` could not be displayed with font \`"Source Code Pro"\``,
    "typst/error",
    'the character "🙂" (U+1F642) could not be displayed with the font "Source Code Pro"',
  ],
  [
    "an invisible character without a glyph or a known font",
    'error: PDF/UA-1 error: the text `"\\u{200d}"` could not be displayed',
    "typst/error",
    'the character "\\u{200d}" (U+200D) could not be displayed with the theme\'s fonts',
  ],
  [
    "a line of an unknown form",
    "something Typst has never printed",
    "typst/warning",
    "Typst printed for ramp, write: something Typst has never printed",
  ],
])("%s becomes one diagnostic", (_, line, code, message) => {
  const found = typstDiagnostics(
    { exitCode: 0, stdout: "", stderr: `${line}\n` },
    run,
  );
  expect(found.map((diagnostic) => diagnostic.code)).toEqual([code]);
  expect(found[0]?.message).toContain(message);
});
