/**
 * The normalisation of a formula (spec: _Math_, _YAML conventions_): what the normaliser changes in the LaTeX an
 * author wrote before the formula is linted and written to the IR.
 *
 * - `µ` (U+00B5, the micro sign) and `μ` (U+03BC, Greek mu) become `\mu `. A keyboard gives either, they look alike,
 *   and KaTeX strict rejects the micro sign (verified); in a formula the one canonical form is the command, so both
 *   renderers draw the same glyph from the math font. Outside formulas, text is printed as typed. A `µ` right after
 *   a backslash is left alone: `\µ` is no command, and as `\\mu` it would print a line break and the letters "mu".
 * - `\num{2.50}` becomes the number in the document's language: `2.50`, or `2\mathord{,}50` where the decimal
 *   separator is a comma. `\mathord` keeps LaTeX from setting the comma as punctuation with a space after it (mitex
 *   still spaces `2{,}50`, verified). The argument is always written with a point, so a document's numbers do not
 *   change with its `lang`.
 * - In a language with a decimal comma, a raw comma between two digits is an error (`math/decimal-comma`): it would
 *   print as "2, 5". So is `2{,}50`, which mitex still sets with a space. A list keeps a space after its comma
 *   (`x_{1, 2}`), which LaTeX ignores.
 * - The argument of a text-mode command (`\text{…}`, `TEXT_COMMANDS`) is left as written: it is text, where `µ` and
 *   `\num` are not math, and a comma between digits is printed as typed. `mitex.ts` holds it to plain text, so `µ`
 *   or `\num` there is reported as written instead of as a command the author never typed.
 *
 * Errors are raised through the text grammar's `fail`, at their character in the text value (`SourceText`).
 */
import type { SourceText } from "../text/source.ts";
import { fail } from "../text/syntax.ts";
import { controlWord, inTextArgument, textArguments } from "./latex.ts";

/** The decimal separator of a language, from its locale (`locales/<lang>.yaml`, key `decimal`). */
export type DecimalSeparator = "." | ",";

/** µ or μ; control symbols are consumed first and left alone, so `\µ` stays an unknown command for KaTeX. */
const MU = /\\[^A-Za-z]|(?<mu>[µμ])/g;

/** `\num`, and its braced argument when it has one. */
const NUM = controlWord("num", String.raw`(?:\s*\{(?<number>[^{}]*)\})?`);

/** The argument of `\num`: a decimal number with a point, optionally signed. */
const DECIMAL = /^\s*(?<sign>[+-]?)(?<whole>\d+)(?:\.(?<fraction>\d+))?\s*$/;

/**
 * A comma between two digits, bare or braced (`2{,}5`); control symbols such as `\,` are consumed first and left
 * alone.
 */
const DIGIT_COMMA = /\\[^A-Za-z]|\d(?<comma>,|\{,\})(?=\d)/g;

/** The normalised form of the formula `tex` in a language whose decimal separator is `decimal`. */
export function normaliseFormula(
  tex: SourceText,
  decimal: DecimalSeparator,
): SourceText {
  const inText = inTextArgument(textArguments(tex.text));
  const withMu = tex.replace(MU, (match) =>
    match.groups?.mu === undefined || inText(match.index)
      ? match[0]
      : String.raw`\mu `,
  );
  const inTextWithMu = inTextArgument(textArguments(withMu.text));
  const resolved = withMu.replace(NUM, (match) =>
    match.groups?.name === undefined || inTextWithMu(match.index)
      ? match[0]
      : num(match, decimal, (index) => withMu.origin(index)),
  );
  if (decimal === ",") {
    const inTextResolved = inTextArgument(textArguments(resolved.text));
    for (const match of resolved.text.matchAll(DIGIT_COMMA)) {
      if (match.groups?.comma === undefined || inTextResolved(match.index)) {
        continue;
      }
      fail(
        "math/decimal-comma",
        resolved.origin(match.index + 1),
        "a comma between two digits in a formula: in this document's language it prints as a list, with a space after the comma",
        String.raw`Write a decimal number as \num{2.50}: it prints the decimal comma of the document's language without a space. A list of numbers keeps a space after its comma: x_{1, 2}.`,
      );
    }
  }
  return resolved;
}

/** The number of one `\num{…}` match; `origin` places an index of the matched text in the value. */
function num(
  match: RegExpExecArray,
  decimal: DecimalSeparator,
  origin: (index: number) => number,
): string {
  const { number } = match.groups ?? {};
  if (number === undefined) {
    fail(
      "math/num",
      origin(match.index),
      String.raw`\num without its number in braces`,
      String.raw`Write the number in braces with a decimal point: \num{2.50}.`,
    );
  }
  const parts = DECIMAL.exec(number)?.groups;
  if (parts?.whole === undefined) {
    fail(
      "math/num",
      origin(match.index + match[0].indexOf("{") + 1),
      String.raw`"${number}" in \num is not a decimal number such as 2.50`,
      String.raw`\num takes digits with an optional sign and a decimal point, in every language: \num{2.50}, \num{-0.5}, \num{300}; it prints the decimal separator of the document's language. Write a power of ten outside it: \num{1.5} \cdot 10^{-3}.`,
    );
  }
  const { sign = "", whole, fraction } = parts;
  if (fraction === undefined) return `${sign}${whole}`;
  return `${sign}${whole}${decimal === "." ? "." : String.raw`\mathord{,}`}${fraction}`;
}
