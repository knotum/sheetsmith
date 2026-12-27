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
 * before anything is rendered. A variant whose render failed leaves no PDF behind. A document that fails the
 * content check normally loses earlier output. A link at `build/` blocks that cleanup and adds a note.
 * The page report, `build/<slug>/pages.json`, lists every variant this build laid out, also one that
 * failed. With `png`, a variant that failed only for its page count leaves two pages for review apart from the output,
 * in `build/<slug>/overflow/<variant>/` (`pages.ts`). `BuildReport.documents` covers every requested variant, from this build's own results and never from the
 * files in `build/`.
 */
import { readdirSync, rmSync } from "node:fs";
import path from "node:path";

import {
  cleanupNotes,
  cleanupSlugs,
  contentTheme,
  normaliseContent,
} from "../check.ts";
import type { DocumentEntry } from "../config/discover.ts";
import type { Config } from "../config/schema.ts";
import {
  SheetsmithError,
  type Diagnostic,
  type SourceLocation,
} from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { buildDir, removeIr, writeIr } from "../ir/write.ts";
import { toolPaths } from "../paths.ts";
import { placeIn, type Path } from "../schema/validate.ts";
import type { PageBudget } from "../schema/document.ts";
import type { Variant } from "../schema/shared.ts";
import type { Theme } from "../theme/load.ts";
import { typstDiagnostics } from "./diagnostics.ts";
import {
  footerDiagnostics,
  gutterDiagnostics,
  headerDiagnostics,
  introductionDiagnostics,
  LAYOUT_EXPRESSION,
  misfitDiagnostics,
  overflows,
  oversizeDiagnostics,
  parseLayoutReport,
  plotDiagnostics,
  wideCellDiagnostics,
  wideGapDiagnostics,
  widePieceDiagnostics,
  type LayoutReport,
} from "./layout.ts";
import { probeFigures, stageFigures } from "./figures.ts";
import { fontCheck } from "./fonts.ts";
import { mathPackageDiagnostic } from "./math.ts";
import { prepareOutputs, previewOf, updateOutputFiles } from "./outputs.ts";
import {
  budgetDiagnostics,
  fitAdvice,
  fitOf,
  measuringBottom,
  prepareOverflow,
  removeOverflow,
  removePageReport,
  variantPages,
  writePageReport,
  type VariantPages,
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
  /** One watch session remembers the worksheet it found, even if its folder moves away. */
  readonly watch?: { previousSlug?: string };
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

/** What this build made of one requested variant. */
export interface VariantResult {
  readonly variant: Variant;
  /** Its page count once it was laid out, also if it then failed. */
  readonly pages?: number | undefined;
  /** Its page budget, when its document sets one and passed the check. */
  readonly max?: number | undefined;
  /** Its files, when this build wrote all of them. */
  readonly output?: BuildOutput | undefined;
  /**
   * PNGs of the last allowed and the first page over budget, when `png` was asked for and the page count is all that
   * failed. For review only: never output, so never in `outputs`.
   */
  readonly overflow?: readonly string[] | undefined;
}

/** A selected document with every requested variant, rendered or not. */
export interface BuiltDocument extends DocumentEntry {
  readonly variants: readonly VariantResult[];
}

export interface BuildReport {
  /** The absolute path of the content root. */
  readonly root: string;
  /** The paper size asked for, else the config's; absent when the config did not load either. */
  readonly paper?: Config["paper"] | undefined;
  readonly documents: readonly BuiltDocument[];
  /** Every output in `documents`, in the same order. */
  readonly outputs: readonly BuildOutput[];
  readonly diagnostics: readonly Diagnostic[];
  /** The last of `diagnostics`, when it ended the build before every document was rendered. */
  readonly stopped?: SheetsmithError | undefined;
  /** What fails nothing, as in `CheckReport`. */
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
 * An error of the runner or the revision stamp ends the build too, but earlier outputs may be written by then, so it is
 * reported with them (`stopped`) instead of thrown.
 *
 * @throws {SheetsmithError} as `normaliseContent` does
 */
export async function buildContent(
  options: BuildOptions,
): Promise<BuildReport> {
  const report = normaliseContent(options, options.watch?.previousSlug);
  // A partial build can leave PDFs, too. Remember only a name found by discovery.
  if (options.watch && report.documents[0]) {
    options.watch.previousSlug = report.documents[0].slug;
  }
  const { root, config } = report;
  const theme = config && contentTheme(root, config);
  const notes = [
    ...report.notes,
    ...(theme?.ok === true ? theme.value.notes : []),
  ];
  const rendered = new Map<string, readonly RenderedVariant[]>();
  const finish = (
    diagnostics: readonly Diagnostic[],
    stopped?: SheetsmithError,
  ): BuildReport => {
    const documents = report.documents.map((entry) => ({
      ...entry,
      variants: options.variants.map((variant) => {
        const result = rendered
          .get(entry.slug)
          ?.find((candidate) => candidate.variant === variant);
        return {
          variant,
          pages: result?.pages,
          max: report.budgets.get(entry.slug)?.[variant],
          output: result?.output,
          overflow: result?.overflow,
        };
      }),
    }));
    return {
      root,
      paper: options.paper ?? config?.paper,
      documents,
      outputs: documents.flatMap(({ variants }) =>
        variants.flatMap(({ output }) => output ?? []),
      ),
      diagnostics: stopped ? [...diagnostics, stopped] : diagnostics,
      stopped,
      notes,
    };
  };
  // Keep the content errors and the selection even if cleanup itself fails.
  const diagnostics = [...report.diagnostics];
  try {
    if (diagnostics.length > 0 || config === undefined || theme === undefined) {
      notes.push(...cleanupNotes(report));
      for (const slug of cleanupSlugs(report, "full")) removeIr(root, slug);
      for (const slug of cleanupSlugs(report, "student")) {
        removeRendered(root, slug);
      }
      return finish(diagnostics);
    }
    for (const ir of report.irs) writeIr(root, ir);

    if (!theme.ok) {
      diagnostics.push(...theme.diagnostics);
      for (const { slug } of report.documents) removeRendered(root, slug);
      return finish(diagnostics);
    }
    stageShared(root, theme.value);
    const fonts = fontCheck(root, theme.value);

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
      const results = await renderDocument(root, ir, theme.value, {
        variants: options.variants,
        paper: options.paper ?? config.paper,
        png: options.png,
        pdfStandard: options.pdfStandard ?? defaultPdfStandard,
        suffixes: config.suffixes,
        budget: report.budgets.get(ir.slug),
        revision: revisionOf(path.dirname(entry.file)),
        locate,
      });
      rendered.set(ir.slug, results);
      diagnostics.push(...results.flatMap((result) => result.diagnostics));
      const stopped = results.find((result) => result.stopped)?.stopped;
      if (stopped !== undefined) return finish(diagnostics, stopped);
    }
  } catch (error) {
    if (!(error instanceof SheetsmithError)) throw error;
    return finish(diagnostics, error);
  }
  return finish(diagnostics);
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

/** A variant after its render: with its output, or with what kept it from being written. */
interface RenderedVariant extends VariantResult {
  readonly diagnostics: readonly Diagnostic[];
  /** The error that ended its render from outside, such as a killed Typst; not in `diagnostics`. */
  readonly stopped?: SheetsmithError;
}

/** Stages one document and renders its variants, side by side. */
async function renderDocument(
  root: string,
  ir: Ir,
  theme: Theme,
  options: RenderOptions,
): Promise<RenderedVariant[]> {
  removePageReport(root, ir.slug);
  removeOverflow(root, ir.slug);
  const staged = stageDocument(root, ir, theme);
  const dir = buildDir(root, ir.slug);
  updateOutputFiles(ir.slug, () => {
    prepareOutputs(dir, ir.slug, options.suffixes, options.variants);
  });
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
    options.variants.map(async (variant): Promise<RenderedVariant> => {
      const name = `${ir.slug}${options.suffixes[variant]}`;
      const pdf = path.join(dir, `${name}.pdf`);
      const pngsNow = () =>
        readdirSync(dir)
          .filter((file) => previewOf(name, file))
          .sort()
          .map((file) => path.join(dir, file));
      const removeOutput = () => {
        updateOutputFiles(ir.slug, () => {
          for (const png of pngsNow()) rmSync(png);
          rmSync(pdf, { force: true });
          removeOverflow(root, ir.slug, variant);
        });
      };

      const args = [
        ...common,
        "--input",
        `ir=${staged.input[variant]}`,
        "--input",
        `mode=${variant}`,
      ];
      const run = { what: `${ir.slug}, ${variant}`, theme };
      const compilePngs = async (pattern: string, ...pages: string[]) =>
        typstDiagnostics(
          await runTypst([
            "compile",
            ...args,
            "--format",
            "png",
            "--ppi",
            PNG_PPI,
            ...pages,
            staged.entry,
            pattern,
          ]),
          run,
        );
      let counted: VariantPages | undefined;
      let overBudget: Diagnostic[] = [];
      try {
        removeOutput();
        // Lay out and check first; compile only what passed.
        const layOut = (...inputs: string[]) =>
          runTypst([
            "eval",
            ...args,
            ...inputs,
            "--in",
            staged.entry,
            LAYOUT_EXPRESSION,
          ]);
        const laidOut = await layOut();
        const found = typstDiagnostics(laidOut, run);
        const layout =
          found.length === 0 ? parseLayoutReport(laidOut.stdout) : undefined;
        if (layout !== undefined) {
          const { locate, paper } = options;
          counted = variantPages(layout.pages, variant, options.budget);
          const gaps = wideGapDiagnostics(layout, ir, variant, locate);
          const tall = overflows(layout);
          found.push(
            ...oversizeDiagnostics(tall, ir, variant, locate),
            ...introductionDiagnostics(layout, tall, ir, variant, locate),
            ...gaps,
            ...wideCellDiagnostics(layout, ir, variant, locate),
            ...widePieceDiagnostics(layout, ir, variant, locate, gaps),
            ...misfitDiagnostics(layout, ir, variant, locate),
            ...plotDiagnostics(layout, ir, variant, locate),
            ...gutterDiagnostics(layout, variant, theme.locate),
            ...headerDiagnostics(layout, variant, locate, theme.locate),
            ...footerDiagnostics(layout, ir, variant, locate),
          );
          overBudget = budgetDiagnostics(counted, variant, paper, locate);
        }
        const max = counted?.max;
        let advice: string | undefined;
        if (
          layout !== undefined &&
          counted !== undefined &&
          found.length === 0 &&
          overBudget.length > 0 &&
          max === 1
        ) {
          // Only with one page is the overhang the height to lose: more pages leave space where a block did not fit.
          const bottom = `bottom=${measuringBottom(layout)}`;
          const measured = await layOut("--input", bottom);
          const failed = typstDiagnostics(measured, run);
          found.push(...failed);
          const fit =
            failed.length === 0
              ? fitOf(layout, parseLayoutReport(measured.stdout))
              : undefined;
          if (fit !== undefined) {
            const { locate, paper } = options;
            advice = fitAdvice(fit, variant, theme.tokens.field);
            overBudget = budgetDiagnostics(
              counted,
              variant,
              paper,
              locate,
              advice,
            );
          }
        }
        if (
          found.length === 0 &&
          overBudget.length > 0 &&
          options.png &&
          max !== undefined
        ) {
          // The page count is all that failed: show where the limit falls, with the arguments of any other render.
          const overflow = prepareOverflow(root, ir.slug, variant, max, advice);
          const { hint, pngs, pattern, pages } = overflow;
          const failed = await compilePngs(pattern, "--pages", pages);
          if (failed.length === 0) {
            return {
              variant,
              ...counted,
              overflow: pngs,
              diagnostics: overBudget.map((over) => ({ ...over, hint })),
            };
          }
          found.push(...failed);
        }
        found.push(...overBudget);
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
            ...(await compilePngs(path.join(dir, `${name}-{0p}.png`))),
          );
        }
        if (found.length > 0 || layout === undefined) {
          removeOutput();
          return { variant, ...counted, diagnostics: found };
        }
        const output = { slug: ir.slug, variant, pdf, pngs: pngsNow(), layout };
        return { variant, ...counted, output, diagnostics: [] };
      } catch (error) {
        if (!(error instanceof SheetsmithError)) throw error;
        if (error.code !== "build/output-names") removeOutput();
        // Non-empty only when Typst died while it measured the overhang or drew the overflow pages.
        return { variant, ...counted, diagnostics: overBudget, stopped: error };
      }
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
    results.flatMap(({ variant, pages, output }) =>
      pages === undefined
        ? []
        : [
            [
              variant,
              {
                ...variantPages(pages, variant, options.budget),
                built: output !== undefined,
              },
            ] as const,
          ],
    ),
  );
  return results;
}
