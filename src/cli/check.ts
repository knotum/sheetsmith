/**
 * `sheetsmith check [slug] [--root <dir>] [--format text|json]`: checks the content root's config and documents, and
 * the fonts the documents need from the config's theme (`src/check.ts`), and prints every error, and as a `note:` line
 * (with `--format json` under `notes`) every print-safety finding the theme accepts. Exit code 1 on any error, 0 otherwise, so CI and editors can use it as is.
 *
 * Checking is the normalise step of the render pipeline, so a clean check writes its output: the IR of each checked
 * document to `build/<slug>/ir.json`, for tools that read the IR without rendering. Only a check without any error
 * writes; a check with errors removes the IR an earlier run left for each checked document, so no IR ever sits next
 * to an error report.
 */
import { parseArgs } from "node:util";

import { checkContent, type CheckReport } from "../check.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { removeIr, writeIr } from "../ir/write.ts";
import {
  count,
  diagnosticJson,
  displayPath,
  formatDiagnostic,
  formatNote,
  REPORT_FORMATS,
  type ReportFormat,
} from "./report.ts";
import { UsageError } from "./usage.ts";

/** @returns the process exit code */
export function check(
  args: readonly string[],
  cwd: string = process.cwd(),
): number {
  const { slug, root, format } = parseCheckArgs(args);
  let report: CheckReport | undefined;
  let diagnostics: readonly Diagnostic[];
  try {
    report = checkContent({ cwd, root, slug });
    diagnostics = report.diagnostics;
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    diagnostics = [error];
  }

  const notes = report?.notes ?? [];

  const written = new Map<string, string>();
  if (report !== undefined && diagnostics.length === 0) {
    for (const ir of report.irs) {
      written.set(ir.slug, displayPath(cwd, writeIr(report.root, ir)));
    }
  } else if (report !== undefined) {
    for (const { slug } of report.documents) removeIr(report.root, slug);
  }

  if (format === "json") {
    const json = {
      root: report === undefined ? null : displayPath(cwd, report.root),
      documents: (report?.documents ?? []).map(({ slug, subject, file }) => ({
        slug,
        subject,
        file: displayPath(cwd, file),
        ir: written.get(slug) ?? null,
      })),
      errors: diagnostics.map((diagnostic) => diagnosticJson(diagnostic, cwd)),
      notes: notes.map((note) => diagnosticJson(note, cwd)),
    };
    process.stdout.write(`${JSON.stringify(json, null, 2)}\n`);
  } else {
    const lines = [
      ...notes.map((note) => formatNote(note, cwd)),
      ...diagnostics.map((diagnostic) => formatDiagnostic(diagnostic, cwd)),
    ];
    const documents = count(report?.documents.length ?? 0, "document");
    lines.push(
      diagnostics.length === 0
        ? `Checked ${documents}: no errors; IR written to build/<slug>/ir.json.\n`
        : `${count(diagnostics.length, "error")} (${documents} checked).\n`,
    );
    process.stdout.write(lines.join(""));
  }
  return diagnostics.length === 0 ? 0 : 1;
}

function parseCheckArgs(args: readonly string[]): {
  slug: string | undefined;
  root: string | undefined;
  format: ReportFormat;
} {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      options: {
        root: { type: "string" },
        format: { type: "string", default: "text" },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (error) {
    // Node's message goes on about `--`; its first sentence names the problem.
    throw new UsageError((error as Error).message.split(". ", 1)[0] ?? "");
  }
  const { positionals, values } = parsed;
  if (positionals.length > 1) {
    throw new UsageError(`unexpected argument "${positionals[1] ?? ""}"`);
  }
  const format = REPORT_FORMATS.find((name) => name === values.format);
  if (format === undefined) {
    throw new UsageError(
      `--format must be text or json, not "${values.format}"`,
    );
  }
  return { slug: positionals[0], root: values.root, format };
}
