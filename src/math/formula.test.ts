/**
 * Slice B1, _Tests_: the formula lint and normalisation (spec: _Math_) - KaTeX strict rows for unknown commands and
 * unbalanced braces, `\num` and `µ` rows, and the comma-language rule - through the text grammar, so every error is
 * checked at its offset in the text value, as `locateInValue` maps it to the file; a row with a message checks that
 * the message names what the author wrote. The fixtures
 * `fixtures/invalid/math-*.yaml` place such errors in block scalars. Expected values are written by hand.
 */
import { describe, expect, it } from "vitest";

import type { BlockNode, InlineNode } from "../text/nodes.ts";
import { parseText } from "../text/parse.ts";
import { formulaHandler } from "./formula.ts";
import type { DecimalSeparator } from "./normalise.ts";

/** Every gap of these values belongs to the part "p". */
const parse = (value: string, decimal: DecimalSeparator) =>
  parseText(value, { formula: formulaHandler(decimal), gaps: { owner: "p" } });

/** The first formula of a parsed value. */
function firstFormula(
  nodes: readonly (BlockNode | InlineNode)[],
): Extract<BlockNode | InlineNode, { type: "math" | "math_display" }> {
  for (const node of nodes) {
    if (node.type === "math" || node.type === "math_display") return node;
    if (node.type === "paragraph" && node.children.length > 0) {
      return firstFormula(node.children);
    }
  }
  throw new Error("no formula");
}

describe("a formula is normalised", () => {
  it.each<[string, DecimalSeparator, string, string]>([
    [
      "µ, the micro sign",
      ".",
      String.raw`$5\unit{µm}$`,
      String.raw`5\unit{\mu m}`,
    ],
    ["μ, the Greek letter", ".", "$μ_0$", String.raw`\mu _0`],
    [
      "\\num with a decimal point",
      ".",
      String.raw`$\num{2.50}\unit{m}$`,
      String.raw`2.50\unit{m}`,
    ],
    [
      "\\num with a decimal comma",
      ",",
      String.raw`$\num{2.50}$`,
      String.raw`2\mathord{,}50`,
    ],
    ["\\num of a signed integer", ",", String.raw`$\num{-3}$`, "-3"],
    [
      "a comma between digits with a decimal point",
      ".",
      "$x_{1,2}$",
      "x_{1,2}",
    ],
    [
      "a list's comma with a space, with a decimal comma",
      ",",
      "$x_{1, 2}$",
      "x_{1, 2}",
    ],
    [
      "\\unit around a root",
      ".",
      String.raw`$\unit{\sqrt{m}}$`,
      String.raw`\unit{\sqrt{m}}`,
    ],
    [
      "an opening bracket between \\left and the \\right that closes it",
      ".",
      String.raw`$\left\lfloor \left(x\right) \right\rfloor$`,
      String.raw`\left\lfloor \left(x\right) \right\rfloor`,
    ],
    [
      "a single array row with its row break",
      ".",
      String.raw`$\begin{array}{cc}1 & 2\\\end{array}$`,
      String.raw`\begin{array}{cc}1 & 2\\\end{array}`,
    ],
    [
      "a sized bracket in braces",
      ".",
      String.raw`$\Big{(}x\Big{)}$`,
      String.raw`\Big{(}x\Big{)}`,
    ],
    [
      "plain text in \\text, its comma between digits as typed, with a decimal comma",
      ",",
      String.raw`$x > 0 \text{ for -1,5 m/s}$`,
      String.raw`x > 0 \text{ for -1,5 m/s}`,
    ],
  ])("%s", (_, decimal, value, tex) => {
    const result = parse(value, decimal);
    expect(result.ok && firstFormula(result.value.children).tex).toBe(tex);
  });
});

// Slice B2 (spec: _Gaps_, "Resolution"): `tex` with the answers, `tex_blank` with the slots, the gaps in order.
describe("a formula's gaps are resolved", () => {
  it.each<[string, string, DecimalSeparator, object]>([
    [
      "one gap, its width the default",
      String.raw`$U = \gap{-L \cdot \dot I}$`,
      ".",
      {
        tex: String.raw`U = \gapanswer{-L \cdot \dot I}`,
        tex_blank: String.raw`U = \gapslot{1}`,
        gaps: [{ answer: String.raw`-L \cdot \dot I`, width: "m", owner: "p" }],
      },
    ],
    [
      "gaps with widths in a fraction and an exponent",
      String.raw`$\frac{\gap[30mm]{a}}{b^{\gap [ l ] { 2 }}}$`,
      ".",
      {
        tex: String.raw`\frac{\gapanswer{a}}{b^{\gapanswer{2}}}`,
        tex_blank: String.raw`\frac{\gapslot{1}}{b^{\gapslot{2}}}`,
        gaps: [
          { answer: "a", width: "30mm", owner: "p" },
          { answer: "2", width: "l", owner: "p" },
        ],
      },
    ],
    [
      "\\num in an answer of display math, with a decimal comma",
      String.raw`$$ v = \gap{\num{2.5}\unit{m/s}} $$`,
      ",",
      {
        tex: String.raw`v = \gapanswer{2\mathord{,}5\unit{m/s}}`,
        tex_blank: String.raw`v = \gapslot{1}`,
        gaps: [
          {
            answer: String.raw`2\mathord{,}5\unit{m/s}`,
            width: "m",
            owner: "p",
          },
        ],
      },
    ],
  ])("%s", (_, value, decimal, fields) => {
    const result = parse(value, decimal);
    expect(result.ok && firstFormula(result.value.children)).toEqual({
      type: value.startsWith("$$") ? "math_display" : "math",
      ...fields,
    });
  });
});

describe("a formula fails", () => {
  it.each<[string, string, DecimalSeparator, string, number, string?]>([
    ["an unknown command", String.raw`$a + \foo$`, ".", "math/katex", 5],
    ["µ after a backslash", String.raw`$\µ$`, ".", "math/katex", 1],
    [
      "an unknown command in display math",
      "$$\n\\foo\n$$",
      ".",
      "math/katex",
      3,
    ],
    [
      "an unknown command on the formula's second line",
      "$a +\n  \\foo$",
      ".",
      "math/katex",
      7,
    ],
    [
      "an unknown command after a replaced µ",
      String.raw`$µ + \foo$`,
      ".",
      "math/katex",
      5,
    ],
    ["an unclosed brace", String.raw`$\frac{a}{b$`, ".", "math/katex", 11],
    ["a closing brace without an opening one", "$a}$", ".", "math/katex", 2],
    ["\\num without braces", String.raw`$\num 2.5$`, ".", "math/num", 1],
    ["\\num with a comma", String.raw`$\num{2,5}$`, ".", "math/num", 6],
    [
      "a comma between digits with a decimal comma",
      "$v = 2,5$",
      ",",
      "math/decimal-comma",
      6,
    ],
    [
      "a braced comma between digits with a decimal comma",
      "$v = 2{,}5$",
      ",",
      "math/decimal-comma",
      6,
    ],
    // E-05 through mitex, which hands a text argument to Typst as markup.
    [
      "a heading marker in \\text",
      String.raw`$\text{= x}$`,
      ".",
      "math/text",
      7,
    ],
    [
      "a list marker in \\textrm",
      String.raw`$\textrm{- x}$`,
      ".",
      "math/text",
      9,
    ],
    ["a subheading in \\text", "$\\text{== x}$", ".", "math/text", 7],
    [
      "a numbered item in \\text",
      "$\\text{004. Version}$",
      ".",
      "math/text",
      7,
    ],
    ["a label in \\text", String.raw`$\text{x <a>}$`, ".", "math/text", 9],
    ["an escape in \\text", String.raw`$\text{A \& B}$`, ".", "math/text", 9],
    ["µ in \\text, as written", String.raw`$\text{µm}$`, ".", "math/text", 7],
    [
      "\\textbf without braces",
      String.raw`$\textbf x$`,
      ".",
      "math/text",
      1,
      String.raw`\textbf without`,
    ],
    [
      "\\num in \\text, as written",
      String.raw`$\text{about \num{2.5} m}$`,
      ",",
      "math/text",
      13,
    ],
    // KaTeX strict accepts these; mitex cannot print them.
    [
      "a command mitex lacks",
      String.raw`$a + \href{x}{y}$`,
      ".",
      "math/unsupported",
      5,
    ],
    [
      "a command whose symbol the math font lacks",
      String.raw`$a \Cup b$`,
      ".",
      "math/unsupported",
      3,
    ],
    [
      "a command of KaTeX's own",
      String.raw`$a \@firstoftwo{b}{c}$`,
      ".",
      "math/unsupported",
      3,
    ],
    [
      "an optional argument mitex prints with its brackets",
      String.raw`$a \xrightarrow[b]{c} d$`,
      ".",
      "math/unsupported",
      3,
    ],
    [
      "an environment mitex lacks",
      String.raw`$\begin{dcases} a & b \end{dcases}$`,
      ".",
      "math/unsupported",
      1,
    ],
    ["a length in ex", String.raw`$\hspace{1ex}$`, ".", "math/unsupported", 1],
    [
      "\\mathscr of more than letters",
      String.raw`$\mathscr{A_1}$`,
      ".",
      "math/unsupported",
      1,
    ],
    [
      "a length with a trailing decimal point",
      "$a\\hspace{2.mm}b$",
      ".",
      "math/unsupported",
      2,
      "expected a number",
    ],
    [
      "a single row that would print its columns below each other",
      "$\\begin{array}{cc}1 & 2\\end{array}$",
      ".",
      "math/unsupported",
      1,
    ],
    [
      "an array without a column",
      String.raw`$\begin{array}{|} a \end{array}$`,
      ".",
      "math/unsupported",
      1,
    ],
    [
      "an array with a line between its columns",
      String.raw`$\begin{array}{c|c} a & b \end{array}$`,
      ".",
      "math/unsupported",
      1,
    ],
    [
      "an array with columns aligned differently",
      String.raw`$\begin{array}{lr} a & b \end{array}$`,
      ".",
      "math/unsupported",
      1,
    ],
    [
      "a sized bracket that Typst wants closed",
      String.raw`$a \bigl\lfloor b \bigr\rfloor$`,
      ".",
      "math/unsupported",
      3,
    ],
    [
      "\\left with a bracket that its \\right does not close",
      String.raw`$\left\lfloor \left(b\right\rfloor \right)$`,
      ".",
      "math/unsupported",
      1,
    ],
    // The commands that carry a gap to the renderer (latex.ts, GAP_CARRIERS).
    ["\\tag", String.raw`$$x \tag{1}$$`, ".", "math/unsupported", 4],
    [
      "\\includegraphics",
      String.raw`$\includegraphics{x}$`,
      ".",
      "math/unsupported",
      1,
    ],
    // Content never sets style (spec: Rules of the arc).
    [
      "a colour, white text included",
      String.raw`$\textcolor{white}{x}$`,
      ".",
      "math/style",
      1,
    ],
    [
      "a font switch with nothing after it",
      String.raw`$x \bf$`,
      ".",
      "math/unsupported",
      3,
    ],
    [
      "a gap width without its closing bracket",
      String.raw`$\gap[30mm{x}$`,
      ".",
      "math/katex",
      5,
    ],
    [
      "a macro definition",
      String.raw`$\def\x{1} \x$`,
      ".",
      "math/macro-definition",
      1,
    ],
    ["a gap without braces", String.raw`$\gap x$`, ".", "math/gap-answer", 1],
    [
      "a gap without an answer",
      String.raw`$\gap{ }$`,
      ".",
      "math/gap-answer",
      5,
    ],
    ["a gap in a gap", String.raw`$\gap{\gap{a}}$`, ".", "math/gap-answer", 6],
    [
      "a gap of width line",
      String.raw`$\gap[line]{a}$`,
      ".",
      "math/gap-width",
      6,
      "line",
    ],
    [
      "a gap of an unknown width",
      String.raw`$\gap[ xl ]{a}$`,
      ".",
      "math/gap-width",
      7,
    ],
    // KaTeX and mitex skip a comment, the gap resolution would not: the second line would move into the first answer.
    [
      "a comment in a gap's answer, in display math",
      "$$\n x = \\gap{a %}\n \\mathrm{Q} + \\gap{b}\n$$",
      ".",
      "math/comment",
      15,
    ],
    [
      "a gap's own macro, written by an author",
      String.raw`$\gapslot{1}$`,
      ".",
      "math/katex",
      1,
    ],
  ])("%s: %j", (_, value, decimal, code, offset, message = "") => {
    const result = parse(value, decimal);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect({
      code: result.finding.code,
      offset: result.finding.offset,
    }).toEqual({ code, offset });
    expect(result.finding.message).toContain(message);
    expect(result.finding.hint.trim()).not.toBe("");
  });
});
