/**
 * `sheetsmith check [slug] [--root <dir>] [--format text|json]`: checks the content root's config and documents and
 * prints every error. Exit code 1 on any error, 0 otherwise, so CI and editors can use it as is.
 */
import { parseArgs } from "node:util";

import { checkContent, type CheckReport } from "../check.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import {
  count,
  diagnosticJson,
  displayPath,
  formatDiagnostic,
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

  if (format === "json") {
    const json = {
      root: report === undefined ? null : displayPath(cwd, report.root),
      documents: (report?.documents ?? []).map(({ slug, subject, file }) => ({
        slug,
        subject,
        file: displayPath(cwd, file),
      })),
      errors: diagnostics.map((diagnostic) => diagnosticJson(diagnostic, cwd)),
    };
    process.stdout.write(`${JSON.stringify(json, null, 2)}\n`);
  } else {
    const lines = diagnostics.map((diagnostic) =>
      formatDiagnostic(diagnostic, cwd),
    );
    const documents = count(report?.documents.length ?? 0, "document");
    lines.push(
      diagnostics.length === 0
        ? `Checked ${documents}: no errors.\n`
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
