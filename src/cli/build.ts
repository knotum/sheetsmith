/**
 * `sheetsmith build [slug] [--root <dir>] [--variant <v>]… [--paper a4|letter] [--png] [--pdf-standard ua-1|none]
 * [--format text|json]`: checks, stages and renders the content root's documents (or one) into `build/<slug>/<slug><suffix>.pdf` (spec: _CLI_).
 * Prints every written PDF and PNG relative to the working directory, a PDF with its page count, then with `--png` the
 * overflow pages of each variant that failed for its page count alone, then every accepted
 * print-safety finding and every error as `sheetsmith check` does. Exit code 1 on any error. Typst holds the PDFs to PDF/UA-1 (slice B6), checked in full with veraPDF, unless
 * `--pdf-standard none` says otherwise.
 *
 * `--format json` prints one report instead (docs/specs/build-report.md): every requested variant of every selected
 * document, and every error, also those that text mode throws for `main.ts` to print on stderr.
 *
 * Holds the content root's lock (`src/lock.ts`) from before staging until the last variant is written.
 */
import { parseArgs } from "node:util";

import { findRoot } from "../config/discover.ts";
import { SheetsmithError, type Diagnostic } from "../errors.ts";
import { lockBuild } from "../lock.ts";
import {
  buildContent,
  type BuildOptions,
  type BuildReport,
  pdfStandards,
} from "../render/build.ts";
import { variant as variantSchema, variants } from "../schema/shared.ts";
import { configSchema } from "../config/schema.ts";
import {
  count,
  displayPath,
  formatDiagnostic,
  formatNote,
  parseFormat,
  printJson,
} from "./report.ts";
import { UsageError } from "./usage.ts";

/**
 * @returns the process exit code
 * @throws {SheetsmithError} in text mode, `build/busy` while another command uses this content root's `build/`, or any
 *   other error that ends the build at once
 */
export async function build(
  args: readonly string[],
  cwd: string = process.cwd(),
): Promise<number> {
  const { format, ...options } = parseBuildArgs(args);
  return format === "json" ? buildJson(options, cwd) : buildText(options, cwd);
}

/**
 * Builds and prints the outputs and errors as text, which `watch` does for every change. @returns the process exit code
 * @throws {SheetsmithError} as `build` does in text mode
 */
export async function buildText(
  options: Omit<BuildOptions, "cwd">,
  cwd: string,
): Promise<number> {
  const report = await lockedBuild(options, cwd);
  if (report.stopped !== undefined) throw report.stopped;
  const lines: string[] = [];
  for (const { pdf, pngs, layout } of report.outputs) {
    const pages = count(layout.pages, "page");
    lines.push(`${displayPath(cwd, pdf)} (${pages})\n`);
    for (const png of pngs) lines.push(`  ${displayPath(cwd, png)}\n`);
  }
  for (const { slug, variants } of report.documents) {
    for (const { variant, overflow = [] } of variants) {
      if (overflow.length === 0) continue;
      lines.push(
        `${slug}, ${variant}: over budget, not built. The last allowed and the first extra page, for review only:\n`,
        ...overflow.map((png) => `  ${displayPath(cwd, png)}\n`),
      );
    }
  }
  lines.push(
    ...report.notes.map((note) => formatNote(note, cwd)),
    ...report.diagnostics.map((diagnostic) =>
      formatDiagnostic(diagnostic, cwd),
    ),
  );
  const pdfs = count(report.outputs.length, "PDF");
  lines.push(
    report.diagnostics.length === 0
      ? `Built ${pdfs}.\n`
      : `${count(report.diagnostics.length, "error")}; built ${pdfs}.\n`,
  );
  process.stdout.write(lines.join(""));
  return report.diagnostics.length === 0 ? 0 : 1;
}

/** Builds and prints the report as JSON, also of a build that could not start. @returns the process exit code */
async function buildJson(
  options: Omit<BuildOptions, "cwd">,
  cwd: string,
): Promise<number> {
  let report: BuildReport | undefined;
  let diagnostics: readonly Diagnostic[];
  try {
    report = await lockedBuild(options, cwd);
    diagnostics = report.diagnostics;
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    diagnostics = [error];
  }
  const json = {
    root: report === undefined ? null : displayPath(cwd, report.root),
    paper: report?.paper ?? null,
    documents: (report?.documents ?? []).map((document) => ({
      slug: document.slug,
      subject: document.subject,
      file: displayPath(cwd, document.file),
      variants: document.variants.map(
        ({ variant, pages, max, output, overflow }) => ({
          variant,
          pages: pages ?? null,
          max: max ?? null,
          pdf: output === undefined ? null : displayPath(cwd, output.pdf),
          pngs: (output?.pngs ?? []).map((png) => displayPath(cwd, png)),
          // Left out otherwise, so every other report keeps its shape (docs/specs/build-report.md, R-09).
          ...(overflow === undefined
            ? {}
            : { overflow: overflow.map((png) => displayPath(cwd, png)) }),
        }),
      ),
    })),
  };
  printJson(json, diagnostics, report?.notes ?? [], cwd);
  return diagnostics.length === 0 ? 0 : 1;
}

/** Builds under the content root's lock. */
async function lockedBuild(
  options: Omit<BuildOptions, "cwd">,
  cwd: string,
): Promise<BuildReport> {
  const root = findRoot(cwd, options.root);
  const release = lockBuild(root);
  try {
    return await buildContent({ cwd, ...options, root });
  } finally {
    release();
  }
}

/** The options of `build`; `format` and `pdfStandard` are undefined unless given. `watch` takes the others. */
export function parseBuildArgs(args: readonly string[]) {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      options: {
        root: { type: "string" },
        variant: { type: "string", multiple: true },
        paper: { type: "string" },
        png: { type: "boolean", default: false },
        "pdf-standard": { type: "string" },
        format: { type: "string" },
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
  const chosen = (values.variant ?? []).map((name) => {
    const checked = variantSchema.safeParse(name);
    if (!checked.success) {
      throw new UsageError(
        `--variant must be one of ${variants.join(", ")}, not "${name}"`,
      );
    }
    return checked.data;
  });
  const paperSchema = configSchema.shape.paper.unwrap();
  const paper =
    values.paper === undefined
      ? undefined
      : paperSchema.safeParse(values.paper);
  if (paper !== undefined && !paper.success) {
    throw new UsageError(
      `--paper must be one of ${paperSchema.options.join(", ")}, not "${values.paper ?? ""}"`,
    );
  }
  const pdfStandard = values["pdf-standard"];
  if (
    pdfStandard !== undefined &&
    !pdfStandards.some((standard) => standard === pdfStandard)
  ) {
    throw new UsageError(
      `--pdf-standard must be one of ${pdfStandards.join(", ")}, not "${pdfStandard}"`,
    );
  }
  return {
    slug: positionals[0],
    root: values.root,
    // In the canonical order, each once.
    variants:
      chosen.length === 0
        ? [...variants]
        : variants.filter((name) => chosen.includes(name)),
    paper: paper?.data,
    png: values.png,
    pdfStandard: pdfStandards.find((standard) => standard === pdfStandard),
    format:
      values.format === undefined ? undefined : parseFormat(values.format),
  };
}
