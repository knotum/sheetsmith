/**
 * `sheetsmith list [query] [--root <dir>] [--format text|json]`: prints the worksheets of the content root that match
 * every word of the query, each with the path that `new --from` takes (`src/list.ts`). It writes nothing and takes no
 * lock. Exit code 0 also when nothing matches; 1 if a worksheet could not be searched or a slug is used twice, with
 * the other worksheets still listed; 2 for a command line it cannot use.
 */
import { parseArgs } from "node:util";

import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { listContent, type ListedDocument, type ListReport } from "../list.ts";
import {
  count,
  displayPath,
  formatDiagnostic,
  parseFormat,
  printJson,
} from "./report.ts";
import { shellPath } from "./shell.ts";
import { UsageError } from "./usage.ts";

/** @returns the process exit code */
export function list(
  args: readonly string[],
  cwd: string = process.cwd(),
): number {
  const { query, root, format } = parseListArgs(args);
  let report: ListReport | undefined;
  let diagnostics: readonly Diagnostic[];
  try {
    report = listContent({ cwd, root, query });
    diagnostics = report.diagnostics;
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    diagnostics = [error];
  }

  if (format === "json") {
    const json = {
      root: report === undefined ? null : displayPath(cwd, report.root),
      query,
      searched: report?.searched ?? 0,
      documents: (report?.documents ?? []).map((document) =>
        documentJson(document, cwd),
      ),
      skipped: (report?.skipped ?? []).map((file) => displayPath(cwd, file)),
    };
    printJson(json, diagnostics, [], cwd);
  } else {
    process.stdout.write(
      [
        ...(report?.documents ?? []).map((document) =>
          documentText(document, cwd),
        ),
        ...diagnostics.map((diagnostic) => formatDiagnostic(diagnostic, cwd)),
        report === undefined ? "" : summary(report, query),
      ].join(""),
    );
  }
  return diagnostics.length === 0 ? 0 : 1;
}

function documentJson(document: ListedDocument, cwd: string) {
  const { level } = document;
  return {
    slug: document.slug,
    subject: document.subject,
    subject_name: document.subjectName,
    title: document.title,
    topic: document.topic,
    unit: document.unit ?? null,
    level:
      level === "uni"
        ? level
        : {
            from: level.from,
            to: level.to ?? null,
            school: level.school ?? null,
          },
    lang: document.lang,
    duration: document.duration ?? null,
    tags: document.tags,
    file: displayPath(cwd, document.file),
  };
}

/** Three lines: slug and title, what it is about, and the path alone, to paste into a shell. */
function documentText(document: ListedDocument, cwd: string): string {
  const { slug, title, subjectName, level, lang, duration, topic } = document;
  const facts = [
    subjectName,
    levelText(level),
    lang,
    ...(duration === undefined ? [] : [`${duration} min`]),
    topic,
  ];
  return [
    `${slug}  ${oneLine(title)}`,
    `  ${oneLine(facts.join(" · "))}`,
    `  ${shellPath(displayPath(cwd, document.file))}`,
    "",
  ].join("\n");
}

function levelText(level: ListedDocument["level"]): string {
  if (level === "uni") return "uni";
  const { from, to = from, school } = level;
  const years = to === from ? `year ${from}` : `years ${from}-${to}`;
  return school === undefined ? years : `${years} (${school})`;
}

/** A title written as a block scalar can hold line breaks. */
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

function summary(report: ListReport, query: string): string {
  const { documents, searched, skipped } = report;
  const worksheets = count(searched, "worksheet");
  const found =
    query === ""
      ? `${worksheets} listed`
      : `${documents.length} of ${worksheets} matched "${query}"`;
  return skipped.length === 0
    ? `${found}.\n`
    : `${found}. ${skipped.length} skipped because of errors, see above.\n`;
}

function parseListArgs(args: readonly string[]) {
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
  // An unset shell variable must not turn into the current folder.
  if (values.root === "") throw new UsageError("--root is empty");
  return {
    // Words with and without quotes around them all mean the same query.
    query: oneLine(positionals.join(" ")),
    root: values.root,
    format: parseFormat(values.format),
  };
}
