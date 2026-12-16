/**
 * Math gaps (spec: _Gaps_, "Resolution"; E-07): the normaliser resolves every `\gap{answer}` and `\gap[width]{answer}`
 * of a formula, so no `\gap` macro ever reaches Typst and no macro decides whether an answer is printed. A formula
 * with gaps gets three fields in the IR:
 *
 * - `tex`: the formula with each gap's answer in `\gapanswer{…}`, which the solution prints highlighted;
 * - `tex_blank`: the formula with each gap replaced by `\gapslot{n}`, n counting the gaps from 1, which the student
 *   variants print as an empty slot - they receive only this form and the gaps' widths (`src/ir/student.ts`);
 * - `gaps`: each gap's answer (LaTeX, trimmed), its width and its owner, for the slots and the key.
 *
 * The formula has passed the lint (`lint.ts`) when it gets here, with each gap read as its answer, so an answer is
 * balanced LaTeX that KaTeX accepts. What is left to check is the gap's own form: an answer in braces, not empty and
 * without a gap of its own (`math/gap-answer`), and a width that is a size class or a length (`math/gap-width`).
 * `line`, the rest of a text line, has no meaning inside a formula. Without a width a math gap is `m`, as a text gap.
 */
import {
  DEFAULT_GAP_WIDTH,
  mathGapWidth,
  type MathFields,
  type MathGap,
} from "../text/nodes.ts";
import type { SourceText } from "../text/source.ts";
import { fail, gapOwner, type GapPolicy } from "../text/syntax.ts";
import { controlWord } from "./latex.ts";

/** `\gap`, wherever it is a command (not the letters after `\\`). */
const GAP = controlWord("gap");

const ANSWER_HINT = String.raw`A math gap is \gap{answer} or, with its width, \gap[30mm]{answer}: the answer in braces, as the solution prints it.`;

/** The fields of the formula `tex` (normalised and linted) with its gaps resolved; `policy` owns or refuses them. */
export function resolveGaps(
  tex: SourceText,
  policy: GapPolicy | undefined,
): MathFields {
  const text = tex.text;
  const gaps: MathGap[] = [];
  let full = "";
  let blank = "";
  let last = 0;
  for (const match of text.matchAll(GAP)) {
    if (match.groups?.name === undefined || match.index < last) continue;
    const owner = gapOwner(policy, tex.origin(match.index));
    let at = skipSpace(text, match.index + match[0].length);
    let width: MathGap["width"] = DEFAULT_GAP_WIDTH;
    if (text[at] === "[") {
      // The lint has made sure that the bracket is closed.
      const close = text.indexOf("]", at);
      width = widthOf(tex, at + 1, close);
      at = skipSpace(text, close + 1);
    }
    if (text[at] !== "{") {
      fail(
        "math/gap-answer",
        tex.origin(match.index),
        String.raw`\gap without its answer in braces`,
        ANSWER_HINT,
      );
    }
    const close = closingBrace(text, at);
    const answer = text.slice(at + 1, close).trim();
    if (answer === "") {
      fail(
        "math/gap-answer",
        tex.origin(at),
        "a math gap without an answer",
        ANSWER_HINT,
      );
    }
    const nested = [...text.slice(at, close).matchAll(GAP)].find(
      (inner) => inner.groups?.name !== undefined,
    );
    if (nested !== undefined) {
      fail(
        "math/gap-answer",
        tex.origin(at + nested.index),
        "a math gap inside the answer of another",
        "Close the first gap before the next one starts: each gap is one slot with one answer.",
      );
    }
    gaps.push({ answer, width, owner });
    full += `${text.slice(last, match.index)}\\gapanswer{${answer}}`;
    blank += `${text.slice(last, match.index)}\\gapslot{${gaps.length}}`;
    last = close + 1;
  }
  if (gaps.length === 0) return { tex: text };
  return {
    tex: full + text.slice(last),
    tex_blank: blank + text.slice(last),
    gaps,
  };
}

/** The first index from `at` on that is not whitespace. */
function skipSpace(text: string, at: number): number {
  let index = at;
  while (/\s/.test(text[index] ?? "")) index++;
  return index;
}

/** The index of the brace that closes the one at `open`; the lint has made sure there is one. */
function closingBrace(text: string, open: number): number {
  let depth = 0;
  for (let at = open; at < text.length; at++) {
    const char = text[at];
    if (char === "\\") at++;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return at;
  }
  throw new Error("a linted formula has an unclosed brace");
}

/** The width written in `text.slice(start, end)`, or `math/gap-width` at it. */
function widthOf(
  tex: SourceText,
  start: number,
  end: number,
): MathGap["width"] {
  const raw = tex.text.slice(start, end);
  const parsed = mathGapWidth.safeParse(raw.trim());
  if (parsed.success) return parsed.data;
  fail(
    "math/gap-width",
    tex.origin(start + raw.length - raw.trimStart().length),
    `"${raw.trim()}" is not the width of a math gap`,
    raw.trim() === "line"
      ? "line is the rest of a text line and has no meaning inside a formula: write s (25 mm), m (45 mm), l (80 mm) or a length such as 30mm."
      : "The width is s (25 mm), m (45 mm, the default), l (80 mm) or a length such as 30mm; a slot is never smaller than the theme's smallest math gap.",
  );
}
