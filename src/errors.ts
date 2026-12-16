/**
 * The one error shape the CLI reports (spec: _Rules of the arc_, "Errors belong to the author's file"). Every author
 * error carries a code (`<area>/<name>`), a message, a hint that says what to do, and the place in the author's file:
 * the absolute path, and a 1-based line and column that point at the offending character.
 *
 * Checks collect `Diagnostic`s, so one run reports every error it finds. A failure that ends a command at once (no
 * content root, a broken Typst pin) is thrown as a `SheetsmithError`, which is a `Diagnostic` too; both go through
 * the same reporter (`src/cli/report.ts`).
 */

/** `<area>/<name>`, such as `yaml/syntax` or `config/unknown-key`. */
export type ErrorCode = `${string}/${string}`;

/**
 * A place in an author's file. `line` and `column` are 1-based; the column counts UTF-16 code units, as editors do.
 * Only a document folder that holds no file at all is named by the folder's own path (at 1:1).
 */
export interface SourceLocation {
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

export interface Diagnostic {
  readonly code: ErrorCode;
  readonly message: string;
  readonly hint: string;
  /**
   * Absent only for errors that concern no file content: no content root found, an unknown slug on the command
   * line, the tool's own setup. Every error about what an author wrote has one.
   */
  readonly location?: SourceLocation;
}

/**
 * An error found in a string before it is placed in a file: `offset` is the index of the offending character in that
 * string. The YAML lint finds them in the file's source, the text grammar in a loaded text value; the caller maps the
 * offset to a `SourceLocation`.
 */
export interface Finding {
  readonly code: ErrorCode;
  readonly offset: number;
  readonly message: string;
  readonly hint: string;
}

/** A diagnostic that ends the command. The CLI prints it like any other, without a stack: it is not a bug. */
export class SheetsmithError extends Error implements Diagnostic {
  override name = "SheetsmithError";
  readonly code: ErrorCode;
  readonly hint: string;
  readonly location?: SourceLocation;

  constructor(
    code: ErrorCode,
    message: string,
    hint: string,
    location?: SourceLocation,
  ) {
    super(message);
    this.code = code;
    this.hint = hint;
    if (location !== undefined) this.location = location;
  }
}

/** Orders diagnostics by file, then line, then column; diagnostics without a place come first. */
export function byLocation(a: Diagnostic, b: Diagnostic): number {
  const left = a.location;
  const right = b.location;
  if (left === undefined || right === undefined) {
    return Number(left !== undefined) - Number(right !== undefined);
  }
  if (left.file !== right.file) return left.file < right.file ? -1 : 1;
  return left.line - right.line || left.column - right.column;
}
