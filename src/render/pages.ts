/**
 * Page budgets and the page report (docs/specs/lab.md, slice C2, L-07). The page count of a variant comes from the
 * layout check's `typst eval` (`layout.ts`), so counting costs no render of its own and needs no PNG.
 *
 * `build/<slug>/pages.json` lists the variants the last build laid out, with their page counts and budgets, also one
 * that then failed (`built: false`): an author over budget sees by how much. The report never outlives its build: it is
 * removed before a document renders and with the document's other output (`removeRendered`).
 *
 * So are the overflow pages (docs/specs/build-report.md, R-08), `build/<slug>/overflow/<variant>/page-<n>.png`: the last
 * allowed and the first page over budget of a variant that `build --png` rejected for its page count alone.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Config } from "../config/schema.ts";
import type { Diagnostic, SourceLocation } from "../errors.ts";
import { buildDir } from "../ir/write.ts";
import type { PageBudget } from "../schema/document.ts";
import type { Variant } from "../schema/shared.ts";
import type { Path } from "../schema/validate.ts";
import type { Theme } from "../theme/load.ts";
import type { LayoutReport } from "./layout.ts";

type Paper = Config["paper"];

/** A variant as laid out: its page count, and its budget when the document sets one. */
export interface VariantPages {
  readonly pages: number;
  readonly max?: number;
}

/** A variant in the page report: `built` says whether this build wrote its PDF and every PNG asked for. */
export interface ReportedVariant extends VariantPages {
  readonly built: boolean;
}

const reportFile = (root: string, slug: string): string =>
  path.join(buildDir(root, slug), "pages.json");

/** The page count of `variant` with its budget, as the page report lists it. */
export function variantPages(
  pages: number,
  variant: Variant,
  budget: PageBudget | undefined,
): VariantPages {
  const max = budget?.[variant];
  return max === undefined ? { pages } : { pages, max };
}

/**
 * How a sheet misses a budget of one page (docs/specs/build-report.md, R-10): `forced`, when a page break or content
 * after a `fill` field starts a new page however short the rest is, or by how many points it is too tall.
 */
export type Fit =
  | "forced"
  | {
      readonly over: number;
      /** Whether it ends with a `fill` field, which `over` counts at its least height. */
      readonly endsWithFill: boolean;
      /** Whether it has a side block, where only the taller column counts. */
      readonly hasSide: boolean;
      /** Whether at least one row of parts occupies two columns. */
      readonly hasPairs: boolean;
    };

/**
 * The bottom edge, in points, of the text area on which a sheet laid out as `report` is measured. Twice the pages it took
 * hold all of it, also the space that a page break swallows, so only a forced break still starts a page there, and the
 * content ends in the upper half.
 */
export const measuringBottom = ({ pages, area }: LayoutReport): number =>
  2 * pages * area.bottom;

/** The fit of the sheet `report`, from its layout `tall` down to `measuringBottom`; none if that gives no sure number. */
export function fitOf(
  report: LayoutReport,
  tall: LayoutReport,
): Fit | undefined {
  if (tall.pages > 1) return "forced";
  const half = tall.area.bottom / 2;
  const endsWithFill = tall.grids.some(
    ({ edge, y }) => edge === "end" && y > half,
  );
  // A page break at the end of the document leaves the end of the sheet at the foot, wherever the content ends.
  if (tall.end > half && !endsWithFill) return undefined;
  // The end of a `fill` field's unit is the end of its least height, and nothing on a single page comes after it.
  const end = endsWithFill
    ? Math.max(...tall.units.map(({ y }) => y))
    : tall.end;
  const over = end - report.area.bottom;
  if (!Number.isFinite(over) || over <= 0) return undefined;
  const hasSide = tall.columns.some(({ column }) => column === "items");
  const hasPairs = tall.units.some(
    (unit) =>
      "through" in unit &&
      unit.through !== undefined &&
      unit.through !== unit.part,
  );
  return { over, endsWithFill, hasSide, hasPairs };
}

/** What to do about `fit`, for the author. The number is rounded up to 0.1 mm. */
export function fitAdvice(
  fit: Fit,
  variant: Variant,
  field: Theme["tokens"]["field"],
): string {
  if (fit === "forced") {
    return variant === "write"
      ? `Shortening alone does not help: a \`break\`, a \`page_break\` or content after a \`fill\` field starts a new page here. Remove the break or give the field a fixed size, ${RAISE}.`
      : `Shortening alone does not help: a \`break\` or a \`page_break\` starts a new page here. Remove it for ${variant}, ${RAISE}.`;
  }
  const over = (Math.ceil((fit.over * 254) / 72) / 10).toFixed(1);
  const space =
    variant === "write"
      ? `Squares and dots shrink in steps of ${field.grid}, writing lines and code rows in steps of ${field["line-pitch"]}.`
      : `Less writing space does not shorten ${variant}, so shorten what it prints.`;
  const fill = fit.endsWithFill
    ? " The `fill` field at the end is counted at its least height, so shorten what comes before it."
    : "";
  const side = fit.hasSide
    ? " In a side block, only the taller column counts."
    : "";
  const pairs = fit.hasPairs
    ? " In a pair of parts, only the taller column counts."
    : "";
  return `The content is about ${over} mm too tall for one page. Make it at least that much shorter in print, ${RAISE}. ${space}${fill}${side}${pairs}`;
}

const RAISE = "or raise the variant's number in max_pages";

/** `layout/page-budget` for a variant with more pages than its budget, at the budget's value in the document. */
export function budgetDiagnostics(
  { pages, max }: VariantPages,
  variant: Variant,
  paper: Paper,
  locate: (at: Path) => SourceLocation,
  advice = `Shorten the content or its writing space, ${RAISE}.`,
): Diagnostic[] {
  if (max === undefined || pages <= max) return [];
  return [
    {
      code: "layout/page-budget",
      message: `${variant} has ${pages} pages on ${paper} paper, over its budget of ${max}`,
      hint: `${advice} If this is the variant's only error, \`build --png\` shows the pages at the limit.`,
      location: locate(["max_pages", variant]),
    },
  ];
}

const overflowDir = (root: string, slug: string): string =>
  path.join(buildDir(root, slug), "overflow");

/** Where the overflow pages of one variant go, and what Typst needs to write them. */
export interface OverflowPages {
  /** For Typst's `--pages`: the last allowed page and the first one over budget. */
  readonly pages: string;
  /** The output with Typst's placeholder for the page number. */
  readonly pattern: string;
  /** The two files, in that order. */
  readonly pngs: readonly string[];
  /** The hint of `layout/page-budget` once the files are there. */
  readonly hint: string;
}

/** The overflow pages of a `variant` with more pages than its budget `max`, in a new folder. */
export function prepareOverflow(
  root: string,
  slug: string,
  variant: Variant,
  max: number,
  advice = `Shorten the content or its writing space until everything fits, ${RAISE}.`,
): OverflowPages {
  const dir = path.join(overflowDir(root, slug), variant);
  mkdirSync(dir, { recursive: true });
  const shown = [max, max + 1];
  return {
    pages: shown.join(","),
    pattern: path.join(dir, "page-{p}.png"),
    pngs: shown.map((page) => path.join(dir, `page-${page}.png`)),
    hint: `Open page-${max}.png (the last allowed page) and page-${max + 1}.png (the first one over) in build/${slug}/overflow/${variant}/ of the content root. ${advice}`,
  };
}

/** Removes the overflow pages of the document `slug`, of every variant or of one. */
export function removeOverflow(
  root: string,
  slug: string,
  variant?: Variant,
): void {
  const dir = path.join(overflowDir(root, slug), variant ?? "");
  rmSync(dir, { recursive: true, force: true });
}

/** Writes the page report of the document `slug`; without a variant laid out there is nothing to report. */
export function writePageReport(
  root: string,
  slug: string,
  paper: Paper,
  laidOut: readonly (readonly [Variant, ReportedVariant])[],
): void {
  if (laidOut.length === 0) return;
  const report = { paper, variants: Object.fromEntries(laidOut) };
  writeFileSync(reportFile(root, slug), `${JSON.stringify(report, null, 2)}\n`);
}

/** Removes the page report an earlier build left for the document `slug`. */
export function removePageReport(root: string, slug: string): void {
  rmSync(reportFile(root, slug), { force: true });
}
