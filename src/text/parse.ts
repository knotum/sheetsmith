/**
 * The text grammar (spec: _Text, math and gaps_, E-05): parses a loaded text value into its AST (`nodes.ts`). This
 * module reads the blocks - paragraphs, flat lists and display math - line by line; `inline.ts` reads the content
 * of each paragraph and list item.
 *
 * - A blank line (only whitespace) separates paragraphs; a single line break is a space.
 * - A line that starts with `- ` or `1. ` starts a list item; a following line that is not blank continues it. A
 *   blank line ends the item; the list goes on with the next item of the same kind and ends at anything else. An
 *   ordered list counts 1., 2., 3. in order, so no number is silently replaced.
 * - Display math is a line that starts and ends with `$$`, or the lines between two lines that are exactly `$$`; it
 *   ends the paragraph or list before it.
 * - A line inside an open formula or inline code that would start a block or a construct outside the grammar is an
 *   error of its own: the escape that would make it literal elsewhere stays in the LaTeX or the code there.
 *
 * Both entry points return the first grammar error as a `Finding` whose offset is the index in the value; the
 * caller maps it to the author's file.
 */
import type { Finding } from "../errors.ts";
import {
  failGapInMath,
  openSpan,
  parseInline,
  unescapedDollar,
} from "./inline.ts";
import type { BlockNode, InlineNode, InlineRoot, TextRoot } from "./nodes.ts";
import { SourceText } from "./source.ts";
import {
  asWritten,
  checkLineStart,
  fail,
  LIST_MARKER,
  quote,
  startsConstruct,
  TextSyntaxError,
  type ParseOptions,
} from "./syntax.ts";

export type TextResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly finding: Finding };

/**
 * Parses a value of the text class `text`: paragraphs, lists and display math. `options.formula` handles the LaTeX
 * of every formula (`src/math/`); without it, formulas are kept as written.
 */
export function parseText(
  value: string,
  options: ParseOptions = {},
): TextResult<TextRoot> {
  return attempt(() => {
    const [first, ...rest] = parseBlocks(value, "text", options);
    // The schema requires a non-empty value; a value of only whitespace has no block.
    if (first === undefined) fail(...EMPTY);
    return { type: "root", children: [first, ...rest] };
  });
}

/** Parses a value of the text class `inline`: the content of one paragraph. */
export function parseInlineText(
  value: string,
  options: ParseOptions = {},
): TextResult<InlineRoot> {
  return attempt(() => {
    const [block] = parseBlocks(value, "inline", options);
    if (block?.type !== "paragraph") fail(...EMPTY);
    return { type: "root", children: block.children };
  });
}

const EMPTY = [
  "text/empty",
  0,
  "the text holds only whitespace",
  "Write the text, or remove the key.",
] as const;

function attempt<T>(parse: () => T): TextResult<T> {
  try {
    return { ok: true, value: parse() };
  } catch (error) {
    if (!(error instanceof TextSyntaxError)) throw error;
    return { ok: false, finding: error.finding };
  }
}

type TextClass = "text" | "inline";

interface Line {
  /** The offset of the line's first character in the value. */
  readonly start: number;
  /** The line without its line feed. */
  readonly text: string;
}

function splitLines(value: string): Line[] {
  let start = 0;
  return value.split("\n").map((text) => {
    const line = { start, text };
    start += text.length + 1;
    return line;
  });
}

const NOT_INLINE_HINT =
  "This field is inline text: one paragraph, without a blank line, a list or display math. Join the lines, or move the rest into a text item; inline math is $…$.";

/** The block reader: one pass over the lines, with at most one open paragraph or list item. */
function parseBlocks(
  value: string,
  textClass: TextClass,
  options: ParseOptions,
): BlockNode[] {
  const lines = splitLines(value);
  const blocks: BlockNode[] = [];
  /** The open paragraph or list item: from its first content character to the end of its last line so far. */
  let open:
    { kind: "paragraph" | "item"; start: number; end: number } | undefined;
  let list: { ordered: boolean; items: InlineNode[][] } | undefined;

  const closeOpen = () => {
    if (open === undefined) return;
    const [start, end] = trimmed(value, open.start, open.end);
    const children = parseInline(value, start, end, options);
    if (open.kind === "paragraph") blocks.push({ type: "paragraph", children });
    else list?.items.push(children);
    open = undefined;
  };
  const closeList = () => {
    closeOpen();
    if (list === undefined) return;
    blocks.push({ type: "list", ordered: list.ordered, items: list.items });
    list = undefined;
  };
  /** In an inline field, only the first paragraph may begin. */
  const begin = (what: "paragraph" | "list" | "display math", at: number) => {
    if (textClass === "text") return;
    if (what === "paragraph" && blocks.length === 0) return;
    fail(
      "text/not-inline",
      at,
      what === "paragraph"
        ? "a second paragraph in a field of one paragraph"
        : `${what === "list" ? "a list" : "display math"} in a field of one paragraph`,
      NOT_INLINE_HINT,
    );
  };

  /** Lines that display math has already read. */
  let skip = 0;
  for (const [index, line] of lines.entries()) {
    if (skip > 0) {
      skip--;
      continue;
    }
    const content = line.text.trim();
    const lineEnd = line.start + line.text.length;
    const at = line.start + line.text.length - line.text.trimStart().length;
    if (content === "") {
      closeOpen();
      continue;
    }

    if (open !== undefined) checkOpenSpan(value, open.start, line, at);
    const display = displayMath(value, lines.slice(index), at);
    if (display !== undefined) {
      begin("display math", at);
      closeList();
      blocks.push({
        type: "math_display",
        ...(options.formula ?? asWritten)(display.tex, true, options.gaps),
      });
      skip = display.lines - 1;
      continue;
    }

    checkLineStart(line.text, line.start);
    const marker = LIST_MARKER.exec(line.text);
    if (marker !== null) {
      begin("list", at);
      const ordered = marker[1] !== undefined;
      if (list !== undefined && list.ordered !== ordered) closeList();
      else closeOpen();
      list ??= { ordered, items: [] };
      const number = list.items.length + 1;
      if (ordered && Number(marker[1]) !== number) {
        fail(
          "text/list-number",
          at,
          `this item is numbered ${marker[1] ?? ""}., but it is item ${number} of its list`,
          String.raw`Number the items of an ordered list 1., 2., 3. in order. To start a line with a number and a dot, write 1\.`,
        );
      }
      if (line.start + marker[0].length >= lineEnd) {
        fail(
          "text/empty",
          at,
          "an empty list item",
          "Write the item's text after the marker, or remove the line.",
        );
      }
      open = {
        kind: "item",
        start: line.start + marker[0].length,
        end: lineEnd,
      };
      continue;
    }

    if (open !== undefined) {
      open.end = lineEnd;
      continue;
    }
    closeList();
    begin("paragraph", at);
    open = { kind: "paragraph", start: line.start, end: lineEnd };
  }
  closeList();
  return blocks;
}

/**
 * Fails when `line` continues a formula or inline code that is open in the paragraph or item from `start`, and starts
 * with what would begin a block or a construct outside the grammar. `at` is where the line's content starts.
 */
function checkOpenSpan(
  value: string,
  start: number,
  line: Line,
  at: number,
): void {
  const content = line.text.trim();
  const marker = LIST_MARKER.exec(line.text)?.[0];
  const display = content.startsWith("$$");
  if (marker === undefined && !display && !startsConstruct(line.text)) return;
  const span = openSpan(value, start, line.start);
  if (span === undefined) return;
  const token = quote(marker ?? (display ? "$$" : content.charAt(0)));
  if (span === "math") {
    fail(
      "text/line-in-math",
      at,
      `a line inside a formula starts with ${token}, which would start a block`,
      String.raw`Move the line break out of the formula: break the line before the $ that opens it, or keep the formula on one line. An escape does not help: it stays in the LaTeX, where \> is a space and \| a double bar.`,
    );
  }
  fail(
    "text/line-in-code",
    at,
    `a line inside inline code starts with ${token}, which would start a block`,
    "Move the line break out of the code: break the line before the backtick that opens it, or keep the code on one line. Inside inline code an escape stays as typed.",
  );
}

/**
 * The display math that starts with the first of `lines`, if it does: a line that starts and ends with `$$`, or a
 * line that is exactly `$$` up to the next such line. `at` is where its `$$` starts; `lines` says how many lines it
 * takes.
 */
function displayMath(
  value: string,
  [first, ...after]: readonly Line[],
  at: number,
): { tex: SourceText; lines: number } | undefined {
  const content = first?.text.trim() ?? "";
  if (first === undefined || !content.startsWith("$$")) return undefined;
  if (content === "$$") {
    const closing = after.find((line) => line.text.trim() === "$$");
    if (closing === undefined) {
      fail(
        "text/unclosed-display-math",
        at,
        "$$ starts display math that is never closed",
        "End the formula with a line that is exactly $$.",
      );
    }
    const start = first.start + first.text.length + 1;
    return {
      tex: displayTex(value, start, closing.start, at),
      lines: after.indexOf(closing) + 2,
    };
  }
  if (content.length < 4 || !content.endsWith("$$")) return undefined;
  const close = at + content.length - 2;
  // A backslash before the closing $$ escapes its first $, as in inline math; the second is then a lone $.
  if (escaped(value, at + 2, close)) {
    fail(
      "text/unpaired-dollar",
      close + 1,
      "$ inside display math",
      String.raw`The \$ before it is a dollar sign, so the line does not end with $$. For a dollar sign at the end of the formula, put a space before the closing $$: \$ $$.`,
    );
  }
  return { tex: displayTex(value, at + 2, close, at), lines: 1 };
}

/** The LaTeX of display math between `start` and `end`; `at` is where its `$$` starts. */
function displayTex(
  value: string,
  start: number,
  end: number,
  at: number,
): SourceText {
  const dollar = unescapedDollar(value, start, end);
  if (dollar !== undefined) {
    fail(
      "text/unpaired-dollar",
      dollar,
      "$ inside display math",
      String.raw`Display math is delimited by $$ alone; write \$ for a dollar sign inside it.`,
    );
  }
  failGapInMath(value, start, end);
  const tex = SourceText.of(value, start, end).trim();
  if (tex.text === "") {
    fail(
      "text/empty",
      at,
      "empty display math",
      "Put LaTeX between the $$ delimiters, or remove them.",
    );
  }
  return tex;
}

/** Whether an odd run of backslashes in `[start, end)` ends at `end`, so that they escape the character there. */
function escaped(value: string, start: number, end: number): boolean {
  let backslashes = 0;
  while (
    end - backslashes > start &&
    value.charAt(end - backslashes - 1) === "\\"
  )
    backslashes++;
  return backslashes % 2 === 1;
}

/** `[start, end)` without leading and trailing whitespace. */
function trimmed(value: string, start: number, end: number): [number, number] {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(value.charAt(from))) from++;
  while (to > from && /\s/.test(value.charAt(to - 1))) to--;
  return [from, to];
}
