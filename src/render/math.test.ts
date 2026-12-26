/**
 * Contract "Nothing silently lost" (docs/testing.md): a theme whose math font Typst cannot use fails with
 * `render/missing-font` at its `font.math` token, before Typst runs (slice B1). The rows read the real font files of
 * the default theme's `fonts/`; only the token changes. Expected messages are written by hand. The rows below them put
 * a temporary copy of the math font without its `MATH` table before the real one, as a theme that extends `default` can.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

import { loadTheme, type Theme } from "../theme/load.ts";
import { mathFontDiagnostic } from "./math.ts";

const loaded = loadTheme("default", ".", { file: "", line: 1, column: 1 });
if (!loaded.ok) throw new Error("the default theme does not load");
const theme = loaded.value;

const withMathFont = (family: string): Theme => ({
  ...theme,
  tokens: { ...theme.tokens, font: { ...theme.tokens.font, math: family } },
});

it.each([
  ["Libertinus Math", undefined],
  ["Source Sans 3", "has no OpenType MATH table"],
  ["No Such Math", "is not in the theme's fonts/"],
])("font.math %j: %s", (family, message) => {
  const diagnostic = mathFontDiagnostic(withMathFont(family));
  if (message === undefined) {
    expect(diagnostic).toBeUndefined();
    return;
  }
  expect(diagnostic).toMatchObject({
    code: "render/missing-font",
    message: expect.stringContaining(message) as string,
    location: {
      file: path.join(theme.dir, "tokens.json"),
      line: 8,
      column: 74,
    },
  });
});

// Which of two files of one family Typst 0.15.1 takes for a formula, as `typst compile` showed for these copies: it
// looks for an upright face of weight 450 and takes the first of two equally near, so 500 hides default's 400.
it.each([
  { copy: "regular", weight: 400, slanted: false, hides: true },
  { copy: "medium", weight: 500, slanted: false, hides: true },
  { copy: "bold", weight: 700, slanted: false, hides: false },
  { copy: "italic", weight: 400, slanted: true, hides: false },
])(
  "a nearer $copy math font without a MATH table hides the inherited one: $hides",
  ({ weight, slanted, hides }) => {
    const font = readFileSync(
      "themes/default/fonts/LibertinusMath-Regular.otf",
    );
    const record = (tag: string) => font.indexOf(tag, 12, "latin1");
    font.write("MATX", record("MATH"), "latin1");
    const os2 = font.readUInt32BE(record("OS/2") + 8);
    font.writeUInt16BE(weight, os2 + 4);
    font.writeUInt16BE(slanted ? 1 : 64, os2 + 62);
    const dir = mkdtempSync(path.join(tmpdir(), "sheetsmith-math-"));
    try {
      writeFileSync(path.join(dir, "Copy.otf"), font);
      const found = mathFontDiagnostic({
        ...theme,
        fontDirs: [dir, ...theme.fontDirs],
      });
      expect(found?.code).toBe(hides ? "render/missing-font" : undefined);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
