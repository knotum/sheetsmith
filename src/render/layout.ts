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
 *
 * Gaps (slice B2) carry markers too, at the top left and the bottom right corner of each blank and slot
 * (`typst/src/gaps.typ`): `gapBoxes` reads their size and place back, which is how the render tests check the gap
 * widths and the gap line pitch (spec: _Test contract_, "Gap sizes and the gap line pitch"). A blank or slot is never
 * broken across lines, so one wider than the rest of its line moves to the next, and one wider than the text column
 * runs off the right edge of the page, again without a warning: `wideGaps` finds every box that ends right of the
 * text area, and the build fails it with `layout/oversize` at the field that holds the gap (`wideGapDiagnostics`).
 * The markers carry no place in the document; the gaps a variant draws are matched to them in document order.
 */
import { z } from "zod";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { partPaths } from "../ir/paths.ts";
import { walkIr } from "../ir/walk.ts";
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

const gapMarker = z.strictObject({
  edge: z.enum(["start", "end"]),
  /** A text gap's blank, or a math gap's slot. */
  kind: z.enum(["text", "math"]),
  page: z.int().min(1),
  /** From the left and the top of the page, in points. */
  x: z.number(),
  y: z.number(),
});

const layoutReportSchema = z.strictObject({
  /** The bottom and right edges of the text area, from the top and the left of the page, in points. */
  area: z.strictObject({ bottom: z.number(), right: z.number() }),
  units: z.array(marker),
  gaps: z.array(gapMarker),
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

/** A gap's blank or slot as laid out, in points: its top left corner, its width and its height. */
export interface GapBox {
  readonly kind: "text" | "math";
  readonly page: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The blank or slot of every gap of `report`, in document order.
 *
 * @throws {Error} for markers that do not alternate start, end of one kind: the package emits both in one box, so it
 * is a bug
 */
export function gapBoxes(report: LayoutReport): GapBox[] {
  const boxes: GapBox[] = [];
  for (let index = 0; index < report.gaps.length; index += 2) {
    const start = report.gaps[index];
    const end = report.gaps[index + 1];
    if (
      start?.edge !== "start" ||
      end?.edge !== "end" ||
      start.kind !== end.kind ||
      start.page !== end.page
    ) {
      throw new Error(`the gap markers do not pair up at ${index}`);
    }
    boxes.push({
      kind: start.kind,
      page: start.page,
      x: start.x,
      y: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
    });
  }
  return boxes;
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

/**
 * A box may end this far right of the text area: a gap of width `line` ends at its edge, give or take Typst's
 * floating point, and nothing narrower than a hair can be seen.
 */
const GAP_TOLERANCE_PT = 0.1;

/** The index, in document order, of every gap box of `report` that ends right of the text area. */
export function wideGaps(report: LayoutReport): number[] {
  return gapBoxes(report).flatMap((box, index) =>
    box.x + box.width > report.area.right + GAP_TOLERANCE_PT ? [index] : [],
  );
}

/**
 * The path in the file of the field that holds each gap `variant` draws as a blank or slot, in document order: every
 * gap in `write`; in `compact`, which draws no work field, all but those in a field's label; none in `solution` and
 * `key`, which print the answers. The parts' answer fields hold no gap (`lint/gap-in-solution`), the document's lead
 * and given values neither (`lint/gap-outside-problem`).
 */
function blankPaths(ir: Ir, variant: Variant): Path[] {
  if (variant !== "write" && variant !== "compact") return [];
  return [...walkIr(ir)].flatMap((visit) => {
    if (visit.kind !== "node") return [];
    if (variant === "compact" && visit.path.includes("work")) return [];
    const { node } = visit;
    const count =
      node.type === "gap"
        ? 1
        : node.type === "math" || node.type === "math_display"
          ? (node.gaps?.length ?? 0)
          : 0;
    return Array.from({ length: count }, () => visit.path);
  });
}

/**
 * `layout/oversize` for each gap of `report` that runs off the page, at the field that holds it.
 *
 * @throws {Error} when the variant drew another number of gaps than the IR holds for it: a bug in Sheetsmith
 */
export function wideGapDiagnostics(
  report: LayoutReport,
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  const paths = blankPaths(ir, variant);
  const boxes = gapBoxes(report);
  if (boxes.length !== paths.length) {
    throw new Error(
      `${ir.slug}, ${variant}: ${boxes.length} gaps drawn, ${paths.length} in the IR`,
    );
  }
  return wideGaps(report).map((index) => {
    const box = boxes[index];
    const at = paths[index];
    if (box === undefined || at === undefined) {
      throw new Error(`no gap at ${index}`);
    }
    const width = (box.width * 25.4) / 72;
    return {
      code: "layout/oversize",
      message: `a gap ${width.toFixed(0)} mm wide runs off the right edge of the page in ${variant}`,
      hint: "A gap is never broken across lines, so it must fit the text column, less the space of a part's label: make it narrower, or write width=line for the rest of the line.",
      location: locate(at),
    };
  });
}
