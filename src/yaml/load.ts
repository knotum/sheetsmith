/**
 * Loading a YAML file with positions (E-02: only the normaliser reads YAML). YAML 1.2 with the core schema, so `no`
 * stays text and `1.0` is a number, exactly as the spec's verified behaviour assumes.
 *
 * A file passes three layers, and a layer runs only when the one before found nothing, so an author fixes one kind
 * of problem at a time and never sees a cascade:
 *
 * 1. Characters: a readable file (`yaml/unreadable`), valid UTF-8 and no control character
 *    (`yaml/control-character`).
 * 2. Syntax: the parser's first error (`yaml/syntax`).
 * 3. Lint on the syntax tree: double quotes with a backslash or `$`, a comment after plain text, anchors, aliases
 *    and tags.
 *
 * Only a file that passes all three reaches the schema. The lookup of a project's pin asks for the syntax alone, as the
 * pinned version checks the rest by its own rules.
 */
import { readFileSync } from "node:fs";
import { Composer, Parser, YAMLParseError, type Document } from "yaml";

import {
  byLocation,
  type Diagnostic,
  type Finding,
  type SourceLocation,
} from "../errors.ts";
import { controlCharacters, lintTree } from "./lint.ts";
import { syntaxFinding } from "./syntax.ts";
import { leaves } from "./tokens.ts";

/** A YAML file that parsed, and that linted clean unless it was loaded with `lint: false`. */
export interface YamlFile {
  readonly file: string;
  /** The file's text, for positions inside a value (`src/yaml/scalar.ts`). */
  readonly source: string;
  readonly document: Document.Parsed;
  /** The place of a source offset in this file. */
  readonly locate: (offset: number) => SourceLocation;
}

interface YamlFailure {
  readonly ok: false;
  readonly diagnostics: readonly Diagnostic[];
}

export type YamlResult =
  { readonly ok: true; readonly yaml: YamlFile } | YamlFailure;

const DOCUMENT_OPTIONS = {
  version: "1.2",
  schema: "core",
  uniqueKeys: true,
  strict: true,
  prettyErrors: false,
} as const;

interface LoadOptions {
  /** False checks the syntax alone, without control characters and lint. Default: true. */
  readonly lint?: boolean;
}

/** Reads and loads `file` (an absolute path). */
export function loadYamlFile(file: string, options?: LoadOptions): YamlResult {
  const read = readYamlSource(file);
  return read.ok ? loadYaml(file, read.source, options) : read;
}

/** Reads the UTF-8 text once, so the pin and the full config can be checked against the same contents. */
export function readYamlSource(
  file: string,
): { readonly ok: true; readonly source: string } | YamlFailure {
  let bytes: Buffer;
  try {
    bytes = readFileSync(file);
  } catch (error) {
    // The file system's refusal (no permission, a directory, a broken link) is the author's to fix; anything else
    // is a bug.
    const reason = (error as NodeJS.ErrnoException).code;
    if (typeof reason !== "string") throw error;
    return failed(file, "", [
      {
        code: "yaml/unreadable",
        offset: 0,
        message: `the file cannot be read (${reason})`,
        hint: "Make it a readable file: check its permissions, and that it is a file, not a folder or a broken link.",
      },
    ]);
  }
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Not UTF-8: point at the first byte the lenient decoder had to replace.
    const lenient = new TextDecoder("utf-8").decode(bytes);
    return failed(file, lenient, [
      {
        code: "yaml/syntax",
        offset: Math.max(0, lenient.indexOf("\uFFFD")),
        message: "the file is not valid UTF-8",
        hint: "Save the file with the UTF-8 encoding.",
      },
    ]);
  }
  return { ok: true, source };
}

/** Loads YAML `source` that was read from `file`. */
export function loadYaml(
  file: string,
  source: string,
  { lint = true }: LoadOptions = {},
): YamlResult {
  const tokens = [...new Parser().parse(source)];
  const tree = leaves(tokens);

  const characters = lint
    ? controlCharacters(
        source,
        tree.filter((token) => token.type === "block-scalar"),
      )
    : [];
  if (characters.length > 0) return failed(file, source, characters);

  const [document, ...extra] = new Composer(DOCUMENT_OPTIONS).compose(
    tokens,
    true,
    source.length,
  );
  if (document === undefined) {
    throw new Error(`the YAML composer returned no document for ${file}`);
  }
  const problems = [...document.errors, ...document.warnings];
  const second = extra[0];
  if (second !== undefined) {
    problems.push(
      new YAMLParseError(
        [second.range[0], second.range[0]],
        "MULTIPLE_DOCS",
        "A second YAML document starts here",
      ),
    );
  }
  const syntax = syntaxFinding(problems, source, tree);
  if (syntax !== undefined) return failed(file, source, [syntax]);

  const findings = lint ? lintTree(tree) : [];
  if (findings.length > 0) return failed(file, source, findings);

  return {
    ok: true,
    yaml: { file, source, document, locate: locator(file, source) },
  };
}

function failed(
  file: string,
  source: string,
  findings: readonly Finding[],
): YamlFailure {
  const locate = locator(file, source);
  const diagnostics = findings
    .map(({ code, offset, message, hint }) => ({
      code,
      message,
      hint,
      location: locate(offset),
    }))
    .sort(byLocation);
  return { ok: false, diagnostics };
}

/**
 * Maps source offsets to 1-based lines and columns. Only a line feed ends a line: a carriage return is itself an
 * error (`yaml/control-character`), so it never shifts a position.
 */
export function locator(
  file: string,
  source: string,
): (offset: number) => SourceLocation {
  const lineStarts = [0];
  for (let index = source.indexOf("\n"); index !== -1;) {
    lineStarts.push(index + 1);
    index = source.indexOf("\n", index + 1);
  }
  return (offset) => {
    // The last line start at or before `offset`.
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((lineStarts[middle] ?? 0) <= offset) low = middle;
      else high = middle - 1;
    }
    return { file, line: low + 1, column: offset - (lineStarts[low] ?? 0) + 1 };
  };
}
