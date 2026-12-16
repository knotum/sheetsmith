/**
 * Contract "Nothing silently lost" (docs/testing.md): a theme whose math font Typst cannot use fails with
 * `render/missing-font` at its `font.math` token, before Typst runs (slice B1). The rows read the real font files of
 * the default theme's `fonts/`; only the token changes. Expected messages are written by hand.
 */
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
