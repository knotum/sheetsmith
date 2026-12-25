/**
 * The inline grammar (spec: _Grammar (closed)_): strong, emphasis, inline code, inline math, gaps, references and
 * links in the content of one paragraph or list item. A hand-written scanner over the text value, so every error
 * points at the exact character in the value, which `src/yaml/scalar.ts` maps to the file.
 *
 * The rules, where the spec leaves a choice:
 * - A single line break is a space; the whitespace around it collapses into that one space.
 * - `*` and `**` open when the next character is not whitespace and close when the one before is not; one that can
 *   do neither is literal (`2 * 3`), as in CommonMark. An opened one must close within the paragraph.
 * - Every unescaped `$` delimits math, also inside strong and emphasis; a backslash inside math escapes the next
 *   character from ending it and stays in the LaTeX (`\$`, `\\`). An unescaped `{{` inside math is an error: LaTeX
 *   would read a text gap as a group and print its answer. Inline code is literal and refuses gap openers.
 * - A `[` that is neither `[@id]` nor the start of `[text](url)` is literal, as in CommonMark; so is one that a `*`
 *   or `**` closes over (`*the interval [0, 1)*`), or that an emphasis crosses (`[a *b] c*`).
 * - The answer of a gap is literal text: escapes work, markup does not, and math in it is an error (a formula
 *   answer is a math gap, `\gap{…}`). Its owner comes from the caller (`GapPolicy`), as does the error for a gap in
 *   a field that may hold none.
 * - A reference's id must have the form of an id (`text/reference`); what it names, and how it prints, comes from
 *   the caller (`ReferenceResolver`), which also reports an id that names nothing, at the id.
 */
import { idPattern } from "../schema/shared.ts";
import {
  DEFAULT_GAP_WIDTH,
  gapWidth,
  httpsUrl,
  type GapWidth,
  type InlineNode,
} from "./nodes.ts";
import { SourceText } from "./source.ts";
import {
  asWritten,
  fail,
  failBackslash,
  GAP_LIKE,
  gapOwner,
  isEscapable,
  isWhitespace,
  quote,
  unresolved,
  type FormulaHandler,
  type GapPolicy,
  type ParseOptions,
  type ReferenceResolver,
} from "./syntax.ts";

/** An open `**`, `*` or `[`: where it starts and what it holds so far. */
interface Container {
  readonly kind: "strong" | "emph" | "bracket";
  readonly offset: number;
  readonly children: InlineNode[];
}

const DELIMITERS = { strong: "**", emph: "*" } as const;

/** The answer or an option of a gap: its text with escapes resolved, and its place in the value. */
interface Segment {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** A line break and the whitespace around it, inside a code span, a formula or a gap answer: one space. */
const LINE_BREAK = /[ \t]*\n[ \t]*/g;
const foldLines = (raw: string): string => raw.replace(LINE_BREAK, " ");

/** Parses `source.slice(start, end)`, which holds no blank line and no leading or trailing whitespace. */
export function parseInline(
  source: string,
  start: number,
  end: number,
  options: ParseOptions = {},
): InlineNode[] {
  return new InlineParser(source, start, end, options).parse();
}

class InlineParser {
  private readonly root: InlineNode[] = [];
  private readonly stack: Container[] = [];
  /** Literal text not yet added as a node. */
  private buffer = "";
  /** Where each node that is not text starts, for errors found after it was made. */
  private readonly offsets = new WeakMap<InlineNode, number>();
  private readonly source: string;
  private readonly start: number;
  private readonly end: number;
  private readonly formula: FormulaHandler;
  private readonly gaps: GapPolicy | undefined;
  private readonly references: ReferenceResolver;
  private index: number;

  constructor(
    source: string,
    start: number,
    end: number,
    options: ParseOptions,
  ) {
    this.source = source;
    this.start = start;
    this.end = end;
    this.formula = options.formula ?? asWritten;
    this.gaps = options.gaps;
    this.references = options.references ?? unresolved;
    this.index = start;
  }

  parse(): InlineNode[] {
    while (this.index < this.end) this.step();
    this.flush();
    this.unwind();
    return mergeText(this.root);
  }

  private char(offset: number): string | undefined {
    return offset < this.end ? this.source.charAt(offset) : undefined;
  }

  private step(): void {
    const at = this.index;
    const char = this.source.charAt(at);
    const next = this.char(at + 1);
    switch (char) {
      case "\\":
        if (!isEscapable(next)) failBackslash(at, next);
        this.buffer += next;
        this.index += 2;
        return;
      case "\n":
        this.buffer = `${this.buffer.replace(/[ \t]+$/, "")} `;
        this.index++;
        while (this.char(this.index) === " " || this.char(this.index) === "\t")
          this.index++;
        return;
      case "*":
        this.delimiter(at);
        return;
      case "`":
        this.code(at);
        return;
      case "$":
        this.math(at);
        return;
      case "{":
        if (next === "{") this.gap(at);
        else this.literal(char);
        return;
      case "[":
        this.openBracket(at, next);
        return;
      case "]":
        this.closeBracket(at);
        return;
      default:
        this.foreign(at, char, next);
        this.literal(char);
    }
  }

  private literal(text: string): void {
    this.buffer += text;
    this.index += text.length;
  }

  private get children(): InlineNode[] {
    return this.stack.at(-1)?.children ?? this.root;
  }

  private flush(): void {
    if (this.buffer === "") return;
    this.children.push({ type: "text", value: this.buffer });
    this.buffer = "";
  }

  private add(node: InlineNode, offset: number): void {
    this.flush();
    this.children.push(node);
    this.offsets.set(node, offset);
  }

  /** Characters that start a construct of Markdown or Typst outside the grammar. */
  private foreign(at: number, char: string, next: string | undefined): void {
    if (char === "!" && next === "[") {
      fail(
        "text/image",
        at,
        "a Markdown image is not part of the text grammar",
        String.raw`Images are figure items (- figure: { src, alt, … }). For a literal ! before [, write \!.`,
      );
    }
    if (char === "<" && next !== undefined && /[A-Za-z/!?]/.test(next)) {
      fail(
        "text/html",
        at,
        "HTML is not part of the text grammar",
        String.raw`Write the text without tags; a link is [text](https://…). For a literal <, write \<; a comparison belongs in math: $a < b$.`,
      );
    }
    if (char === "#" && next !== undefined && /[A-Za-z_([{]/.test(next)) {
      fail(
        "text/raw-typst",
        at,
        "raw Typst is not part of the text grammar",
        String.raw`Content never sets style or calls functions; the theme does. For a literal # before a letter or bracket, write \#.`,
      );
    }
    if (char === "_") {
      const before = at > this.start ? this.source.charAt(at - 1) : undefined;
      const opensEmphasis =
        (before === undefined || /[\s\p{P}\p{S}]/u.test(before)) &&
        next !== undefined &&
        !isWhitespace(next);
      if (opensEmphasis) {
        fail(
          "text/underscore",
          at,
          "_ at the start of a word would be Markdown emphasis, which this grammar writes *…*",
          String.raw`Write emphasis as *text*. For a literal underscore at the start of a word, write \_; an index belongs in math: $x_1$.`,
        );
      }
    }
  }

  /** `*` or `**`: closes the innermost open one, opens one, or is literal. */
  private delimiter(at: number): void {
    const double = this.char(at + 1) === "*";
    const before = at > this.start ? this.source.charAt(at - 1) : undefined;
    const canClose = before !== undefined && !isWhitespace(before);
    // The innermost open `*` or `**`; a `[` above it that is still open stays literal, as in CommonMark.
    const depth = this.stack.findLastIndex(({ kind }) => kind !== "bracket");
    const opener = this.stack[depth];
    if (canClose && opener !== undefined) {
      if (opener.kind === "emph" || (double && opener.kind === "strong")) {
        this.literalBrackets(depth + 1);
        this.close(opener, opener.kind === "emph" ? 1 : 2);
        return;
      }
    }
    const width = double ? 2 : 1;
    const after = this.char(at + width);
    if (after === undefined || isWhitespace(after)) {
      this.literal("*".repeat(width));
      return;
    }
    this.flush();
    this.stack.push({
      kind: double ? "strong" : "emph",
      offset: at,
      children: [],
    });
    this.index += width;
  }

  private close(container: Container, width: number): void {
    this.flush();
    this.stack.pop();
    const kind = container.kind === "strong" ? "strong" : "emph";
    if (container.children.length === 0) {
      fail(
        "text/empty",
        container.offset,
        `empty ${kind === "strong" ? "strong text" : "emphasis"}`,
        String.raw`Put text between the delimiters, or escape them: \*.`,
      );
    }
    this.add(
      { type: kind, children: mergeText(container.children) },
      container.offset,
    );
    this.index += width;
  }

  /** `` `code` ``: literal up to the next backtick. */
  private code(at: number): void {
    if (this.char(at + 1) === "`") {
      fail(
        "text/code-block",
        at,
        "a run of backticks: inline code is one backtick on each side",
        "Write inline code as `x`; a literal backtick is \\`. Code on lines of its own goes in a code item.",
      );
    }
    const close = this.source.indexOf("`", at + 1);
    if (close === -1 || close >= this.end) {
      fail(
        "text/unclosed",
        at,
        "inline code is never closed",
        "Close it with a second backtick in the same paragraph, or write \\` for a literal backtick.",
      );
    }
    const raw = this.source.slice(at + 1, close);
    const gap = GAP_LIKE.exec(raw);
    if (gap !== null) {
      fail(
        "text/gap-in-code",
        at + 1 + gap.index,
        "a gap in inline code would print its answer",
        String.raw`In a prompt or table cell, move {{…}} or $\gap{…}$ outside the backticks. For two literal braces, use { { if the language allows a space.`,
      );
    }
    const value = foldLines(raw);
    if (value.trim() === "") {
      fail(
        "text/empty",
        at,
        "empty inline code",
        "Put the code between the backticks, or write \\` for a literal backtick.",
      );
    }
    this.add({ type: "code", value }, at);
    this.index = close + 1;
  }

  /** `$tex$`: every unescaped `$` delimits; a backslash keeps the next character from closing. */
  private math(at: number): void {
    if (this.char(at + 1) === "$") {
      fail(
        "text/misplaced-display-math",
        at,
        "$$ inside a line: display math stands on its own line",
        "Write display math as a line $$ … $$, or between two lines that are exactly $$. Inline math is $…$.",
      );
    }
    const close = unescapedDollar(this.source, at + 1, this.end);
    if (close === undefined) {
      fail(
        "text/unpaired-dollar",
        at,
        "$ starts a formula that is never closed",
        String.raw`Close the formula with a second $ in the same paragraph, or write \$ for a dollar sign.`,
      );
    }
    failGapInMath(this.source, at + 1, close);
    const tex = SourceText.of(this.source, at + 1, close)
      .replace(LINE_BREAK, () => " ")
      .trim();
    if (tex.text === "") {
      fail(
        "text/empty",
        at,
        "empty formula",
        String.raw`Put LaTeX between the dollar signs, or write \$ for a dollar sign.`,
      );
    }
    this.add({ type: "math", ...this.formula(tex, false, this.gaps) }, at);
    this.index = close + 1;
  }

  /** `{{answer}}` or `{{answer | width=l}}`: a bare `|` separates the answer from the options. */
  private gap(at: number): void {
    const segments: Segment[] = [];
    let text = "";
    let segmentStart = at + 2;
    let offset = segmentStart;
    for (;;) {
      if (offset >= this.end) {
        fail(
          "text/unclosed",
          at,
          "a gap {{ is never closed",
          String.raw`Close the gap with }} in the same paragraph, or write \{ for a literal brace.`,
        );
      }
      const char = this.source.charAt(offset);
      const next = this.char(offset + 1);
      if (char === "}" && next === "}") break;
      if (char === "\\") {
        if (!isEscapable(next)) failBackslash(offset, next);
        text += next;
        offset += 2;
        continue;
      }
      if (char === "|") {
        segments.push({ text, start: segmentStart, end: offset });
        text = "";
        segmentStart = offset + 1;
      } else if (char === "{" && next === "{") {
        fail(
          "text/gap-answer",
          offset,
          "a gap cannot hold another gap",
          String.raw`Close the first gap with }} before the next one starts. A literal brace in an answer is \{.`,
        );
      } else if (char === "$" && segments.length === 0) {
        fail(
          "text/gap-answer",
          offset,
          "$ in the answer of a text gap",
          String.raw`The answer of a text gap is plain text. A formula answer is a math gap inside math: $U = \gap{…}$. A literal dollar sign is \$.`,
        );
      } else {
        text += char;
      }
      offset++;
    }
    segments.push({ text, start: segmentStart, end: offset });
    const [answer, ...options] = segments;
    const value = foldLines(answer?.text ?? "").trim();
    if (value === "") {
      fail(
        "text/empty",
        at,
        "a gap without an answer",
        "Write the answer inside the braces, such as {{induction}}: the solution variant prints it and the key lists it.",
      );
    }
    const width = this.widthOf(options);
    this.add(
      { type: "gap", answer: value, width, owner: gapOwner(this.gaps, at) },
      at,
    );
    this.index = offset + 2;
  }

  /** The `width` of a gap from its options, or the default. */
  private widthOf(options: readonly Segment[]): GapWidth {
    let width: GapWidth | undefined;
    for (const option of options) {
      const raw = this.source.slice(option.start, option.end);
      const match = /^\s*width\s*=\s*(.*?)\s*$/d.exec(raw);
      if (match === null || width !== undefined) {
        fail(
          "text/gap-option",
          option.start + raw.length - raw.trimStart().length,
          match === null
            ? `unknown gap option ${quote(raw)}`
            : "a gap takes one width",
          String.raw`A gap is {{answer}} or {{answer | width=l}}. A vertical bar inside the answer is \|.`,
        );
      }
      const value = match[1] ?? "";
      const parsed = gapWidth.safeParse(value);
      if (!parsed.success) {
        fail(
          "text/gap-width",
          option.start + (match.indices?.[1]?.[0] ?? 0),
          `${quote(value)} is not a gap width`,
          "The width is s (25 mm), m (45 mm, the default), l (80 mm), line (the rest of the line) or a length such as 30mm.",
        );
      }
      width = parsed.data;
    }
    return width ?? DEFAULT_GAP_WIDTH;
  }

  /** `[[` is reserved, `[@id]` is a reference, any other `[` may start a link's text. */
  private openBracket(at: number, next: string | undefined): void {
    if (next === "[") {
      fail(
        "text/parameter",
        at,
        "[[…]] is reserved for parameters, which a later version adds",
        String.raw`For literal brackets, write \[[.`,
      );
    }
    if (next === "@") {
      this.reference(at);
      return;
    }
    this.flush();
    this.stack.push({ kind: "bracket", offset: at, children: [] });
    this.index++;
  }

  private reference(at: number): void {
    const close = this.source.indexOf("]", at);
    if (close === -1 || close >= this.end) {
      fail(
        "text/unclosed",
        at,
        "a reference [@ is never closed",
        String.raw`Write a reference as [@id]. For a literal [, write \[.`,
      );
    }
    const target = this.source.slice(at + 2, close);
    if (!idPattern.test(target)) {
      fail(
        "text/reference",
        at + 2,
        `${quote(target)} is not an id`,
        "A reference is [@id] with the id of a problem, part or figure, such as [@pendulum]: lower case letters, digits and single hyphens, one id per brackets.",
      );
    }
    this.add({ type: "ref", target, ...this.references(target, at + 2) }, at);
    this.index = close + 1;
  }

  /**
   * `]`: ends a link's text when `(url)` follows; otherwise the brackets are literal, also when an emphasis opened
   * between them is still open (`[a *b] c*`).
   */
  private closeBracket(at: number): void {
    const depth = this.stack.findLastIndex(({ kind }) => kind === "bracket");
    const bracket = this.stack[depth];
    if (bracket === undefined) {
      this.literal("]");
      return;
    }
    this.flush();
    if (this.char(at + 1) !== "(") {
      this.stack.splice(depth, 1);
      (this.stack[depth - 1]?.children ?? this.root).push(
        { type: "text", value: "[" },
        ...bracket.children,
      );
      this.literal("]");
      return;
    }
    const top = this.stack.at(-1);
    if (top !== bracket && top !== undefined) {
      fail(
        "text/unclosed",
        top.offset,
        `${DELIMITERS[top.kind === "strong" ? "strong" : "emph"]} is not closed before the ] of the link that follows`,
        String.raw`Close it inside the link's brackets, or write \* for a literal asterisk.`,
      );
    }
    this.stack.pop();
    this.link(bracket, at + 1);
  }

  /** `(url)` after a link's text, which starts at `bracket`. */
  private link(bracket: Container, open: number): void {
    const close = closingParenthesis(this.source, open, this.end);
    if (close === undefined) {
      fail(
        "text/unclosed",
        open,
        "the address of a link is never closed",
        "Write a link as [text](https://…), with the address in round brackets.",
      );
    }
    const url = this.source.slice(open + 1, close);
    if (!httpsUrl.test(url) || !URL.canParse(url)) {
      fail(
        "text/link-url",
        open + 1,
        // Quoted as typed, not trimmed: a space around the address is the error.
        `${JSON.stringify(url)} is not an https address`,
        "A link is [text](https://…): the address starts with https:// and holds no spaces.",
      );
    }
    if (bracket.children.length === 0) {
      fail(
        "text/empty",
        bracket.offset,
        "a link without text",
        "Write the text the link is printed as between the brackets: [text](https://…).",
      );
    }
    this.insideLink(bracket.children);
    this.add(
      { type: "link", url, children: mergeText(bracket.children) },
      bracket.offset,
    );
    this.index = close + 1;
  }

  /** Fails on a link, reference or gap in a link's text, at any depth. */
  private insideLink(children: readonly InlineNode[]): void {
    for (const child of children) {
      if (
        child.type === "link" ||
        child.type === "ref" ||
        child.type === "gap"
      ) {
        fail(
          "text/inside-link",
          this.offsets.get(child) ?? this.start,
          `a ${child.type === "ref" ? "reference" : child.type} inside the text of a link`,
          "The text of a link holds no link, reference or gap: move it out of the brackets.",
        );
      }
      if (child.type === "strong" || child.type === "emph") {
        this.insideLink(child.children);
      }
    }
  }

  /** At the end: an open `*` or `**` is an error; an open `[` was literal. */
  private unwind(): void {
    const unclosed = this.stack.find(({ kind }) => kind !== "bracket");
    if (unclosed !== undefined) {
      const delimiter =
        DELIMITERS[unclosed.kind === "strong" ? "strong" : "emph"];
      fail(
        "text/unclosed",
        unclosed.offset,
        `${delimiter} is never closed`,
        String.raw`Close it with ${delimiter} in the same paragraph, or write \* for a literal asterisk.`,
      );
    }
    this.literalBrackets(0);
  }

  /** Turns the open `[` above `depth` on the stack into literal text, innermost first. */
  private literalBrackets(depth: number): void {
    this.flush();
    while (this.stack.length > depth) {
      const bracket = this.stack.pop();
      this.children.push(
        { type: "text", value: "[" },
        ...(bracket?.children ?? []),
      );
    }
  }
}

/** The first `$` in `source.slice(from, end)` that no backslash escapes. */
export function unescapedDollar(
  source: string,
  from: number,
  end: number,
): number | undefined {
  for (let offset = from; offset < end; offset++) {
    const char = source.charAt(offset);
    if (char === "\\") offset++;
    else if (char === "$") return offset;
  }
  return undefined;
}

/**
 * Fails on an unescaped `{{` in the LaTeX `source.slice(start, end)`. LaTeX reads it as a group, so a text gap there
 * would print its answer in every variant.
 */
export function failGapInMath(
  source: string,
  start: number,
  end: number,
): void {
  for (let offset = start; offset < end - 1; offset++) {
    const char = source.charAt(offset);
    if (char === "\\") offset++;
    else if (char === "{" && source.charAt(offset + 1) === "{") {
      fail(
        "text/gap-in-math",
        offset,
        "{{ inside math: a text gap cannot stand in a formula, and LaTeX would print its answer",
        String.raw`A gap inside a formula is a math gap, such as $v = \gap{s / t}$. For a LaTeX group inside a group, write { { with a space.`,
      );
    }
  }
}

/**
 * The span that is still open at `end` when `source` is read from `start` by the rules of this scanner: a formula or
 * inline code, where a backslash escape does not make a character literal. A gap is no such span: escapes work in it.
 * The address of a link and the id of a reference are read past as the parser reads them, so a `$` or backtick in
 * them opens nothing.
 */
export function openSpan(
  source: string,
  start: number,
  end: number,
): "math" | "code" | undefined {
  let span: "math" | "code" | "gap" | undefined;
  /** The `[` read so far that may still start a link's text. */
  let brackets = 0;
  for (let offset = start; offset < end; offset++) {
    const char = source.charAt(offset);
    const pair = char + source.charAt(offset + 1);
    if (span === "code") {
      if (char === "`") span = undefined;
      continue;
    }
    if (char === "\\") {
      offset++;
    } else if (span === "math") {
      if (char === "$") span = undefined;
    } else if (span === "gap") {
      if (pair === "}}") {
        span = undefined;
        offset++;
      }
    } else if (char === "`") {
      span = "code";
    } else if (char === "$") {
      span = "math";
    } else if (pair === "{{") {
      span = "gap";
      offset++;
    } else if (pair === "[@") {
      const close = source.indexOf("]", offset);
      if (close !== -1 && close < end) offset = close;
    } else if (char === "[") {
      brackets++;
    } else if (char === "]" && brackets > 0) {
      brackets--;
      const close =
        pair === "](" ? closingParenthesis(source, offset + 1, end) : undefined;
      if (close !== undefined) offset = close;
    }
  }
  return span === "gap" ? undefined : span;
}

/**
 * The `)` that closes the `(` at `open`, counting nested pairs, so an address such as `https://…/Wave_(physics)`
 * keeps its own brackets.
 */
function closingParenthesis(
  source: string,
  open: number,
  end: number,
): number | undefined {
  let depth = 0;
  for (let offset = open + 1; offset < end; offset++) {
    const char = source.charAt(offset);
    if (char === "(") depth++;
    else if (char === ")" && depth-- === 0) return offset;
  }
  return undefined;
}

/** Joins neighbouring text nodes, which literal brackets and escapes leave behind. */
function mergeText(nodes: readonly InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = [];
  for (const node of nodes) {
    const last = merged.at(-1);
    if (node.type === "text" && last?.type === "text") {
      merged[merged.length - 1] = {
        type: "text",
        value: last.value + node.value,
      };
    } else {
      merged.push(node);
    }
  }
  return merged;
}
