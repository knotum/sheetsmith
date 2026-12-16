/**
 * What the normaliser does with every formula (spec: _Render pipeline_, step 1, "lint every formula with KaTeX
 * strict"): normalise it (`normalise.ts`), lint the result (`lint.ts`), and write the normalised LaTeX to the IR.
 * The IR builder hands this to the text grammar, which calls it for each `math` and `math_display` node as it finds
 * it, so an error lands at its character in the author's file through the grammar's own position mapping.
 *
 * The normalised LaTeX is also the equation's alt text in the PDF (spec: _Gaps_, "Alt text"; PDF/UA-1 wants one on
 * every equation): the IR carries it once, as `tex`, and the renderer sets it as the equation's `alt`.
 */
import type { FormulaHandler } from "../text/syntax.ts";
import { lintFormula } from "./lint.ts";
import { normaliseFormula, type DecimalSeparator } from "./normalise.ts";

/** The formula handler for a document in a language whose decimal separator is `decimal`. */
export function formulaHandler(decimal: DecimalSeparator): FormulaHandler {
  return (tex, display) => {
    const normalised = normaliseFormula(tex, decimal);
    lintFormula(normalised, display);
    return normalised.text;
  };
}
