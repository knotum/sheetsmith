/**
 * `sheetsmith build` without the printing (spec: _Render pipeline_, steps 1-4): normalise every document as
 * `sheetsmith check` does, load the theme, check the fonts each document needs from it as the check does
 * (`fonts.ts`), stage the package, the theme and each document into the content root's `build/`, and render each
 * requested variant with the pinned Typst into `build/<slug>/<slug><suffix>.pdf` (and, with `png`, one PNG per page
 * for review).
 *
 * Each variant is laid out first with `typst eval`, which reports Typst's diagnostics and the layout markers
 * (`layout.ts`); only a clean layout is compiled into the PDF (and the PNGs), with the same arguments, so the PDF is
 * the document that was checked.
 *
 * Errors are collected like the check's: a document whose formulas lack the vendored mitex or the theme's math font
 * (`render/missing-package`, `math.ts`; `render/missing-font`, `fonts.ts`), whose figures Typst cannot read (`render/figure-file`, `figures.ts`) or name a
 * font family the theme does not have (`render/missing-font`, `fonts.ts`), whose render makes Typst warn
 * (`typst/warning`), that has a unit taller than a page, a gap wider than the text column, a word or formula wider
 * than its table or side column or a starter line or axis label that does not fit its field (`layout/oversize`) or more pages than its budget (`layout/page-budget`, `pages.ts`),
 * fails on its own, and the other documents still build. Any other check error or a broken theme stops the build
 * before anything is rendered. A variant whose render failed leaves no PDF behind, and a document that is not rendered
 * at all (a check error, a broken theme, a missing font) keeps no staged file, PDF, PNG or page report of an
 * earlier build. The page report, `build/<slug>/pages.json`, lists every variant this build laid out, also one that
 * failed.
 */
import { readdirSync, rmSync } from "node:fs";
import path from "node:path";

import { contentTheme, normaliseContent } from "../check.ts";
import type { Config } from "../config/schema.ts";
import type { Diagnostic, SourceLocation } from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { buildDir, removeIr, writeIr } from "../ir/write.ts";
import { toolPaths } from "../paths.ts";
import { placeIn, type Path } from "../schema/validate.ts";
import type { PageBudget } from "../schema/document.ts";
import type { Variant } from "../schema/shared.ts";
import type { Theme } from "../theme/load.ts";
import { typstDiagnostics } from "./diagnostics.ts";
import {
  LAYOUT_EXPRESSION,
  misfitDiagnostics,
  overflows,
  oversizeDiagnostics,
  parseLayoutReport,
  wideCellDiagnostics,
  wideGapDiagnostics,
  widePieceDiagnostics,
  type LayoutReport,
} from "./layout.ts";
import { probeFigures, stageFigures } from "./figures.ts";
import { fontCheck } from "./fonts.ts";
import { mathPackageDiagnostic } from "./math.ts";
import {
  budgetDiagnostics,
  removePageReport,
  variantPages,
  writePageReport,
} from "./pages.ts";
import { revisionOf, type Revision } from "./revision.ts";
import {
  packagesDir,
  removeRendered,
  stageDocument,
  stageShared,
} from "./stage.ts";
import { runTypst } from "./typst.ts";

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
  /** The PDF standard Typst enforces on the PDFs (not the PNGs); PDF/UA-1 by default. */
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
  /** The theme's accepted print-safety findings; they fail nothing. */
  readonly notes: readonly Diagnostic[];
}

/**
 * The PDF standards a build may ask Typst to enforce (slice B6): PDF/UA-1, the accessible PDF, whose rules Typst
 * checks while it writes the file and fails on, such as an equation or an image without alt text, or `none`. Every
 * build enforces PDF/UA-1 unless told otherwise (spec: _Render pipeline_, step 3); only what a test holds the package
 * to is offered.
 */
export const pdfStandards = ["ua-1", "none"] as const;
export type PdfStandard = (typeof pdfStandards)[number];

/** The standard a build enforces when it is not told otherwise. */
export const defaultPdfStandard: PdfStandard = "ua-1";

/** The resolution of review pages (spec: _CLI_, `--png`). */
const PNG_PPI = "144";

/**
 * Builds the content root's documents (or the one with `slug`). Two builds at once in one content root break each
 * other: a caller that cannot rule that out holds `lockBuild(root)` (`src/lock.ts`), as the CLI does.
 *
 * @throws {SheetsmithError} as `normaliseContent` does, and from the runner and the revision stamp
 */
export async function buildContent(
  options: BuildOptions,
): Promise<BuildReport> {
  const report = normaliseContent(options);
  const { root, config } = report;
  const theme = config && contentTheme(root, config);
  const notes = theme?.ok === true ? theme.value.notes : [];
  // A build that renders nothing for a document leaves nothing of an earlier build for it either.
  if (
    report.diagnostics.length > 0 ||
    config === undefined ||
    theme === undefined
  ) {
    for (const { slug } of report.documents) {
      removeIr(root, slug);
      removeRendered(root, slug);
    }
    return { root, outputs: [], diagnostics: report.diagnostics, notes };
  }
  for (const ir of report.irs) writeIr(root, ir);

  if (!theme.ok) {
    for (const { slug } of report.documents) removeRendered(root, slug);
    return { root, outputs: [], diagnostics: theme.diagnostics, notes };
  }
  stageShared(root, theme.value);
  const fonts = fontCheck(root, theme.value);

  const outputs: BuildOutput[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const [index, ir] of report.irs.entries()) {
    const entry = report.documents[index];
    if (entry === undefined) throw new Error("an IR without its document");
    const locate = placeIn(entry.file);
    const mathPackage = mathPackageDiagnostic(ir, locate);
    if (mathPackage !== undefined) diagnostics.push(mathPackage);
    const font = fonts(ir);
    diagnostics.push(...font.diagnostics);
    const unreadable = await probeFigures(root, ir, locate);
    diagnostics.push(...unreadable);
    if (mathPackage !== undefined || !font.ready || unreadable.length > 0) {
      removeRendered(root, ir.slug);
      continue;
    }
    stageFigures(root, ir, theme.value);
    const rendered = await renderDocument(root, ir, theme.value, {
      variants: options.variants,
      paper: options.paper ?? config.paper,
      png: options.png,
      pdfStandard: options.pdfStandard ?? defaultPdfStandard,
      suffixes: config.suffixes,
      budget: report.budgets.get(ir.slug),
      revision: revisionOf(path.dirname(entry.file)),
      locate,
    });
    outputs.push(...rendered.outputs);
    diagnostics.push(...rendered.diagnostics);
  }
  return { root, outputs, diagnostics, notes };
}

interface RenderOptions {
  readonly variants: readonly Variant[];
  readonly paper: Config["paper"];
  readonly png: boolean;
  readonly pdfStandard: PdfStandard;
  readonly suffixes: Config["suffixes"];
  /** The document's `max_pages`, if it sets one. */
  readonly budget: PageBudget | undefined;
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
  removePageReport(root, ir.slug);
  const staged = stageDocument(root, ir, theme);
  const dir = buildDir(root, ir.slug);
  // Exactly the flags of the render pipeline, step 3: root, packages, the theme chain's fonts only, the stamp's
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
    // Of two fonts with the same family and style, Typst takes the one from the first path (verified).
    ...theme.fontDirs.flatMap((fonts) => ["--font-path", fonts]),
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

  const settled = await Promise.allSettled(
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
      const pages =
        layout && variantPages(layout.pages, variant, options.budget);
      if (layout !== undefined && pages !== undefined) {
        const { locate, paper } = options;
        const gaps = wideGapDiagnostics(layout, ir, variant, locate);
        found.push(
          ...oversizeDiagnostics(overflows(layout), ir, variant, locate),
          ...gaps,
          ...wideCellDiagnostics(layout, ir, variant, locate),
          ...widePieceDiagnostics(layout, ir, variant, locate, gaps),
          ...misfitDiagnostics(layout, ir, variant, locate),
          ...budgetDiagnostics(pages, variant, paper, locate),
        );
      }
      if (found.length === 0) {
        found.push(
          ...typstDiagnostics(
            await runTypst([
              "compile",
              ...args,
              ...(options.pdfStandard === "none"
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
        return { variant, pages, diagnostics: found };
      }
      return {
        variant,
        pages,
        output: { slug: ir.slug, variant, pdf, pngs: pngsNow(), layout },
      };
    }),
  );
  // A variant that throws ends the build only when the others have stopped writing, so the caller can release its lock.
  const results = settled.map((result) => {
    if (result.status === "rejected") throw result.reason;
    return result.value;
  });
  writePageReport(
    root,
    ir.slug,
    options.paper,
    results.flatMap((result) =>
      result.pages === undefined
        ? []
        : [
            [
              result.variant,
              { ...result.pages, built: "output" in result },
            ] as const,
          ],
    ),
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
