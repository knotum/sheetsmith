/**
 * The layout check (spec: _Page breaking_, _Render pipeline_ step 4). Typst lets an unbreakable block that is taller
 * than the text area run off the bottom of the page without a warning (verified), so the renderer wraps every
 * unbreakable unit in a block with a start and an end marker (`typst/src/markers.typ`), and the CLI reads them back
 * after layout: a unit whose end lies below the text area, or on another page than its start, fails the build with
 * `layout/oversize` and the id of its part.
 *
 * The markers are read with `typst eval --in build/<slug>/render.typ`, with the same arguments as the compile:
 * Typst lays the document out as it would for the PDF and evaluates the package's `layout-report()` against the
 * result, which returns every marker with its page and position as JSON on stdout. This needs no file in the PDF
 * and no second format; `typst query`, the older way, is deprecated in Typst 0.15.
 *
 * The end marker is placed at the unit's measured height below its start (see `markers.typ` for why), so with the
 * current package it always shares its start's page; the page comparison stays, as the spec states the rule, for a
 * unit that a later change might let break.
 *
 * Units in phase A: a part's prompt with its first work field (field 0; only the field's first 30 mm when it is
 * taller than 120 mm) and every further field up to 120 mm (field n). Notes, figures, table rows and side blocks
 * join with their slices.
 */
import { z } from "zod";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { partPaths } from "../ir/paths.ts";
import type { Path } from "../schema/validate.ts";
import type { Variant } from "../schema/shared.ts";
import { packageSpec } from "./stage.ts";

/** The code `typst eval` runs in the laid-out document: the package's report of its markers. */
export const LAYOUT_EXPRESSION = `{ import "${packageSpec}": layout-report; layout-report() }`;

const marker = z.strictObject({
  edge: z.enum(["start", "end"]),
  part: z.string(),
  field: z.int().min(0),
  page: z.int().min(1),
  /** From the top of the page, in points. */
  y: z.number(),
});

const layoutReportSchema = z.strictObject({
  /** The bottom edge of the text area, from the top of the page, in points. */
  area: z.strictObject({ bottom: z.number() }),
  units: z.array(marker),
});

export type LayoutReport = z.output<typeof layoutReportSchema>;

/**
 * The report `typst eval` printed.
 *
 * @throws {Error} when it is not one: the package and this schema disagree, a bug in Sheetsmith
 */
export function parseLayoutReport(stdout: string): LayoutReport {
  return layoutReportSchema.parse(JSON.parse(stdout));
}

/** A unit that does not fit: its end lies below the text area, or on another page than its start. */
export interface Overflow {
  readonly part: string;
  /** 0: the part's prompt with its first field; n: its field n. */
  readonly field: number;
  readonly split: boolean;
}

/** Typst's positions are floating point; a unit that ends exactly at the bottom edge fits. */
const TOLERANCE_PT = 0.01;

/**
 * Every unit of `report` that does not fit, in document order.
 *
 * @throws {Error} for a marker without its partner: the package emits both in one block, so it is a bug
 */
export function overflows(report: LayoutReport): Overflow[] {
  const key = (unit: { part: string; field: number }) =>
    JSON.stringify([unit.part, unit.field]);
  const starts = new Map(
    report.units
      .filter((unit) => unit.edge === "start")
      .map((unit) => [key(unit), unit]),
  );
  const ends = report.units.filter((unit) => unit.edge === "end");
  if (ends.length !== starts.size) {
    throw new Error("the layout markers do not pair up");
  }
  return ends.flatMap((end) => {
    const start = starts.get(key(end));
    if (start === undefined) {
      throw new Error(`a layout marker without its start: ${key(end)}`);
    }
    const split = end.page !== start.page;
    return split || end.y > report.area.bottom + TOLERANCE_PT
      ? [{ part: end.part, field: end.field, split }]
      : [];
  });
}

/** `layout/oversize` for each overflow, at the part (or field) in the document; `locate` maps a path in the file. */
export function oversizeDiagnostics(
  found: readonly Overflow[],
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  const paths = partPaths(ir);
  return found.map(({ part, field, split }) => {
    const partPath = paths.get(part);
    if (partPath === undefined) {
      throw new Error(`a layout marker names the unknown part "${part}"`);
    }
    const problem = split ? "breaks across pages" : "is taller than a page";
    return field === 0
      ? {
          code: "layout/oversize",
          message: `part "${part}" does not fit in ${variant}: its prompt with its first work field ${problem}`,
          hint: "A part's prompt is printed on one page with its first field (only the first 30 mm of a field taller than 120 mm). Shorten the prompt (context before the part can be a text item of its own) or make the first field smaller.",
          location: locate(partPath),
        }
      : {
          code: "layout/oversize",
          message: `part "${part}" does not fit in ${variant}: its work field ${field + 1} ${problem}`,
          hint: "A work field up to 120 mm is never split across pages: make it smaller, or write it as two fields.",
          location: locate([...partPath, "work", field]),
        };
  });
}
