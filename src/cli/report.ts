/**
 * How the CLI prints errors (spec: _CLI_). Text: `path:line:col code message` and an indented `hint:` line per
 * error, with the path relative to the working directory, as editors and terminals link it. JSON: the same fields,
 * for tools.
 */
import path from "node:path";

import type { Diagnostic } from "../errors.ts";

export type ReportFormat = "text" | "json";
export const REPORT_FORMATS: readonly ReportFormat[] = ["text", "json"];

/** The path of `file` as the user sees it from `cwd`. */
export const displayPath = (cwd: string, file: string): string =>
  path.relative(cwd, file) || ".";

/** One diagnostic as two lines: where, code and message; then the hint. */
export function formatDiagnostic(diagnostic: Diagnostic, cwd: string): string {
  const { location, code, message, hint } = diagnostic;
  const where =
    location === undefined
      ? ""
      : `${displayPath(cwd, location.file)}:${location.line}:${location.column} `;
  return `${where}${code} ${message}\n  hint: ${hint}\n`;
}

/** A finding the theme accepts (`lint.allow`) as one line; it fails nothing, so it has no hint line. */
export const formatNote = (note: Diagnostic, cwd: string): string =>
  `note: ${(formatDiagnostic(note, cwd).split("\n", 1)[0] ?? "").trimEnd()}\n`;

/** A diagnostic as a JSON object; the location fields are `null` when it has none. */
export function diagnosticJson(diagnostic: Diagnostic, cwd: string) {
  const { location, code, message, hint } = diagnostic;
  return {
    file: location === undefined ? null : displayPath(cwd, location.file),
    line: location?.line ?? null,
    column: location?.column ?? null,
    code,
    message,
    hint,
  };
}

/** "1 error", "2 documents". */
export const count = (n: number, noun: string): string =>
  `${n} ${noun}${n === 1 ? "" : "s"}`;
