/**
 * How the CLI prints errors (spec: _CLI_). Text: `path:line:col code message` and an indented `hint:` line per
 * error, with the path relative to the working directory, as editors and terminals link it. JSON: the same fields,
 * for tools.
 */
import path from "node:path";

import type { Diagnostic } from "../errors.ts";
import { UsageError } from "./usage.ts";

export type ReportFormat = "text" | "json";
const REPORT_FORMATS: readonly ReportFormat[] = ["text", "json"];

/** Control and invisible characters, without the line break. */
const HIDDEN = /[^\P{C}\n]/gu;

/** The path of `file` as the user sees it from `cwd`. */
export const displayPath = (cwd: string, file: string): string =>
  path.relative(cwd, file) || ".";

/**
 * One diagnostic as two lines: where, code and message; then the hint. It can quote a file, its name or an argument,
 * so control characters are written out.
 */
export function formatDiagnostic(diagnostic: Diagnostic, cwd: string): string {
  const { location, code, message, hint } = diagnostic;
  const where =
    location === undefined
      ? ""
      : `${displayPath(cwd, location.file)}:${location.line}:${location.column} `;
  return visible(`${where}${code} ${message}\n  hint: ${hint}\n`);
}

/** A diagnostic that fails nothing. A finding the theme accepts (`lint.allow`) is one line, as it needs no hint. */
export function formatNote(note: Diagnostic, cwd: string): string {
  const text = `note: ${formatDiagnostic(note, cwd)}`;
  return note.code === "theme/print-safety"
    ? `${(text.split("\n", 1)[0] ?? "").trimEnd()}\n`
    : text;
}

/** A diagnostic as a JSON object; the location fields are `null` when it has none. */
function diagnosticJson(diagnostic: Diagnostic, cwd: string) {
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

/** Prints `report` as the command's JSON, with the errors and notes every command lists last. */
export function printJson(
  report: Readonly<Record<string, unknown>>,
  diagnostics: readonly Diagnostic[],
  notes: readonly Diagnostic[],
  cwd: string,
): void {
  const json = {
    ...report,
    errors: diagnostics.map((diagnostic) => diagnosticJson(diagnostic, cwd)),
    notes: notes.map((note) => diagnosticJson(note, cwd)),
  };
  process.stdout.write(jsonText(json));
}

/**
 * `value` as indented JSON, with the control and invisible characters that `JSON.stringify` leaves as they are escaped
 * too. It parses to the same value.
 */
export const jsonText = (value: unknown): string =>
  `${JSON.stringify(value, null, 2)}\n`.replace(HIDDEN, (char) =>
    char
      .split("")
      .map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`)
      .join(""),
  );

/** The value of `--format`. @throws {UsageError} for any other text */
export function parseFormat(value: string): ReportFormat {
  const format = REPORT_FORMATS.find((name) => name === value);
  if (format === undefined) {
    throw new UsageError(`--format must be text or json, not "${value}"`);
  }
  return format;
}

/** The character `char` as `\u{…}`. */
export const escaped = (char: string): string =>
  `\\u{${(char.codePointAt(0) ?? 0).toString(16)}}`;

/** `text` with control and invisible characters written out, so a terminal shows them instead of obeying them. */
export const visible = (text: string): string => text.replace(HIDDEN, escaped);

/** "1 error", "2 documents". */
export const count = (n: number, noun: string): string =>
  `${n} ${noun}${n === 1 ? "" : "s"}`;
