/**
 * The formula lint (spec: _Math_, E-06): every formula is checked with KaTeX in strict mode, in the mode it is set
 * in (inline or display), so a formula that prints through mitex also renders in a browser later, and an error
 * names the author's line and column instead of surfacing inside Typst. KaTeX knows the shared macros
 * (`SHARED_MACROS`) and, for the lint only, `\gap`: the normaliser resolves gaps into `tex` and `tex_blank` after the
 * lint (`gaps.ts`), so here `\gap[30mm]{…}` is checked as its answer alone and its width is left to the resolution.
 *
 * A formula holds no comment (`math/comment`): KaTeX and mitex skip an unescaped `%` up to the end of the line, the
 * normaliser and the gap resolution do not, so in display math a comment could move where a gap's answer ends and
 * print part of it in a student variant. A percent sign is `\%`.
 *
 * A formula defines no macro (`math/macro-definition`): it may use LaTeX and the shared macros only. A definition
 * would make the formula render differently in each renderer, and a macro could hide a `\gap` from the normaliser
 * and print its answer in a student variant (E-07: no macro decides what a variant shows).
 *
 * KaTeX strict does not promise that mitex prints a formula: `mitex.ts` adds what mitex needs on top (`math/text`
 * before KaTeX, so a command in a text argument is named as written; `math/unsupported` after it).
 */
import katex from "katex";

import type { SourceText } from "../text/source.ts";
import { fail } from "../text/syntax.ts";
import { commands, controlWord, SHARED_MACROS } from "./latex.ts";
import { lintMitex, lintTextArguments } from "./mitex.ts";

/** The control words that define or let a macro, in TeX and LaTeX. */
export const DEFINITIONS: ReadonlySet<string> = new Set([
  "def",
  "gdef",
  "edef",
  "xdef",
  "let",
  "futurelet",
  "global",
  "long",
  "newcommand",
  "renewcommand",
  "providecommand",
]);

/** `\gap[…]`: the optional width, which the lint leaves out; `bracket` is set when the width is closed. */
const GAP_WIDTH = controlWord("gap", String.raw`\s*\[[^\]{}]*(?<bracket>\])?`);

/** What KaTeX knows besides LaTeX: the shared macros, and `\gap` as its answer. */
const LINT_MACROS: Readonly<Record<string, string>> = {
  ...SHARED_MACROS,
  "\\gap": "{#1}",
};

const KATEX_HINT = String.raw`Formulas are checked with KaTeX in strict mode, so that print and screen render them alike. Use commands KaTeX supports (https://katex.org/docs/supported), close every { with a }, and write units with \unit{…}, such as \unit{m/s} or \unit{µm}: µ inside \text{…} is an error.`;

/** A control word or symbol, consumed whole so that `\%` is no comment, or a `%` that starts one. */
const COMMENT = /\\(?:[A-Za-z]+|[^])|(?<comment>%)/g;

/** What KaTeX in strict mode makes of `tex`; throws its `ParseError` for a formula the lint refuses. */
export function katexMarkup(tex: string, display: boolean): string {
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: true,
    strict: "error",
    trust: false,
    // KaTeX adds to the object it is given; each formula gets its own copy.
    macros: { ...LINT_MACROS },
  });
}

/** Lints the normalised formula `tex`; fails with a `math/*` error at its character. */
export function lintFormula(tex: SourceText, display: boolean): void {
  const comment = [...tex.text.matchAll(COMMENT)].find(
    (match) => match.groups?.comment !== undefined,
  );
  if (comment !== undefined) {
    fail(
      "math/comment",
      tex.origin(comment.index),
      "% starts a comment inside a formula",
      String.raw`A formula holds no LaTeX comment: write a percent sign as \%, and put a remark outside the formula.`,
    );
  }

  const definition = commands(tex.text).find(({ name }) =>
    DEFINITIONS.has(name),
  );
  if (definition !== undefined) {
    fail(
      "math/macro-definition",
      tex.origin(definition.index),
      `\\${definition.name} defines a macro inside a formula`,
      String.raw`A formula uses LaTeX commands and the shared \unit{…} only, so it renders the same everywhere: write the expression out instead of defining a macro.`,
    );
  }

  lintTextArguments(tex);

  const linted = tex.replace(GAP_WIDTH, (match) => {
    const { name, bracket } = match.groups ?? {};
    if (name === undefined) return match[0];
    if (bracket === undefined) {
      fail(
        "math/katex",
        tex.origin(match.index + match[0].indexOf("[")),
        String.raw`the width of \gap[…] is not closed with ]`,
        String.raw`Write a math gap as \gap{answer} or with its width as \gap[30mm]{answer}.`,
      );
    }
    return name;
  });
  try {
    katexMarkup(linted.text, display);
  } catch (error) {
    if (!(error instanceof katex.ParseError)) throw error;
    // KaTeX gives no position for an error without a place, such as a misused command definition.
    const position = Number.isInteger(error.position) ? error.position : 0;
    fail(
      "math/katex",
      linted.origin(position),
      `KaTeX in strict mode rejects the formula: ${error.rawMessage}`,
      KATEX_HINT,
    );
  }

  lintMitex(tex);
}
