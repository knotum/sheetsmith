/**
 * The YAML lint rules of the spec (_YAML conventions_), apart from `yaml/syntax` (`syntax.ts`). Each guards against
 * YAML that loads without an error but not as the author meant it: a `#` that cuts text off, `"\frac"` that loads a
 * form feed, an anchor that makes one value stand for another, a character nobody can see. They read the source and
 * the syntax tree, never the loaded values, so every finding points at the character that causes it.
 */
import type { ErrorCode } from "../errors.ts";
import type { Leaf } from "./tokens.ts";

/** A lint result before it is placed in a file: `offset` is the index of the offending character in the source. */
export interface Finding {
  readonly code: ErrorCode;
  readonly offset: number;
  readonly message: string;
  readonly hint: string;
}

const LINE_FEED = 0x0a;
const TAB = 0x09;

/** C0 controls, DEL and C1 controls: Unicode's general category Cc. */
const isControl = (code: number): boolean =>
  code < 0x20 || (code >= 0x7f && code <= 0x9f);

const CHARACTER_NAMES: Readonly<Record<number, string>> = {
  0x00: "null character",
  0x08: "backspace",
  0x09: "tab",
  0x0b: "vertical tab",
  0x0c: "form feed",
  0x0d: "carriage return",
  0x1b: "escape",
  0x7f: "delete",
};

const codePoint = (code: number): string =>
  `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;

function controlHint(code: number): string {
  if (code === TAB) {
    return "Indent and separate with spaces; a tab is allowed only inside a block scalar (`|` or `>`).";
  }
  if (code === 0x0d) {
    return "Save the file with LF line endings; a carriage return is not allowed.";
  }
  return "Delete it: it is invisible in most editors and usually comes with text copied out of a PDF or a word processor.";
}

/**
 * `yaml/control-character`: any control character other than a line feed, and a tab outside a block scalar's body.
 * One finding per distinct character, at its first occurrence: a file saved with CRLF line endings gets one error,
 * not one per line.
 *
 * @param blockBodies the bodies of the file's block scalars, where a tab is text
 */
export function controlCharacters(
  source: string,
  blockBodies: readonly Leaf[],
): Finding[] {
  const insideBlockBody = (offset: number) =>
    blockBodies.some(
      (body) =>
        offset >= body.offset && offset < body.offset + body.source.length,
    );
  const seen = new Map<number, { offset: number; count: number }>();
  for (let offset = 0; offset < source.length; offset++) {
    const code = source.charCodeAt(offset);
    if (!isControl(code) || code === LINE_FEED) continue;
    if (code === TAB && insideBlockBody(offset)) continue;
    const first = seen.get(code);
    if (first === undefined) seen.set(code, { offset, count: 1 });
    else first.count++;
  }
  return [...seen].map(([code, { offset, count }]) => {
    const name = CHARACTER_NAMES[code] ?? "control character";
    const what =
      code === TAB
        ? "tab outside a block scalar"
        : `${name} (${codePoint(code)})`;
    const more = count > 1 ? `; ${count - 1} more in this file` : "";
    return {
      code: "yaml/control-character",
      offset,
      message: `${what}${more}`,
      hint: controlHint(code),
    };
  });
}

/** The rules that read the syntax tree; run only on a file without syntax errors. */
export function lintTree(tokens: readonly Leaf[]): Finding[] {
  return tokens.flatMap((token, index) => [
    ...doubleQuotedBackslash(token),
    ...commentAfterText(tokens, index),
    ...anchorOrTag(token),
  ]);
}

/**
 * `yaml/double-quoted-backslash`: a double-quoted scalar whose source holds a backslash or `$`. In double quotes a
 * backslash starts an escape, so `"\frac"` loads a form feed; `$` marks math, which needs backslashes sooner or later.
 */
function doubleQuotedBackslash(token: Leaf): Finding[] {
  if (token.type !== "double-quoted-scalar") return [];
  const index = token.source.search(/[\\$]/);
  if (index === -1) return [];
  const char = token.source.charAt(index);
  return [
    {
      code: "yaml/double-quoted-backslash",
      offset: token.offset + index,
      message: `"${char}" in a double-quoted string`,
      hint:
        char === "\\"
          ? 'Use single quotes or a block scalar (`|`): in double quotes a backslash starts a YAML escape, so "\\frac" loads a form feed.'
          : "Write text with math in single quotes or a block scalar (`|`), where a backslash stays a backslash.",
    },
  ];
}

/**
 * `yaml/comment-after-text`: a comment after a plain scalar on the same line. `Use method #2` loads as "Use method";
 * the author almost always meant the `#` as text.
 */
function commentAfterText(tokens: readonly Leaf[], index: number): Finding[] {
  if (tokens[index]?.type !== "scalar") return [];
  let next = index + 1;
  while (tokens[next]?.type === "space") next++;
  const comment = tokens[next];
  if (comment?.type !== "comment") return [];
  return [
    {
      code: "yaml/comment-after-text",
      offset: comment.offset,
      message: `"${comment.source}" after unquoted text is a YAML comment and is dropped`,
      hint: "If the `#` belongs to the text, put the text in single quotes or a block scalar (`|`); otherwise move the comment to its own line.",
    },
  ];
}

const PROPERTY_KINDS: Readonly<Record<string, string>> = {
  anchor: "anchor",
  alias: "alias",
  tag: "tag",
};

/** `yaml/anchor-or-tag`: any anchor (`&a`), alias (`*a`) or tag (`!t`). A document says every value in full. */
function anchorOrTag(token: Leaf): Finding[] {
  const kind = PROPERTY_KINDS[token.type];
  if (kind === undefined) return [];
  return [
    {
      code: "yaml/anchor-or-tag",
      offset: token.offset,
      message: `YAML ${kind} "${token.source}" is not allowed`,
      hint: "Write the value out in full. If the text itself starts with `*`, `&` or `!`, put it in single quotes or a block scalar (`|`).",
    },
  ];
}
