/**
 * `yaml/syntax`: the parser's first error or warning as a finding with a hint. Most YAML syntax errors in a worksheet
 * come from text that YAML reads as structure: a colon followed by a space, or a value that starts with `{`, `[`,
 * `*`, `&`, `!`, `@` or a backtick and goes on as text. For those the finding points at that character and the hint
 * says to use a block scalar, where every character is text. Every other error, a typo in a flow map or list the
 * author meant among them, keeps the parser's position.
 */
import type { ErrorCode as YamlErrorCode, YAMLError } from "yaml";

import type { ErrorCode } from "../errors.ts";
import type { Finding } from "./lint.ts";
import type { Leaf } from "./tokens.ts";

/**
 * Parser complaints that a lint rule reports more precisely (escapes in double quotes; anchors, aliases and tags),
 * so they do not count as syntax errors: the file goes on to lint.
 */
const COVERED_BY_LINT: ReadonlySet<YamlErrorCode> = new Set([
  "BAD_DQ_ESCAPE",
  "BAD_ALIAS",
  "ALIAS_PROPS",
  "BAD_PROP_ORDER",
  "MULTIPLE_ANCHORS",
  "MULTIPLE_TAGS",
  "TAG_RESOLVE_FAILED",
]);

const BLOCK_SCALAR_HINT =
  "Put the text in a block scalar: write `|` after the key and the text on the following lines, indented; there every character is text.";

const GENERIC_HINT =
  "Fix the YAML at this position. Text with colons, quotes or brackets is safest in a block scalar (`|`).";

const FLOW_HINT =
  "Check the brackets: a flow map is `{ key: value, key: value }` and a flow list `[a, b]`, with a comma between entries and each bracket closed once. For text, use a block scalar (`|`).";

const HINTS: Partial<Record<YamlErrorCode, string>> = {
  DUPLICATE_KEY: "Each key may appear once in a map: remove or rename one.",
  MULTIPLE_DOCS:
    "A file holds one YAML document: remove the `---` line and what follows it, or move that part to its own file.",
  BAD_INDENT:
    "Check the indentation: the items of one map or list start in the same column, nested ones further right, with spaces.",
};

/**
 * Characters that make the start of a plain value YAML syntax: what YAML makes of them, and the parser error that
 * text after them yields. `{`, `[`, `*`, `&` and `!` start a node that ends before the text, so the text is an
 * unexpected token; `@` and the backtick cannot start a value at all.
 */
const STRUCTURE_STARTS: Readonly<
  Record<string, { readonly reading: string; readonly error: YamlErrorCode }>
> = {
  "{": { reading: "starts a map", error: "UNEXPECTED_TOKEN" },
  "[": { reading: "starts a list", error: "UNEXPECTED_TOKEN" },
  "*": { reading: "starts an alias", error: "UNEXPECTED_TOKEN" },
  "&": { reading: "starts an anchor", error: "UNEXPECTED_TOKEN" },
  "!": { reading: "starts a tag", error: "UNEXPECTED_TOKEN" },
  "@": { reading: "is reserved", error: "BAD_SCALAR_START" },
  "`": { reading: "is reserved", error: "BAD_SCALAR_START" },
};

/** Characters that belong to a flow collection: an error there is a slip in a map or list the author meant. */
const FLOW_INDICATORS = new Set(["{", "}", "[", "]", ","]);

/**
 * The start of the value on the line around `offset`: past the indentation, any `- ` list markers and a `key: `.
 * Keys that start with structure characters are not skipped, so `{a: 1} b` yields the `{`.
 */
const VALUE_START =
  /^ *(?:- +)*(?:(?:[^\s#'"{}[\]*&!@`-][^#\n]*?|'[^'\n]*'|"(?:[^"\\\n]|\\.)*") *: +)?/;

/**
 * The first of the parser's errors and warnings, as a finding. Only the first is reported: after a syntax error the
 * parser's recovery is poor, and the errors after it mostly follow from it (one stray bracket can yield a dozen).
 */
export function syntaxFinding(
  problems: readonly YAMLError[],
  source: string,
  tree: readonly Leaf[],
): Finding | undefined {
  let first: YAMLError | undefined;
  for (const problem of problems) {
    if (COVERED_BY_LINT.has(problem.code)) continue;
    if (first === undefined || problem.pos[0] < first.pos[0]) first = problem;
  }
  return first === undefined ? undefined : describe(first, source, tree);
}

function describe(
  problem: YAMLError,
  source: string,
  tree: readonly Leaf[],
): Finding {
  const code: ErrorCode = "yaml/syntax";
  const at = problem.pos[0];

  // `Note: the period` as a value: YAML reads `Note` as the key of a nested map. Point at the colon.
  if (problem.code === "BLOCK_AS_IMPLICIT_KEY") {
    const colon = source.slice(at).search(/:(?=[ \n]|$)/);
    return {
      code,
      offset: colon === -1 ? at : at + colon,
      message:
        "a colon followed by a space in unquoted text starts a nested map",
      hint: BLOCK_SCALAR_HINT,
    };
  }

  // Text after a structure character at the start of a value: `prompt: [1, 2] are the lengths`. Only a value after
  // `key: ` or `- ` counts (a line that starts with `{` is structure the author meant), and only text outside any flow
  // collection: an error inside one, or at a bracket or comma, is a slip in a map or list.
  const inFlow =
    flowDepth(tree, at) > 0 || FLOW_INDICATORS.has(source.charAt(at));
  const lineStart = source.lastIndexOf("\n", at - 1) + 1;
  const prefix = VALUE_START.exec(source.slice(lineStart))?.[0] ?? "";
  const valueStart = lineStart + prefix.length;
  const first = source.charAt(valueStart);
  const start = STRUCTURE_STARTS[first];
  if (
    start?.error === problem.code &&
    !inFlow &&
    prefix.trim() !== "" &&
    valueStart <= at
  ) {
    return {
      code,
      offset: valueStart,
      message: `"${first}" at the start of a value ${start.reading} in YAML; it cannot begin unquoted text`,
      hint: BLOCK_SCALAR_HINT,
    };
  }

  return {
    code,
    offset: at,
    message: firstLine(problem.message),
    hint: inFlow ? FLOW_HINT : (HINTS[problem.code] ?? GENERIC_HINT),
  };
}

/** How many flow collections are open at `offset`. */
function flowDepth(tree: readonly Leaf[], offset: number): number {
  let depth = 0;
  for (const leaf of tree) {
    if (leaf.offset >= offset) break;
    if (leaf.type === "flow-map-start" || leaf.type === "flow-seq-start") {
      depth += 1;
    } else if (leaf.type === "flow-map-end" || leaf.type === "flow-seq-end") {
      depth -= 1;
    }
  }
  return depth;
}

/** The parser's message without the source excerpt it may append. */
function firstLine(message: string): string {
  const line = message.split("\n", 1)[0] ?? "";
  return line.charAt(0).toLowerCase() + line.slice(1);
}
