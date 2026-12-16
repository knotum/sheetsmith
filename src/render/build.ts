/**
 * `sheetsmith build` without the printing (spec: _Render pipeline_, steps 1-4): normalise every document as
 * `sheetsmith check` does, load the theme, stage the package, the theme and each document into the content root's
 * `build/`, and render each requested variant with the pinned Typst into `build/<slug>/<slug><suffix>.pdf` (and,
 * with `png`, one PNG per page for review).
 *
 * Each variant is laid out first with `typst eval`, which reports Typst's diagnostics and the layout markers
 * (`layout.ts`); only a clean layout is compiled into the PDF (and the PNGs), with the same arguments, so the PDF is
 * the document that was checked.
 *
 * Errors are collected like the check's: a document the renderer cannot draw yet (`render/not-implemented`), whose
 * formulas lack the vendored mitex or the theme's math font (`render/missing-package`, `render/missing-font`, see
 * `math.ts`), whose figures Typst cannot read (`render/figure-file`) or name a font family the theme does not have
 * (`render/missing-font`, `figures.ts`), whose render makes Typst warn (`typst/warning`) or that has a unit taller
 * than a page or a gap wider than the text column (`layout/oversize`), fails on its own, and the other documents
 * still build. A check error or a
 * broken theme stops the build before anything is rendered. A variant whose render failed leaves no PDF behind, and a
 * document that is not rendered at all (a check error, a broken theme, `render/not-implemented`) keeps no staged
 * file, PDF or PNG of an earlier build.
 */
import { readdirSync, rmSync } from "node:fs";
import path from "node:path";

import { checkContent } from "../check.ts";
import { CONFIG_FILE } from "../config/load.ts";
import type { Config } from "../config/schema.ts";
import type { Diagnostic, SourceLocation } from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { buildDir, removeIr, writeIr } from "../ir/write.ts";
import { toolPaths } from "../paths.ts";
import { locatePath, type Path } from "../schema/validate.ts";
import type { Variant } from "../schema/shared.ts";
import { loadTheme, type Theme } from "../theme/load.ts";
import { loadYamlFile, type YamlResult } from "../yaml/load.ts";
import { typstDiagnostics } from "./diagnostics.ts";
import {
  LAYOUT_EXPRESSION,
  overflows,
  oversizeDiagnostics,
  parseLayoutReport,
  wideCellDiagnostics,
  wideGapDiagnostics,
  type LayoutReport,
} from "./layout.ts";
import { probeFigures, stageFigures } from "./figures.ts";
import { mathCheck } from "./math.ts";
import { revisionOf, type Revision } from "./revision.ts";
import {
  packagesDir,
  removeRendered,
  stageDocument,
  stageShared,
} from "./stage.ts";
import { runTypst } from "./typst.ts";
import { unsupportedNodes } from "./unsupported.ts";

export interface BuildOptions {
  readonly cwd: string;
  readonly root?: string | undefined;
  readonly slug?: string | undefined;
  /** The variants to render; all four by default. */
  readonly variants: readonly Variant[];
  /** The paper size; the config's by default. */
  readonly paper?: Config["paper"] | undefined;
  /** Also write every page as a PNG at 144 ppi, for review (E-19). */
  readonly png: boolean;
  /** A PDF standard Typst enforces on the PDFs (not the PNGs); none by default. */
  readonly pdfStandard?: PdfStandard | undefined;
}

/** One rendered variant. */
export interface BuildOutput {
  readonly slug: string;
  readonly variant: Variant;
  readonly pdf: string;
  readonly pngs: readonly string[];
  /** Its layout markers as `typst eval` read them, before the PDF was compiled. */
  readonly layout: LayoutReport;
}

export interface BuildReport {
  readonly root?: string;
  readonly outputs: readonly BuildOutput[];
  readonly diagnostics: readonly Diagnostic[];
}

/**
 * The PDF standards a build may ask Typst to enforce (slice B6): PDF/UA-1, the accessible PDF, whose rules Typst
 * checks while it writes the file and fails on, such as an equation or an image without alt text. Only what a test
 * holds the package to is offered; the default build enforces none (spec: _Render pipeline_, step 3).
 */
export const pdfStandards = ["ua-1"] as const;
export type PdfStandard = (typeof pdfStandards)[number];

/** The resolution of review pages (spec: _CLI_, `--png`). */
const PNG_PPI = "144";

/**
 * Builds the content root's documents (or the one with `slug`).
 *
 * @throws {SheetsmithError} as `checkContent` does, and from the runner and the revision stamp
 */
export async function buildContent(
  options: BuildOptions,
): Promise<BuildReport> {
  const report = checkContent(options);
  const { root, config } = report;
  // A build that renders nothing for a document leaves nothing of an earlier build for it either.
  if (report.diagnostics.length > 0 || config === undefined) {
    for (const { slug } of report.documents) {
      removeIr(root, slug);
      removeRendered(root, slug);
    }
    return { root, outputs: [], diagnostics: report.diagnostics };
  }
  for (const ir of report.irs) writeIr(root, ir);

  const theme = loadTheme(
    config.theme,
    root,
    placeIn(path.join(root, CONFIG_FILE))(["theme"]),
  );
  if (!theme.ok) {
    for (const { slug } of report.documents) removeRendered(root, slug);
    return { root, outputs: [], diagnostics: theme.diagnostics };
  }
  stageShared(root, theme.value);
  const mathReadiness = mathCheck(theme.value);

  const outputs: BuildOutput[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const [index, ir] of report.irs.entries()) {
    const entry = report.documents[index];
    if (entry === undefined) throw new Error("an IR without its document");
    const locate = placeIn(entry.file);
    const unsupported = unsupportedNodes(ir);
    if (unsupported.length > 0) {
      for (const { what, slice, path: at } of unsupported) {
        diagnostics.push({
          code: "render/not-implemented",
          message: `${what} cannot be rendered by this version of Sheetsmith`,
          hint: `It is drawn from slice ${slice} of docs/specs/core.md on; sheetsmith check accepts it already. Remove it to build this document now.`,
          location: locate(at),
        });
      }
      removeRendered(root, ir.slug);
      continue;
    }
    const math = mathReadiness(ir, locate);
    diagnostics.push(...math.diagnostics);
    const unreadable = await probeFigures(root, ir, locate);
    const figures =
      unreadable.length > 0 ? unreadable : stageFigures(root, ir, theme.value);
    diagnostics.push(...figures);
    if (!math.ready || figures.length > 0) {
      removeRendered(root, ir.slug);
      continue;
    }
    const rendered = await renderDocument(root, ir, theme.value, {
      variants: options.variants,
      paper: options.paper ?? config.paper,
      png: options.png,
      pdfStandard: options.pdfStandard,
      suffixes: config.suffixes,
      revision: revisionOf(path.dirname(entry.file)),
      locate,
    });
    outputs.push(...rendered.outputs);
    diagnostics.push(...rendered.diagnostics);
  }
  return { root, outputs, diagnostics };
}

/**
 * Places a path of the YAML file `file` (the config, or a document) for an error the build finds after the check:
 * the file is loaded once, on the first error; should it no longer load, the error is placed at its start.
 */
function placeIn(file: string): (at: Path) => SourceLocation {
  let yaml: YamlResult | undefined;
  return (at) => {
    yaml ??= loadYamlFile(file);
    return yaml.ok ? locatePath(yaml.yaml, at) : { file, line: 1, column: 1 };
  };
}

interface RenderOptions {
  readonly variants: readonly Variant[];
  readonly paper: Config["paper"];
  readonly png: boolean;
  readonly pdfStandard: PdfStandard | undefined;
  readonly suffixes: Config["suffixes"];
  readonly revision: Revision | undefined;
  /** Places a path of the document file. */
  readonly locate: (at: Path) => SourceLocation;
}

/** Stages one document and renders its variants, side by side. */
async function renderDocument(
  root: string,
  ir: Ir,
  theme: Theme,
  options: RenderOptions,
): Promise<{ outputs: BuildOutput[]; diagnostics: Diagnostic[] }> {
  const staged = stageDocument(root, ir, theme);
  const dir = buildDir(root, ir.slug);
  // Exactly the flags of the render pipeline, step 3: root, packages, the theme's fonts only, the stamp's
  // date as the creation date, and the inputs.
  const common = [
    "--root",
    root,
    "--package-path",
    packagesDir(root),
    "--package-cache-path",
    toolPaths.vendor,
    "--ignore-system-fonts",
    "--ignore-embedded-fonts",
    ...(theme.fontDir === undefined ? [] : ["--font-path", theme.fontDir]),
    "--creation-timestamp",
    String(options.revision?.timestamp ?? 0),
    "--input",
    `paper=${options.paper}`,
    "--input",
    `revision=${options.revision?.revision ?? ""}`,
    "--input",
    `date=${options.revision?.date ?? ""}`,
    "--diagnostic-format",
    "short",
  ];

  const results = await Promise.all(
    options.variants.map(async (variant) => {
      const name = `${ir.slug}${options.suffixes[variant]}`;
      const pdf = path.join(dir, `${name}.pdf`);
      const pngPattern = new RegExp(`^${escapeRegExp(name)}-\\d+\\.png$`);
      const pngsNow = () =>
        readdirSync(dir)
          .filter((file) => pngPattern.test(file))
          .sort()
          .map((file) => path.join(dir, file));
      for (const stale of pngsNow()) rmSync(stale);
      rmSync(pdf, { force: true });

      const args = [
        ...common,
        "--input",
        `ir=${staged.input[variant]}`,
        "--input",
        `mode=${variant}`,
      ];
      const run = { what: `${ir.slug}, ${variant}`, theme };
      // Lay out and check first; compile only what passed.
      const laidOut = await runTypst([
        "eval",
        ...args,
        "--in",
        staged.entry,
        LAYOUT_EXPRESSION,
      ]);
      const found = typstDiagnostics(laidOut, run);
      const layout =
        found.length === 0 ? parseLayoutReport(laidOut.stdout) : undefined;
      if (layout !== undefined) {
        found.push(
          ...oversizeDiagnostics(
            overflows(layout),
            ir,
            variant,
            options.locate,
          ),
          ...wideGapDiagnostics(layout, ir, variant, options.locate),
          ...wideCellDiagnostics(layout, ir, variant, options.locate),
        );
      }
      if (found.length === 0) {
        found.push(
          ...typstDiagnostics(
            await runTypst([
              "compile",
              ...args,
              ...(options.pdfStandard === undefined
                ? []
                : ["--pdf-standard", options.pdfStandard]),
              staged.entry,
              pdf,
            ]),
            run,
          ),
        );
      }
      if (found.length === 0 && options.png) {
        found.push(
          ...typstDiagnostics(
            await runTypst([
              "compile",
              ...args,
              "--format",
              "png",
              "--ppi",
              PNG_PPI,
              staged.entry,
              path.join(dir, `${name}-{0p}.png`),
            ]),
            run,
          ),
        );
      }
      if (found.length > 0 || layout === undefined) {
        rmSync(pdf, { force: true });
        for (const page of pngsNow()) rmSync(page);
        return { diagnostics: found };
      }
      return {
        output: { slug: ir.slug, variant, pdf, pngs: pngsNow(), layout },
      };
    }),
  );
  return {
    outputs: results.flatMap((result) =>
      "output" in result ? [result.output] : [],
    ),
    diagnostics: results.flatMap((result) =>
      "diagnostics" in result ? result.diagnostics : [],
    ),
  };
}

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
