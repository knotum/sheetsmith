/**
 * Generates `docs/public/error-codes.md` from the registry (`error-codes.ts`): every code with what is wrong and a
 * link to the section of the spec whose rule it enforces.
 *
 * `pnpm error-codes` writes the file; `pnpm error-codes:check` (part of `just verify`) fails when the committed file
 * differs. Both verify each reference against the headings of the relevant spec in `docs/specs/`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { errorCodes, type ErrorCodeEntry } from "./error-codes.ts";
import { toolDir } from "./paths.ts";

const specsDir = path.join(toolDir, "docs", "specs");
const listFile = path.join(toolDir, "docs", "public", "error-codes.md");

const INTRO = `# Error codes

<!-- Regenerate this page from src/error-codes.ts with \`just error-codes\`. -->

A code starts the message or follows the file name, line and column.
Read the hint below it for a fix that fits your worksheet.
See [commands and output](commands.md#check-content) for how to read a report
and [handout errors](handout.md#when-it-fails) for help sharing student copies.
The last column links to the relevant specification.
`;

/** The anchor GitHub gives a heading: lower case, without punctuation, hyphens for spaces. */
const anchor = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replaceAll(" ", "-");

/** A description as a table cell: a bar would end the cell, also inside a code span. */
const cell = (markdown: string): string => markdown.replaceAll("|", "\\|");

/** The text of the generated file. */
function errorCodeList(): string {
  const areas = new Map<string, string[]>();
  for (const [code, entry] of Object.entries<ErrorCodeEntry>(errorCodes)) {
    const area = code.slice(0, code.indexOf("/"));
    const rows = areas.get(area) ?? [];
    areas.set(area, rows);
    const spec = entry.spec ?? "core";
    const label =
      entry.spec === undefined ? entry.section : `${spec} · ${entry.section}`;
    rows.push(
      `| \`${code}\` | ${cell(entry.description)} | [${cell(label)}](../specs/${spec}.md#${anchor(entry.section)}) |`,
    );
  }
  const tables = [...areas].map(
    ([area, rows]) =>
      `\n## ${area}\n\n| Code | What is wrong | Spec |\n| --- | --- | --- |\n${rows.join("\n")}\n`,
  );
  const contents = [...areas.keys()]
    .map((area) => `[${area}](#${area})`)
    .join(" · ");
  return `${INTRO}\n${contents}\n${tables.join("")}`;
}

/** The entries whose section the spec does not have. */
function unknownSections(): string[] {
  const sections = new Map<string, string[]>();
  const problems: string[] = [];
  for (const [
    code,
    { spec = "core", section },
  ] of Object.entries<ErrorCodeEntry>(errorCodes)) {
    const file = path.join(specsDir, `${spec}.md`);
    if (!/^[a-z][a-z0-9-]*$/.test(spec) || !existsSync(file)) {
      problems.push(`${code}: unknown spec "${spec}" in src/error-codes.ts`);
      continue;
    }
    let headings = sections.get(spec);
    if (headings === undefined) {
      const markdown = readFileSync(file, "utf8").replace(
        /^`{3}[^\n]*\n[\s\S]*?^`{3}\s*$/gm,
        "",
      );
      headings = [...markdown.matchAll(/^#{2,4} (.+)$/gm)].map(
        ([, heading]) => heading ?? "",
      );
      sections.set(spec, headings);
    }
    if (!headings.includes(section)) {
      problems.push(
        `${code}: docs/specs/${spec}.md has no section "${section}". Correct the entry in src/error-codes.ts.`,
      );
    } else if (
      headings.filter((title) => anchor(title) === anchor(section)).length > 1
    ) {
      problems.push(
        `${code}: docs/specs/${spec}.md has an ambiguous heading "${section}". Give it a distinct name.`,
      );
    }
  }
  return problems;
}

/** Writes the file, or with `check` compares it. @returns the process exit code */
function run(check: boolean): number {
  const problems = unknownSections();
  const text = errorCodeList();
  if (problems.length === 0 && !check) writeFileSync(listFile, text);
  if (
    problems.length === 0 &&
    (!existsSync(listFile) || readFileSync(listFile, "utf8") !== text)
  ) {
    problems.push(
      "docs/public/error-codes.md is out of date with src/error-codes.ts. Run `pnpm error-codes` and commit the result.",
    );
  }
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  return problems.length === 0 ? 0 : 1;
}

process.exitCode = run(process.argv.includes("--check"));
