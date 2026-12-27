/**
 * What the normaliser does with every formula (spec: _Render pipeline_, step 1, "lint every formula with KaTeX
 * strict"): normalise it (`normalise.ts`), lint the result (`lint.ts`), and write the normalised LaTeX to the IR.
 * The IR builder hands this to the text grammar, which calls it for each `math` and `math_display` node as it finds
 * it, so an error lands at its character in the author's file through the grammar's own position mapping.
 *
 * Last, its math gaps are resolved (`gaps.ts`): a formula with gaps gets `tex` with the answers, `tex_blank` with
 * the slots and its `gaps`, owned or refused by the field's gap policy.
 *
 * The normalised LaTeX is also the equation's alt text in the PDF (spec: _Gaps_, "Alt text"; PDF/UA-1 wants one on
 * every equation): `tex` in `solution` and `key`; in `write` and `compact` `tex_blank`, in which the
 * renderer names each slot in the document's language (docs/specs/blanks.md).
 */
import type { FormulaHandler } from "../text/syntax.ts";
import { resolveGaps } from "./gaps.ts";
import { lintFormula } from "./lint.ts";
import { normaliseFormula, type DecimalSeparator } from "./normalise.ts";

/** The formula handler for a document in a language whose decimal separator is `decimal`. */
export function formulaHandler(decimal: DecimalSeparator): FormulaHandler {
  return (tex, display, gaps) => {
    const normalised = normaliseFormula(tex, decimal);
    lintFormula(normalised, display);
    return resolveGaps(normalised, gaps);
  };
}
