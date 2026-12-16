/**
 * Where a character of a loaded string value lies in the YAML source. The text grammar finds its errors in the
 * loaded value (`src/text/`), but the author must be pointed at the file: past a block scalar's indentation, a
 * folded line break, a quote.
 *
 * Every style YAML offers turns the source into the value only by dropping characters (the header of a block
 * scalar, indentation, the quotes, one of two quotes in `''`, a line break that folding merges) or by reading a line
 * break as a space. Escapes would add characters, but the YAML lint forbids a backslash in double quotes
 * (`yaml/double-quoted-backslash`), so a loaded file never holds one. The value therefore aligns with its source
 * from left to right: each value character is the next source character that can yield it, and only those dropped
 * characters lie between. A space can align a few columns early inside a run of whitespace; every other character
 * aligns exactly, and the text grammar reports its errors at such characters.
 */
import { Scalar } from "yaml";

/** Characters that YAML may drop between the source of two value characters. */
const DROPPED = new Set([" ", "\t", "\n"]);

/**
 * The source offset of the value character at `valueOffset` in the string scalar `node`; an offset at the end of
 * the value maps to just after its last character. Falls back to the scalar's start if the value and its source do
 * not align, which the reasoning above rules out for a linted file.
 */
export function sourceOffset(
  node: Scalar,
  source: string,
  valueOffset: number,
): number {
  const [start, end] = node.range ?? [0, source.length];
  if (typeof node.value !== "string") return start;
  const value = node.value;
  const quoteSingle = node.type === Scalar.QUOTE_SINGLE;
  let cursor = bodyStart(node, source, start);
  for (let index = 0; index < value.length; index++) {
    const char = value.charAt(index);
    while (cursor < end && !yields(source.charAt(cursor), char)) {
      const dropped = source.charAt(cursor);
      if (!DROPPED.has(dropped) && !(quoteSingle && dropped === "'")) {
        return start;
      }
      cursor++;
    }
    if (index === valueOffset) return cursor;
    // `''` in single quotes is one quote in the value.
    cursor += quoteSingle && char === "'" ? 2 : 1;
  }
  return cursor;
}

/** A line of a scalar's source: the offset of its first character in the file, and its text without the line feed. */
export interface SourceLine {
  readonly start: number;
  readonly text: string;
}

/**
 * The source lines of the string scalar `node` if its style folds line breaks - folded (`>`), plain or quoted -
 * from its first character after a block header or an opening quote; `undefined` for a literal block scalar, which
 * keeps every line break as typed.
 */
export function foldedLines(
  node: Scalar,
  source: string,
): SourceLine[] | undefined {
  if (node.type === Scalar.BLOCK_LITERAL || typeof node.value !== "string") {
    return undefined;
  }
  const [start, end] = node.range ?? [0, source.length];
  let lineStart = bodyStart(node, source, start);
  return source
    .slice(lineStart, end)
    .split("\n")
    .map((text) => {
      const line = { start: lineStart, text };
      lineStart += text.length + 1;
      return line;
    });
}

/** Whether the source character `from` yields the value character `char`; a line break may fold into a space. */
const yields = (from: string, char: string): boolean =>
  from === char || (char === " " && from === "\n");

/** Where the value's own characters start: after a block scalar's header line, after an opening quote. */
function bodyStart(node: Scalar, source: string, start: number): number {
  switch (node.type) {
    case Scalar.BLOCK_LITERAL:
    case Scalar.BLOCK_FOLDED: {
      // The header (`|`, `>-`, `|2`, a comment) ends with the line.
      const lineEnd = source.indexOf("\n", start);
      return lineEnd === -1 ? source.length : lineEnd + 1;
    }
    case Scalar.QUOTE_SINGLE:
    case Scalar.QUOTE_DOUBLE:
      return start + 1;
    default:
      return start;
  }
}
