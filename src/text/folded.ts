/**
 * Line breaks that YAML folds away before the text grammar sees them (spec: _Text, math and gaps_; _Rules of the
 * arc_, "Nothing is dropped silently"). Outside a literal block scalar (`|`) - in a folded (`>`), plain or quoted
 * scalar - YAML loads a line break as a space and a blank line as a single line break, which the grammar reads as a
 * space too. Paragraphs, list items and display math that an author typed on lines of their own would run into one
 * paragraph without a word. This check reads the scalar's source lines instead of the loaded value and fails at the
 * first line whose meaning folding loses; a value on one line, or one that merely wraps, passes.
 */
import type { Finding } from "../errors.ts";
import type { SourceLine } from "../yaml/scalar.ts";
import { LIST_MARKER, quote, startsConstruct } from "./syntax.ts";

const HINT = String.raw`Write the text in a literal block scalar: | after the key and the text on the following lines, indented. Only there does every line break stay, so a blank line separates paragraphs and a line can start a list item or display math. To keep one paragraph instead, remove the blank line, or escape the first character of the line, such as \- or \$.`;

/**
 * The first line of `lines` (the source of a folded, plain or quoted scalar) that follows a blank line or starts a
 * block or a construct outside the grammar, after the scalar's first line of text. The finding's offset is in the
 * file, not in the value.
 */
export function foldedLineBreak(
  lines: readonly SourceLine[],
): Finding | undefined {
  let text = false;
  let blank = false;
  for (const line of lines) {
    const content = line.text.trim();
    if (content === "") {
      blank ||= text;
      continue;
    }
    const at = line.start + line.text.length - line.text.trimStart().length;
    if (blank) {
      return {
        code: "text/folded-scalar",
        offset: at,
        message:
          "outside a literal block scalar, YAML loads a blank line as one line break, which joins this line to the paragraph before",
        hint: HINT,
      };
    }
    if (text && startsBlock(content)) {
      const token =
        LIST_MARKER.exec(content)?.[0] ?? content.split(/\s/, 1)[0] ?? "";
      return {
        code: "text/folded-scalar",
        offset: at,
        message: `outside a literal block scalar, YAML joins this line to the one before, so its ${quote(token)} starts nothing`,
        hint: HINT,
      };
    }
    text = true;
  }
  return undefined;
}

/** Whether a line that starts with `content` would start a block, or a construct that the grammar rejects. */
const startsBlock = (content: string): boolean =>
  LIST_MARKER.test(content) ||
  content.startsWith("$$") ||
  startsConstruct(content);
