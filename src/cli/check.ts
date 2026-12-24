/**
 * `sheetsmith check [slug] [--root <dir>] [--require-key] [--format text|json]`: checks the content root's config and documents, and
 * the fonts the documents need from the config's theme (`src/check.ts`), and prints every error, and as a `note:` line
 * (with `--format json` under `notes`) every print-safety finding the theme accepts. Exit code 1 on any error, 0 otherwise, so CI and editors can use it as is.
 * `--require-key` adds an error for every part the answer key would leave out (docs/specs/key-coverage.md).
 *
 * Checking is the normalise step of the render pipeline, so a clean check writes its output: the IR of each checked
 * document to `build/<slug>/ir.json`, for tools that read the IR without rendering. Only a check without any error
 * writes; a check with errors removes the IR an earlier run left for each checked document, so no IR ever sits next
 * to an error report. It holds the content root's lock (`src/lock.ts`) meanwhile, so it never touches the IR of a
 * running build; when a build holds it, the check reports `build/busy` like any other error.
 */
import { parseArgs } from "node:util";

import { checkContent, type CheckReport } from "../check.ts";
import { findRoot } from "../config/discover.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { removeIr, writeIr } from "../ir/write.ts";
import { lockBuild } from "../lock.ts";
import {
  count,
  displayPath,
  formatDiagnostic,
  formatNote,
  parseFormat,
  printJson,
  type ReportFormat,
} from "./report.ts";
import { UsageError } from "./usage.ts";

/** @returns the process exit code */
export function check(
  args: readonly string[],
  cwd: string = process.cwd(),
): number {
  const { slug, root, requireKey, format } = parseCheckArgs(args);
  let report: CheckReport | undefined;
  let written: ReadonlyMap<string, string> = new Map();
  let diagnostics: readonly Diagnostic[];
  try {
    ({ report, written } = checkAndWrite(
      findRoot(cwd, root),
      slug,
      requireKey,
    ));
    diagnostics = report.diagnostics;
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    diagnostics = [error];
  }

  const notes = report?.notes ?? [];
  const irPath = (slug: string): string | null => {
    const file = written.get(slug);
    return file === undefined ? null : displayPath(cwd, file);
  };

  if (format === "json") {
    const json = {
      root: report === undefined ? null : displayPath(cwd, report.root),
      documents: (report?.documents ?? []).map(({ slug, subject, file }) => ({
        slug,
        subject,
        file: displayPath(cwd, file),
        ir: irPath(slug),
      })),
    };
    printJson(json, diagnostics, notes, cwd);
  } else {
    const lines = [
      ...notes.map((note) => formatNote(note, cwd)),
      ...diagnostics.map((diagnostic) => formatDiagnostic(diagnostic, cwd)),
    ];
    const documents = count(report?.documents.length ?? 0, "document");
    // One document's own path; the pattern stands for several.
    const [only, ...others] = written.values();
    const ir =
      only === undefined || others.length > 0
        ? "build/<slug>/ir.json"
        : displayPath(cwd, only);
    lines.push(
      diagnostics.length === 0
        ? `Checked ${documents}: no errors; IR written to ${ir}.\n`
        : `${count(diagnostics.length, "error")} (${documents} checked).\n`,
    );
    process.stdout.write(lines.join(""));
  }
  return diagnostics.length === 0 ? 0 : 1;
}

/** Checks under the lock and writes or removes the IR. @returns the report and the IR files written, by slug */
function checkAndWrite(
  root: string,
  slug: string | undefined,
  requireKey: boolean,
) {
  const release = lockBuild(root);
  try {
    const report = checkContent({ cwd: root, root, slug, requireKey });
    const written = new Map<string, string>();
    if (report.diagnostics.length === 0) {
      for (const ir of report.irs) written.set(ir.slug, writeIr(root, ir));
    } else {
      for (const { slug } of report.documents) removeIr(root, slug);
    }
    return { report, written };
  } finally {
    release();
  }
}

function parseCheckArgs(args: readonly string[]): {
  slug: string | undefined;
  root: string | undefined;
  requireKey: boolean;
  format: ReportFormat;
} {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      options: {
        root: { type: "string" },
        "require-key": { type: "boolean", default: false },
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
  return {
    slug: positionals[0],
    root: values.root,
    requireKey: values["require-key"],
    format: parseFormat(values.format),
  };
}
