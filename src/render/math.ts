/**
 * What a document with formulas needs before Typst runs (slice B1): the vendored mitex, which turns LaTeX into
 * Typst math, and a math font in the theme. Without either, Typst fails with an error about Sheetsmith's own
 * package - an import it cannot resolve offline, or "no font could be found" for the formula (verified) - that no
 * author can act on. Both are checked first:
 *
 * - `render/missing-package`: mitex is not in the tool's `vendor/`. Reported at the document's first formula, since
 *   a document without formulas never needs it and still builds.
 * - `render/missing-font`: the theme's `font.math` family is not in its `fonts/`, or the file Typst takes for it, which
 *   may hide one of an extended theme, has no OpenType `MATH` table. A formula in bold or italic text can need another
 *   file than one in plain text. Reported at that token in the theme's `tokens.json`, once per file and check or build,
 *   by the font check that `sheetsmith check` runs too (`fonts.ts`).
 */
import type { Diagnostic, SourceLocation } from "../errors.ts";
import { repairHint } from "../installed.ts";
import type { Ir } from "../ir/schema.ts";
import { NO_EMPHASIS, walkIr, type Emphasis } from "../ir/walk.ts";
import type { Path } from "../schema/validate.ts";
import { fontFaces, formulaFace, type FontFace } from "../theme/fonts.ts";
import type { Theme } from "../theme/load.ts";
import { importSpec, isVendored, MITEX, vendoredDir } from "./packages.ts";

/**
 * Every formula of `ir` as it is drawn: the path of the field that holds it, and the emphasis around it. An emphasized
 * formula with gaps comes twice, since the key sets its answers as formulas without the emphasis (`key.typ`).
 */
export function* formulasOf(
  ir: Ir,
): Generator<{ readonly path: Path; readonly emphasis: Emphasis }> {
  for (const visit of walkIr(ir)) {
    if (visit.kind !== "node") continue;
    const { node, path, emphasis } = visit;
    if (node.type !== "math" && node.type !== "math_display") continue;
    yield { path, emphasis };
    if (node.gaps !== undefined && emphasis !== NO_EMPHASIS) {
      yield { path, emphasis: NO_EMPHASIS };
    }
  }
}

/**
 * `render/missing-package` at the first formula of `ir` (placed by `locate`) when mitex is not vendored; none for a
 * document without formulas. Only the build reports it: it concerns the tool's installation, not the document.
 */
export function mathPackageDiagnostic(
  ir: Ir,
  locate: (at: Path) => SourceLocation,
): Diagnostic | undefined {
  const [formula] = formulasOf(ir);
  if (formula === undefined || isVendored(MITEX)) return undefined;
  return {
    code: "render/missing-package",
    message: `formulas need the Typst package ${importSpec(MITEX)}, which is not vendored in ${vendoredDir(MITEX)}`,
    hint: repairHint(
      "Sheetsmith ships mitex in its vendor/ directory and never downloads it (sheetsmith setup installs only Typst): restore vendor/ from the tool's repository. Documents without formulas build without it.",
    ),
    location: locate(formula.path),
  };
}

/**
 * The diagnostic for a theme whose math font is not in its `fonts/` or cannot set math inside `emphasis`; none when it
 * can. `faces` are the font files of the theme and of those it extends, read from there unless given.
 */
export function mathFontDiagnostic(
  theme: Theme,
  faces: readonly FontFace[] = theme.fontDirs.flatMap(fontFaces),
  emphasis = NO_EMPHASIS,
): Diagnostic | undefined {
  const family = theme.tokens.font.math;
  const face = formulaFace(faces, family, emphasis);
  if (face?.math === true) return undefined;
  // Only a style without which Typst takes another file is part of the cause.
  const matters = (without: Partial<Emphasis>): boolean =>
    formulaFace(faces, family, { ...emphasis, ...without }) !== face;
  const styles = [
    ...(matters({ strong: 0 }) ? ["bold"] : []),
    ...(matters({ emph: 0 }) ? ["italic"] : []),
  ].join(" ");
  const where = styles === "" ? "" : ` in ${styles} text`;
  return {
    code: "render/missing-font",
    message:
      face === undefined
        ? `the math font "${family}" of the token font.math is not in the theme's fonts/`
        : `the math font "${family}" of the token font.math has no OpenType MATH table in ${face.file}, so it cannot set formulas${where}`,
    hint: `Typst sets formulas only with a font that has an OpenType MATH table, and uses only the fonts in the theme's fonts/: add the files of such a font there (TTF or OTF), or name one that is there. A file of the same family in a nearer theme can hide an inherited one.${styles === "" ? "" : ` Without that file, or with the formula outside the ${styles} text, Typst takes another file of the family.`}`,
    location: theme.locate(["font", "math"]),
  };
}
