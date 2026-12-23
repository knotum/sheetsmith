/**
 * Generates `docs/specs/error-codes.md` from the registry (`error-codes.ts`): every code with what is wrong and a
 * link to the section of the spec whose rule it enforces.
 *
 * `pnpm error-codes` writes the file; `pnpm error-codes:check` (part of `just verify`) fails when the committed file
 * differs. Both fail on an entry whose section is no heading of `docs/specs/core.md`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { errorCodes, type ErrorCodeEntry } from "./error-codes.ts";
import { toolDir } from "./paths.ts";

const specsDir = path.join(toolDir, "docs", "specs");
const listFile = path.join(specsDir, "error-codes.md");

const INTRO = `# Error codes

<!-- Generated from src/error-codes.ts by \`just error-codes\`: edit the registry, not this file. -->

Every code \`sheetsmith\` can report, by area, with the section of the [spec](core.md) whose rule it enforces. How a
code is added is in the spec's section [Error codes](core.md#error-codes).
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
    rows.push(
      `| \`${code}\` | ${cell(entry.description)} | [${entry.section}](core.md#${anchor(entry.section)}) |`,
    );
  }
  const tables = [...areas].map(
    ([area, rows]) =>
      `\n## ${area}\n\n| Code | What is wrong | Spec |\n| --- | --- | --- |\n${rows.join("\n")}\n`,
  );
  return INTRO + tables.join("");
}

/** The entries whose section the spec does not have. */
function unknownSections(): string[] {
  const spec = readFileSync(path.join(specsDir, "core.md"), "utf8");
  const headings = new Set(
    [...spec.matchAll(/^#{2,4} (.+)$/gm)].map(([, heading]) => heading),
  );
  return Object.entries<ErrorCodeEntry>(errorCodes)
    .filter(([, { section }]) => !headings.has(section))
    .map(
      ([code, { section }]) =>
        `${code}: docs/specs/core.md has no section "${section}"; correct it in src/error-codes.ts.`,
    );
}

/** Writes the file, or with `check` compares it. @returns the process exit code */
function run(check: boolean): number {
  const problems = unknownSections();
  const text = errorCodeList();
  if (problems.length === 0 && !check) writeFileSync(listFile, text);
  if (!existsSync(listFile) || readFileSync(listFile, "utf8") !== text) {
    problems.push(
      "docs/specs/error-codes.md is out of date with src/error-codes.ts. Run `pnpm error-codes` and commit the result.",
    );
  }
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  return problems.length === 0 ? 0 : 1;
}

process.exitCode = run(process.argv.includes("--check"));
