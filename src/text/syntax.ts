/**
 * What the text grammar's two parsers (`parse.ts`, `inline.ts`) share: the error they raise, the escapes, and the
 * Markdown and Typst constructs that lie outside the closed grammar (spec: _Grammar (closed)_, E-05).
 *
 * The grammar is closed: whatever an author might expect to work from Markdown or Typst and that the grammar lacks
 * is an error with its own `text/<name>` code and a hint, never text that is silently printed as typed or dropped.
 * Every such construct can still be written literally with a backslash escape.
 */
import type { ErrorCode, Finding } from "../errors.ts";
import type { MathFields, ResolvedReference } from "./nodes.ts";
import type { SourceText } from "./source.ts";

/**
 * What a text value does with its gaps (spec: _Gaps_, "Ownership"; _Part fields_). The IR builder reads the fields
 * in document order, so it knows before it parses a field who owns the gaps in it: every gap of the value gets that
 * `owner`, text gaps (`{{…}}`) and math gaps (`\gap{…}`) alike. A field that may hold no gap - a solution, a result,
 * the lead - passes `refuse`, and the first gap in it fails with that error, at the gap.
 */
export type GapPolicy =
  | { readonly owner: string }
  | {
      readonly refuse: {
        readonly code: ErrorCode;
        readonly message: string;
        readonly hint: string;
      };
    };

/** Fails with the refusal of `policy` at `offset`, unless the policy gives the gap an owner, which it returns. */
export function gapOwner(
  policy: GapPolicy | undefined,
  offset: number,
): string {
  if (policy === undefined) {
    // Every field the builder parses has a policy; only a test that parses gaps without one gets here.
    throw new Error("a gap was parsed without a gap policy");
  }
  if ("owner" in policy) return policy.owner;
  const { code, message, hint } = policy.refuse;
  return fail(code, offset, message, hint);
}

/**
 * What the parsers do with the LaTeX of a formula once the grammar has found it (inline `$…$` or display `$$…$$`,
 * `display` says which): the IR holds what this returns, the formula's fields beside its `type`. The normaliser
 * passes the formula normalisation, lint and gap resolution of `src/math/` here, which fails with a `math/*` error at
 * its character in the value through `fail`, and with the refusal of `gaps` at a math gap the field may not hold;
 * without one, a formula is kept as written.
 */
export type FormulaHandler = (
  tex: SourceText,
  display: boolean,
  gaps: GapPolicy | undefined,
) => MathFields;

/**
 * What the parsers do with the id of a reference, `[@id]`, which starts at `offset` in the value: the IR holds what
 * this returns beside the node's `type` and `target`. The normaliser passes the resolver of `src/ir/references.ts`,
 * which knows every target of the document before any text is parsed and fails with `lint/unknown-reference` at
 * `offset` through `fail` for an id that names none.
 */
export type ReferenceResolver = (
  target: string,
  offset: number,
) => ResolvedReference;

export interface ParseOptions {
  readonly formula?: FormulaHandler;
  /** Who owns the gaps of the value, or why it may hold none; see `GapPolicy`. */
  readonly gaps?: GapPolicy;
  /** How a reference is resolved; every field the builder parses has one. */
  readonly references?: ReferenceResolver;
}

/** A reference parsed without a resolver: every field the builder parses has one, so this is a bug. */
export const unresolved: ReferenceResolver = (target) => {
  throw new Error(`the reference [@${target}] was parsed without a resolver`);
};

/** A formula as written: the grammar's own reading, without normalisation, lint or gap resolution. */
export const asWritten: FormulaHandler = (tex) => ({ tex: tex.text });

/**
 * A grammar error at `offset` in the text value. The parsers stop at the first one: a hand-written parser that went
 * on would report the consequences of the first error as further errors. The formula lint (`src/math/`) raises its
 * `math/*` errors the same way, at the offending character of the formula.
 */
export class TextSyntaxError extends Error {
  override name = "TextSyntaxError";
  readonly finding: Finding;

  constructor(code: ErrorCode, offset: number, message: string, hint: string) {
    super(message);
    this.finding = { code, offset, message, hint };
  }
}

export function fail(
  code: ErrorCode,
  offset: number,
  message: string,
  hint: string,
): never {
  throw new TextSyntaxError(code, offset, message, hint);
}

/** The characters a backslash makes literal, as in CommonMark: every ASCII punctuation character. */
const ASCII_PUNCTUATION = new Set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~");

export const isEscapable = (char: string | undefined): char is string =>
  char !== undefined && ASCII_PUNCTUATION.has(char);

export const isWhitespace = (char: string | undefined): boolean =>
  char !== undefined && /\s/.test(char);

/** Gap openers that would expose answers in literal strings and inline code. */
export const GAP_LIKE = /\{\{|\\gap\s*[[{]/;

/** Author text quoted in a message, its whitespace folded, so the message stays on its one line. */
export const quote = (text: string): string =>
  `"${text.trim().replace(/\s+/g, " ")}"`;

/** `text/backslash` at `offset`: a backslash that escapes nothing. */
export function failBackslash(offset: number, next: string | undefined): never {
  const what =
    next === undefined || next === "\n"
      ? "at the end of a line"
      : `before "${next}"`;
  return fail(
    "text/backslash",
    offset,
    `a backslash ${what} escapes nothing`,
    String.raw`A backslash makes ASCII punctuation literal, such as \$, \* or \{; write \\ for a backslash itself. LaTeX commands belong in math: $\frac{a}{b}$. A line break inside a paragraph is not supported: start a new paragraph with a blank line.`,
  );
}

/** The start of a list item: `- ` or `1. `; the number is the first group. */
export const LIST_MARKER = /^(?:-|(\d+)\.)(?:[ \t]+|$)/;

/** A construct outside the grammar that is recognised by how a line starts. */
interface LineConstruct {
  readonly pattern: RegExp;
  readonly code: ErrorCode;
  readonly message: string;
  readonly hint: string;
}

/**
 * Checked on every line, in this order (a `* * *` rule is no list item, a `- - -` rule no nested list). The patterns
 * allow leading whitespace, so an indented construct is caught too.
 */
const LINE_CONSTRUCTS: readonly LineConstruct[] = [
  {
    pattern: /^\s*#{1,6}(?:[ \t]|$)/,
    code: "text/heading",
    message: "a Markdown heading is not part of the text grammar",
    hint: String.raw`Use a heading item (- heading: …) between the items, or **bold** text. To start a line with #, write \#.`,
  },
  {
    pattern: /^\s*=+\s*$/,
    code: "text/heading",
    message: "a line of = underlines a Markdown heading",
    hint: String.raw`Use a heading item (- heading: …) between the items. To start a line with =, write \=.`,
  },
  {
    pattern: /^\s*(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/,
    code: "text/thematic-break",
    message: "a horizontal rule is not part of the text grammar",
    hint: String.raw`Separate paragraphs with a blank line; a page break is a break item (- break: []). To start a line with -, write \-.`,
  },
  {
    pattern: /^\s*>/,
    code: "text/blockquote",
    message: "a Markdown block quote is not part of the text grammar",
    hint: String.raw`Write the text as a paragraph. To start a line with >, write \>.`,
  },
  {
    pattern: /^\s*(?:```|~~~)/,
    code: "text/code-block",
    message: "a fenced code block is not part of the text grammar",
    hint: "Inline code is one backtick on each side: `x`. Code on lines of its own goes in a code item.",
  },
  {
    // A line that starts with a bar, or a delimiter row such as `--- | :-:`.
    pattern: /^\s*(?:\||:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)+\|?[ \t]*$)/,
    code: "text/table",
    message: "a Markdown table is not part of the text grammar",
    hint: String.raw`A table is a table item (- table: { head, rows }), not text. To start a line with |, write \|.`,
  },
  {
    pattern: /^\s*\[[^\]]+\]:/,
    code: "text/link-definition",
    message: "a Markdown link definition is not part of the text grammar",
    hint: String.raw`Write links inline: [text](https://…). To start a line with [, write \[.`,
  },
  {
    pattern: /^\s*(?:[*+]|\d+\))(?:[ \t]|$)/,
    code: "text/list-marker",
    message: "this list marker is not part of the text grammar",
    hint: String.raw`List items start with "- " or "1. ". To start a line with *, + or 1), write \*, \+ or 1\).`,
  },
  {
    pattern: /^\s+(?:-|\d+\.)(?:[ \t]|$)/,
    code: "text/nested-list",
    message: "an indented list item: lists are flat",
    hint: String.raw`Start every list item at the beginning of its line with "- " or "1. ". To start a line with - and a space, write \-.`,
  },
];

/** Whether `line` starts with a construct outside the grammar. */
export const startsConstruct = (line: string): boolean =>
  LINE_CONSTRUCTS.some(({ pattern }) => pattern.test(line));

/** Fails with the construct that `line` (starting at `offset` in the value) starts with, if any. */
export function checkLineStart(line: string, offset: number): void {
  const construct = LINE_CONSTRUCTS.find(({ pattern }) => pattern.test(line));
  if (construct === undefined) return;
  const indent = line.length - line.trimStart().length;
  fail(construct.code, offset + indent, construct.message, construct.hint);
}
