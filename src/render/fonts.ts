/**
 * The fonts a document needs from its theme, checked before Typst runs, by `sheetsmith check` and by
 * `sheetsmith build` alike, so the two report the same `render/missing-font` errors. With `--ignore-system-fonts`,
 * the theme's `fonts/`, with those of the themes it extends, holds the only fonts Typst may use, and two of the ways a font can be missing from it get past
 * Typst without an error an author can act on:
 *
 * - The theme's `font.math` family is not in its `fonts/`, or the file has no OpenType `MATH` table: Typst fails
 *   inside Sheetsmith's package (`math.ts`, `mathFontDiagnostic`). Reported at that token in the theme's
 *   `tokens.json`, once, with the first document that has a formula, since it is one error in one file; every
 *   document with formulas is not ready.
 * - A family list of an SVG figure names no family of the theme's fonts, after the sentinels are replaced: Typst sets
 *   its text in the body font without a warning (`figures.ts`). Reported at the first family of the list in the SVG.
 *
 * The check reads the font files and the SVGs only; the font files are read once per check, and only when a document
 * has a formula or an SVG figure.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Diagnostic } from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { declarationsOf } from "../svg/scan.ts";
import {
  familiesOf,
  sentinelValues,
  type SentinelValues,
} from "../svg/sentinels.ts";
import { fontFaces, type FontFace } from "../theme/fonts.ts";
import type { Theme } from "../theme/load.ts";
import { locator } from "../yaml/load.ts";
import { figuresOf } from "./figures.ts";
import { firstFormula, mathFontDiagnostic } from "./math.ts";

/** Whether a document can be rendered as far as its fonts go, and the errors to report for it. */
export interface FontReadiness {
  readonly ready: boolean;
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * A check for the documents of one content root `root`, rendered with `theme`. Each document is checked once, in
 * order; the math font is reported with the first document that has a formula.
 */
export function fontCheck(
  root: string,
  theme: Theme,
): (ir: Ir) => FontReadiness {
  let faces: FontFace[] | undefined;
  const facesOnce = () => (faces ??= theme.fontDirs.flatMap(fontFaces));
  let math: { diagnostic: Diagnostic | undefined } | undefined;
  let available: ReadonlySet<string> | undefined;
  const values = sentinelValues(theme.tokens);
  return (ir) => {
    const diagnostics: Diagnostic[] = [];
    let ready = true;
    if (firstFormula(ir) !== undefined) {
      const reported = math !== undefined;
      math ??= { diagnostic: mathFontDiagnostic(theme, facesOnce()) };
      if (math.diagnostic !== undefined) {
        ready = false;
        if (!reported) diagnostics.push(math.diagnostic);
      }
    }
    for (const { figure } of figuresOf(ir)) {
      if (path.extname(figure.src) !== ".svg") continue;
      available ??= new Set(
        facesOnce().flatMap(({ families }) =>
          families.map((family) => family.toLowerCase()),
        ),
      );
      const source = path.join(root, figure.src);
      diagnostics.push(
        ...missingFamilies(
          readFileSync(source, "utf8"),
          source,
          values,
          available,
        ),
      );
    }
    return { ready: ready && diagnostics.length === 0, diagnostics };
  };
}

/**
 * `render/missing-font` for each family list of the SVG text `svg` (the file `file`) none of whose families, with the
 * sentinels resolved by `values`, is `available` (in lower case).
 */
function missingFamilies(
  svg: string,
  file: string,
  values: SentinelValues,
  available: ReadonlySet<string>,
): Diagnostic[] {
  const locate = locator(file, svg);
  return declarationsOf(svg).flatMap((declaration) => {
    const families = familiesOf(declaration);
    const resolved = families.map(
      ({ name }) => values.families.get(name.toLowerCase()) ?? name,
    );
    const [first] = families;
    if (
      first === undefined ||
      resolved.some((name) => available.has(name.toLowerCase()))
    ) {
      return [];
    }
    return [
      {
        code: "render/missing-font",
        message: `the font family ${resolved.map((name) => `"${name}"`).join(", ")} of this figure is not in the theme's fonts/, so Typst would set its text in the body font`,
        hint: "Typst sets the text of a figure only in a family of the theme's fonts/, and in the body font without a warning otherwise: write the sentinel SS-Body or SS-Math, or a family the theme has.",
        location: locate(first.offset),
      },
    ];
  });
}
