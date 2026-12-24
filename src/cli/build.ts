/**
 * `sheetsmith build [slug] [--root <dir>] [--variant <v>]… [--paper a4|letter] [--png] [--pdf-standard ua-1|none]`:
 * checks,
 * stages and renders the content root's documents (or one) into `build/<slug>/<slug><suffix>.pdf` (spec: _CLI_).
 * Prints every written PDF and PNG relative to the working directory, a PDF with its page count, then every accepted
 * print-safety finding and every error as `sheetsmith check` does. Exit code 1 on any error. Typst holds the PDFs to PDF/UA-1 (slice B6), checked in full with veraPDF, unless
 * `--pdf-standard none` says otherwise.
 *
 * Holds the content root's lock (`src/lock.ts`) from before staging until the last variant is written.
 */
import { parseArgs } from "node:util";

import { findRoot } from "../config/discover.ts";
import { lockBuild } from "../lock.ts";
import {
  buildContent,
  type BuildReport,
  pdfStandards,
} from "../render/build.ts";
import { variant as variantSchema, variants } from "../schema/shared.ts";
import { configSchema } from "../config/schema.ts";
import { count, displayPath, formatDiagnostic, formatNote } from "./report.ts";
import { UsageError } from "./usage.ts";

/**
 * @returns the process exit code
 * @throws {SheetsmithError} `build/busy` while another command uses this content root's `build/`
 */
export async function build(
  args: readonly string[],
  cwd: string = process.cwd(),
): Promise<number> {
  const options = parseBuildArgs(args);
  const root = findRoot(cwd, options.root);
  const release = lockBuild(root);
  let report: BuildReport;
  try {
    report = await buildContent({ cwd, ...options, root });
  } finally {
    release();
  }
  const lines: string[] = [];
  for (const { pdf, pngs, layout } of report.outputs) {
    const pages = count(layout.pages, "page");
    lines.push(`${displayPath(cwd, pdf)} (${pages})\n`);
    for (const png of pngs) lines.push(`  ${displayPath(cwd, png)}\n`);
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

function parseBuildArgs(args: readonly string[]) {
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
  };
}
