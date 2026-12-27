/**
 * The layout check (spec: _Page breaking_, _Render pipeline_ step 4). Typst lets an unbreakable block that is taller
 * than the text area run off the bottom of the page without a warning (verified), so the renderer wraps every
 * unbreakable unit in a block with a start and an end marker (`typst/src/markers.typ`), and the CLI reads them back
 * after layout: a unit whose end lies below the text area, or on another page than its start, fails the build with
 * `layout/oversize` at its place in the document.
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
 * taller than 120 mm; in lab slice C2 with all its fields when the last has the size `fill` and they fit on a page with
 * its minimum) and every further field up to 120 mm (field n), named by the part's id. In compact and solution (lab
 * slice C1b) the prompt is one unit with the field to tick right after it, whatever its number, marked `prompt`. Slice B4 adds a note and
 * a table row, named by the block's place in the IR (`blockAt` in `src/ir/paths.ts`) and, for a row, its index among
 * the printed rows; every cell of a row is a unit with the row's name, and a table's head, which Typst lays out again
 * on every page the table spans, brings its markers along each time. So a name may occur more than once: its markers
 * are paired in order, each start with the next end, and a unit that does not fit is reported once. Slice B5 adds a
 * figure with its caption, a figure row and a side block, named like a note; the parts beside a side block's figure
 * keep their own units, and a unit inside one that is reported is not reported again (a part beside a figure, a note
 * in its solution). A table cell's start marker also gives the cell's position, the room for its content
 * within the inset and, for content that cannot break (a number of a decimal column), its width: Typst sets content
 * wider than its cell past the cell's edges, over the next cell or off the page, without a warning, and `measure`
 * cannot tell, as it returns at most the width it is given. `wideCellDiagnostics` fails such a number with
 * `layout/oversize` at the cell, and a column that is left no room or ends right of the text area: Typst gives an
 * auto column no width at the text area's edge when the shares in `widths` leave it no room.
 *
 * In any text, a piece the line breaker cannot split (a word, a formula between two of its operators, a display formula,
 * inline code between two spaces) may be wider than its room. The package finds such a piece with Typst's own line
 * breaker (`too-wide` in `markers.typ`) and reports it, and only it: a cell's end marker gives the piece's width, and
 * any other text gets a marker with its place in the IR. `widePieceDiagnostics` fails each with `layout/oversize` at
 * its cell or field, and so each line of a code listing (docs/specs/listings.md) wider than its frame leaves room for,
 * at that line of the file. The title block, a problem's header and the key's entries use the same markers.
 * A label that crosses into a prompt or key entry reports the minimum gutter (`gutterDiagnostics`).
 * The package checks the running header's and footer's width and height itself and marks a page where one
 * does not fit (`headerDiagnostics` and `footerDiagnostics`, docs/specs/print.md, P-09 and P-10).
 *
 * In a work field (docs/specs/lab.md, slice C1a) a line of a code field's starter, a graph's axis label and the cells
 * of a grid never break either: the package measures each and marks only one larger than its room, which
 * `misfitDiagnostics` fails with `layout/oversize` at the field.
 *
 * In a plot (docs/specs/plots.md) the package marks a grid whose cells would be too small, an axis with room for fewer
 * than two numbers, a label larger than its room, and a line's label with no place that is clear of the other lines;
 * `plotDiagnostics` fails each with `layout/oversize` at its key.
 *
 * Gaps (slice B2) carry markers too, at the top left and the bottom right corner of each blank and slot
 * (`typst/src/gaps.typ`): `gapBoxes` reads their size and place back, which is how the render tests check the gap
 * widths and the gap line pitch (spec: _Test contract_, "Gap sizes and the gap line pitch"). A blank or slot is never
 * broken across lines, so one wider than the rest of its line moves to the next, and one wider than the text column
 * runs off the right edge of the page, again without a warning: the build fails every box that ends right of the text
 * area, every box in a table cell that runs past the cell's room, and (slice B5) every box in a column of a side block
 * or a figure row that runs past the column, whose top left corner and width the package marks, with
 * `layout/oversize` at the field that holds the gap (`wideGapDiagnostics`). The gap markers carry no place in the document; the gaps a variant draws are matched
 * to them in the order the package draws them, which `walkIr` follows (a table's caption first; a transposed table
 * head entry by head entry with its values). A table cell that is exactly one gap is an empty box with the gap's
 * markers, so it is one gap box like any other, and a table's head, which is drawn again on every page, holds no gap
 * (`lint/gap-in-table-head`), so every gap of the IR is drawn exactly once.
 */
import { z } from "zod";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import {
  CANDIDATE_LABELS,
  type Ir,
  type IrItem,
  type IrSideItem,
  type IrWorkField,
  type IrWorkTable,
} from "../ir/schema.ts";
import {
  blockAt,
  partPaths,
  partsOf,
  problemPath,
  type MarkedBlock,
} from "../ir/paths.ts";
import { walkIr } from "../ir/walk.ts";
import { columnsOf } from "../schema/listing.ts";
import type { Path } from "../schema/validate.ts";
import type { Variant } from "../schema/shared.ts";
import type { InlineNode, InlineRoot, TextRoot } from "../text/nodes.ts";
import { packageSpec } from "./stage.ts";

/** The code `typst eval` runs in the laid-out document: the package's report of its markers. */
export const LAYOUT_EXPRESSION = `{ import "${packageSpec}": layout-report; layout-report() }`;

/** Where a unit marker lies. */
const position = {
  edge: z.enum(["start", "end"]),
  page: z.int().min(1),
  /** From the left and the top of the page, in points. */
  x: z.number(),
  y: z.number(),
};

/**
 * What a unit is: one of a part's (`markers.typ`), or a note or a table row, by the block's place in the IR; a cell of
 * the table in a part's work (docs/specs/tables.md) by the part and its field.
 */
const partUnit = { part: z.string(), field: z.int().min(0) };
const blockUnit = { block: z.array(z.int().min(0)).min(2).max(4) };
const cellUnit = {
  row: z.int().min(0).optional(),
  /**
   * A table cell's start marker: its printed column, its inset at either side and the width left for its content,
   * and the width of content that cannot break (a number of a decimal column), in points.
   */
  column: z.int().min(0).optional(),
  inset: z.number().optional(),
  room: z.number().optional(),
  least: z.number().optional(),
  /**
   * A table cell's end marker, with its column, when a piece of its text that cannot break is wider than its room: the
   * width of the widest such piece, in points.
   */
  piece: z.number().optional(),
};

const marker = z.union([
  z.strictObject({
    ...position,
    ...partUnit,
    ...cellUnit,
    /** The unit starts with the part's prompt: in compact and solution, the field to tick or table right after it. */
    prompt: z.literal(true).optional(),
    /** A whole row of parts, from `part` to `through` inclusive. */
    through: z.string().optional(),
    /** The start marker of a part's first unit: its height with what introduces it (P-05), in points. */
    introduced: z.number().optional(),
  }),
  z.strictObject({ ...position, ...blockUnit, ...cellUnit }),
]);

const gapMarker = z.strictObject({
  edge: z.enum(["start", "end"]),
  /** A text gap's blank, or a math gap's slot. */
  kind: z.enum(["text", "math"]),
  page: z.int().min(1),
  /** From the left and the top of the page, in points. */
  x: z.number(),
  y: z.number(),
});

/**
 * The top left corner and width in points of a column of parts (`part`), a side block (`items` or `figure`) or a
 * figure row (the figure's index).
 */
const columnMarker = z.strictObject({
  block: z.array(z.int().min(0)).min(2).max(4),
  column: z.union([z.enum(["items", "figure", "part"]), z.int().min(0)]),
  room: z.number(),
  page: z.int().min(1),
  x: z.number(),
  y: z.number(),
});

/**
 * A text (or the name of a note's kind) that holds a piece wider than its room, by the keys and indices that lead to it
 * from the item at `block` in the IR, `[problem, item]`, or from the problem, `[problem]`, or the meta, `[]`; with the
 * width of its widest piece and the room, in points. `within` names the block of a text of several: its index and, for
 * a list, the item's. Or a line of a code listing, by its place in `body`, `["body", line]`: `block` is then the place
 * of the listing itself, also in a solution (`blockAt` in `src/ir/paths.ts`).
 */
const pieceMarker = z.strictObject({
  block: z.array(z.int().min(0)).max(4),
  path: z.array(z.union([z.string(), z.int().min(0)])).min(1),
  within: z.array(z.int().min(0)).max(2),
  piece: z.number(),
  room: z.number(),
});

/**
 * A corner of the ruled area (dots, squares or a graph) or of a `fill` field of any type of a part's work, or a graph's
 * origin, where its axes cross (docs/specs/lab.md, slices C1a and C2). The build does not read them; the render tests measure the grid with them.
 */
const gridMarker = z.strictObject({
  ...position,
  ...partUnit,
  edge: z.enum(["start", "origin", "end"]),
});

/**
 * Something of a part's work field that never breaks and is larger than its room (docs/specs/lab.md, slice C1a): the
 * widest line of a code field's starter, a graph's axis label or the grid, whose cells keep their size; or (slice C1b)
 * the widest piece of an option or a statement, or of a prompt or a candidate to match (docs/specs/matching.md); or the
 * image or the plot of a canvas (docs/specs/canvas.md). In points.
 */
const misfitMarker = z.strictObject({
  ...partUnit,
  what: z.enum([
    ...(["starter", "entry", "prompt", "candidate"] as const),
    ...(["x", "y", "grid", "image", "plot"] as const),
  ]),
  side: z.enum(["width", "height"]),
  needed: z.number(),
  room: z.number(),
  /** The line of the starter, or the option, statement, prompt or candidate as printed, from 1. */
  nth: z.int().min(1).optional(),
});

/**
 * Something in a plot (docs/specs/plots.md) that is larger than its room, in points: a cell of the grid, the numbers of
 * an axis, or a label. `within` names the plot in a figure row (its index) or a side block; the plot of a canvas is
 * named by its part and field.
 */
const plotProblem = {
  /** `line-place` is a line's label without a place `needed` away from every other line. */
  what: z.enum([
    ...["cell", "x-numbers", "y-numbers", "x", "y"],
    ...["point", "line", "line-place"],
  ] as const),
  side: z.enum(["width", "height"]),
  needed: z.number(),
  room: z.number(),
  /** The point or the line whose label it is, from 1. */
  nth: z.int().min(1).optional(),
};
const plotMarker = z.union([
  z.strictObject({
    ...plotProblem,
    ...blockUnit,
    within: z.union([z.int().min(0), z.literal("figure")]).optional(),
  }),
  z.strictObject({ ...plotProblem, ...partUnit }),
]);

const layoutReportSchema = z.strictObject({
  /** How many pages the variant has. */
  pages: z.int().min(1),
  /** Where the sheet ends on its last page, from the top, in points; read only to measure a fit (`pages.ts`). */
  end: z.number(),
  /** The top, bottom and right edges of the text area, from the top and the left of the page, in points. */
  area: z.strictObject({
    top: z.number(),
    bottom: z.number(),
    right: z.number(),
  }),
  /** Minimum space.label-gutter in points when a part or key label crosses its column. Zero when all fit. */
  gutter: z.number().nonnegative(),
  /** The fields of running headers that do not fit (docs/specs/print.md, P-10). */
  headers: z.array(
    z.enum([
      "title",
      "topic",
      "subject",
      "header.name",
      "header.tagline",
      "header.logo-size",
      "header.bar.height",
      "header.bar.line",
      "space.block",
      "space.problem",
    ]),
  ),
  /** The pages whose footer has no arrangement that fits (docs/specs/print.md, P-09). */
  footers: z.array(z.int().min(1)),
  units: z.array(marker),
  /** The page on which the headings, given values and short texts that move with a part start. */
  introductions: z.array(
    z.strictObject({ part: z.string(), page: z.int().min(1) }),
  ),
  gaps: z.array(gapMarker),
  pieces: z.array(pieceMarker),
  columns: z.array(columnMarker),
  misfits: z.array(misfitMarker),
  plots: z.array(plotMarker),
  grids: z.array(gridMarker),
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

/**
 * A unit: a part's prompt with its first field (`field` 0 in write; in compact and solution `prompt` with the field to
 * tick right after it) or its field n, or a note or a table's printed row `row` (from 0, the head row first unless the
 * table is transposed) at the place `block` in the IR, or such a row of the table that is the part's field.
 */
export type Unit =
  | {
      readonly part: string;
      readonly field: number;
      readonly prompt?: true;
      readonly through?: string;
      readonly row?: number;
    }
  | { readonly block: readonly number[]; readonly row?: number };

/** A unit that does not fit: its end lies below the text area, or on another page than its start. */
export interface Overflow {
  readonly unit: Unit;
  readonly split: boolean;
}

/** The unit a marker belongs to. */
const unitOf = (marker: LayoutReport["units"][number]): Unit => ({
  ...("part" in marker
    ? {
        part: marker.part,
        field: marker.field,
        ...(marker.prompt === undefined ? {} : { prompt: marker.prompt }),
        ...(marker.through === undefined ? {} : { through: marker.through }),
      }
    : { block: marker.block }),
  ...(marker.row === undefined ? {} : { row: marker.row }),
});

/** Typst's positions are floating point; a unit that ends exactly at the bottom edge fits. */
const TOLERANCE_PT = 0.01;

/**
 * Every unit of `report` that does not fit, once each, in document order. A unit's markers are paired in order, each
 * end with the earliest start of the same unit that is still open: a row's cells and a repeated head share a name.
 *
 * @throws {Error} for a marker without its partner: the package emits both in one block, so it is a bug
 */
export function overflows(report: LayoutReport): Overflow[] {
  const open = new Map<string, LayoutReport["units"][number][]>();
  const found = new Map<string, Overflow>();
  for (const marker of report.units) {
    const unit = unitOf(marker);
    const key = JSON.stringify(unit);
    const starts = open.get(key) ?? [];
    open.set(key, starts);
    if (marker.edge === "start") {
      starts.push(marker);
      continue;
    }
    const start = starts.shift();
    if (start === undefined) {
      throw new Error(`a layout marker without its start: ${key}`);
    }
    const split = marker.page !== start.page;
    if (
      (split || marker.y > report.area.bottom + TOLERANCE_PT) &&
      !found.has(key)
    ) {
      found.set(key, { unit, split });
    }
  }
  if ([...open.values()].some((starts) => starts.length > 0)) {
    throw new Error("the layout markers do not pair up");
  }
  return [...found.values()];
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

/** The part, or row of one or two parts, named by an unbreakable unit. */
const partName = (part: string, through?: string) =>
  through === undefined
    ? `part "${part}"`
    : through === part
      ? `the row of part "${part}"`
      : `the row of parts "${part}" and "${through}"`;

/**
 * `layout/oversize` for each overflow, at the part (or field), the block or the table row in the document; `locate`
 * maps a path in the file. Once a table's head does not fit, only the head is reported: every row after it is pushed
 * down by it, and a row would be reported that is not too tall itself. A unit inside another that is reported - a part
 * beside a side block's figure, a table in its solution - is not reported again.
 */
export function oversizeDiagnostics(
  found: readonly Overflow[],
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  const paths = partPaths(ir);
  const tallHeads = new Set(
    found.flatMap(({ unit }) =>
      "block" in unit &&
      (unit.row ?? 0) === 0 &&
      blockAt(ir, unit.block).block.type === "table"
        ? [JSON.stringify(unit.block)]
        : [],
    ),
  );
  const reported = found.flatMap(
    ({ unit, split }): { path: Path; diagnostic: Diagnostic }[] => {
      const problem = split ? "breaks across pages" : "is taller than a page";
      if ("block" in unit) {
        const { block, path } = blockAt(ir, unit.block);
        const pushedDown =
          block.type === "table" &&
          !block.transpose &&
          (unit.row ?? 0) > 0 &&
          tallHeads.has(JSON.stringify(unit.block));
        if (pushedDown) return [];
        const diagnostic = blockOversize(
          block,
          path,
          unit.row,
          `${problem} in ${variant}`,
          locate,
        );
        return [{ path, diagnostic }];
      }
      const { part, field, prompt, row } = unit;
      // A row of the table in a part's work: its field is a unit too, and holds it.
      if (row !== undefined) return [];
      const partPath = paths.get(part);
      if (partPath === undefined) {
        throw new Error(`a layout marker names the unknown part "${part}"`);
      }
      if (unit.through !== undefined) {
        const diagnostic: Diagnostic = {
          code: "layout/oversize",
          message: `${partName(part, unit.through)} ${problem} in ${variant}`,
          hint: "A row of parts stays together. Shorten the prompts or fields, or give a long part its own width with span: full.",
          location: locate(partPath),
        };
        return [{ path: partPath, diagnostic }];
      }
      const diagnostic: Diagnostic =
        prompt === true || (field === 0 && variant === "write")
          ? {
              code: "layout/oversize",
              message: `part "${part}" does not fit in ${variant}: its prompt with its ${field === 0 ? "first work field" : `work field ${field + 1}, the first it prints,`} ${problem}`,
              hint: "A part's prompt is printed on one page with its first field (only the first 30 mm of a field taller than 120 mm, about 40 mm of a fill field). Shorten the prompt (context before the part can be a text item of its own) or make the first field smaller.",
              location: locate(partPath),
            }
          : {
              code: "layout/oversize",
              message: `part "${part}" does not fit in ${variant}: its work field ${field + 1} ${problem}`,
              hint: "A work field up to 120 mm is never split across pages: make it smaller, or write it as two fields. A graph, a canvas, a table, choices, true/false statements and pairs to match are never split at all.",
              location: locate([...partPath, "work", field]),
            };
      return [{ path: partPath, diagnostic }];
    },
  );
  return reported
    .filter(({ path }) => !reported.some((outer) => isInside(path, outer.path)))
    .map(({ diagnostic }) => diagnostic);
}

/** Every label uses the same theme token. Report only the width needed by the widest one. */
export function gutterDiagnostics(
  { gutter }: LayoutReport,
  variant: Variant,
  themeLocation: (path: Path) => SourceLocation,
): Diagnostic[] {
  if (gutter === 0) return [];
  return [
    {
      code: "layout/oversize",
      message: `a label runs into the ${variant === "key" ? "answer" : "prompt"} column in ${variant}`,
      hint: `Increase space.label-gutter to at least ${tenths(gutter, Math.ceil)} mm in the theme.`,
      location: themeLocation(["space", "label-gutter"]),
    },
  ];
}

/** The same header is repeated on every page. Point once to the document field or the theme that set it. */
export function headerDiagnostics(
  { headers: [field], pieces }: LayoutReport,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
  themeLocation: (path: Path) => SourceLocation,
): Diagnostic[] {
  if (
    field === undefined ||
    pieces.some(({ block, path }) => block.length === 0 && path[0] === field)
  )
    return [];
  const band = field.startsWith("header.bar.");
  const logoFallback = field === "space.problem";
  const item = logoFallback ? "the logo sized by space.problem" : field;
  const action = logoFallback
    ? "Set header.logo-size to a value smaller than space.problem"
    : band || field === "space.block" || field === "header.logo-size"
      ? `Reduce ${field}`
      : `Shorten ${field}`;
  const hint =
    field === "title"
      ? " Use header.right: topic for a shorter running title."
      : field === "subject"
        ? " The subject name comes from subjects in the config."
        : "";
  return [
    {
      code: "layout/oversize",
      message: band
        ? `the band leaves no room for the running header in ${variant}`
        : `the running header has too little room for ${item} in ${variant}`,
      hint: `${action} or increase page.margin.top in the theme.${hint}`,
      location: field.includes(".")
        ? themeLocation(field.split("."))
        : locate([field]),
    },
  ];
}

/**
 * `layout/oversize` once for a variant with a footer that fits in no arrangement (docs/specs/print.md, P-09), at the
 * document's authors, usually its longest text.
 */
export function footerDiagnostics(
  { footers: [page] }: LayoutReport,
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  if (page === undefined) return [];
  return [
    {
      code: "layout/oversize",
      message: `the footer does not fit in ${variant}, first on page ${page}: its text would overlap or end less than 3 mm above the paper's edge`,
      hint: "Shorten the names in `authors`, for example to initials and surnames, or name a group instead. In the theme, a larger `page.margin.bottom` or shorter `footer` templates make room.",
      location: locate(ir.meta.authors === undefined ? [] : ["authors"]),
    },
  ];
}

/**
 * `layout/oversize` at each part whose first unit fits on a page, but not with the headings, given values and short
 * texts that move with it (docs/specs/print.md, P-05). They would take a page of their own. Both the measured height
 * and the pages must say so. A part with a unit in `found` is reported already.
 */
export function introductionDiagnostics(
  report: LayoutReport,
  found: readonly Overflow[],
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  const paths = partPaths(ir);
  const failed = new Set(
    found.flatMap(({ unit }) => ("part" in unit ? [unit.part] : [])),
  );
  const starts = new Map(
    report.introductions.map(({ part, page }) => [part, page]),
  );
  return report.units.flatMap((unit): Diagnostic[] => {
    if (!("part" in unit) || unit.introduced === undefined) return [];
    const { part, page } = unit;
    const over = unit.introduced - (report.area.bottom - report.area.top);
    const start = starts.get(part);
    if (
      over <= TOLERANCE_PT ||
      start === undefined ||
      start === page ||
      failed.has(part)
    ) {
      return [];
    }
    const path = paths.get(part);
    if (path === undefined) {
      throw new Error(`a layout marker names the unknown part "${part}"`);
    }
    const mm = (Math.ceil((over * 254) / 72) / 10).toFixed(1);
    return [
      {
        code: "layout/oversize",
        message: `${partName(part, unit.through)} does not fit in ${variant} with what introduces it: the heading, given values or short text before it would stand alone on page ${start}, as together they are about ${mm} mm taller than a page`,
        hint:
          unit.through === undefined
            ? `Make the part's first printed field, its prompt or the text before it at least ${mm} mm shorter in print, or split a long list into two parts. To print the introduction on a page of its own on purpose, set page_break on the part.`
            : `Shorten the row or its introduction by at least ${mm} mm, or give a long part the whole width with span: full. To start the row on a new page, set page_break on its first part.`,
        location: locate(path),
      },
    ];
  });
}

/** Whether the path `inner` lies strictly inside the path `outer`. */
const isInside = (inner: Path, outer: Path): boolean =>
  inner.length > outer.length &&
  outer.every((key, index) => inner[index] === key);

/**
 * How a message names a marked block: "table 1" or "figure 2", with its id when it has one, or where it stands; a
 * figure row and a side block by the figures they hold.
 */
function blockName(block: MarkedBlock): string {
  const id = "id" in block && block.id !== undefined ? ` "${block.id}"` : "";
  switch (block.type) {
    case "note":
      return `the note${id}`;
    case "code":
      return `the code listing${id}`;
    case "figures": {
      const numbers = block.figures.flatMap((figure) =>
        "number" in figure ? [figure.number] : [],
      );
      return numbers.length === 0
        ? "the figure row in a solution"
        : `the row of figures ${numbers.join(", ")}`;
    }
    case "wordbank":
      return "the word bank";
    case "side":
      return `the side block of figure ${block.figure.number}`;
    default: {
      const kind = block.type === "plot" ? "figure" : block.type;
      return "number" in block
        ? `${kind} ${block.number}${id}`
        : `the ${kind} in a solution`;
    }
  }
}

/** What to do about a block that does not fit on a page; a table's rows have their own hints. */
const OVERSIZE_HINTS = {
  note: "A note is printed on one page: shorten its text, or split it into two notes, or a note and a text item.",
  figure:
    "A figure is printed on one page with its caption: make it smaller (width), or shorten the caption.",
  plot: "A plot is printed on one page with its caption, and its cells are square: make it smaller (width), or give the y axis a larger step or a shorter range.",
  figures:
    "A figure row is printed on one page with its captions: make its figures smaller (width), or shorten the captions.",
  wordbank:
    "A word bank is printed on one page: list fewer or shorter entries, or split the exercise and give each half its own word bank.",
  code: "A code listing is printed on one page with its caption: leave out what the task does not need, or split the code into two listings.",
  side: "A side block is printed on one page, its figure beside its items: move items after the block, or make the figure smaller.",
} as const;

/**
 * `layout/oversize` for a block, or for the printed row `row` of a table, at `path` in the file; `problem` says what is
 * wrong with it. A table's row is reported at its list of cells; the head row, and with `transpose` a printed row,
 * which is a head entry with its values, at the head entry.
 */
function blockOversize(
  block: MarkedBlock,
  path: Path,
  row: number | undefined,
  problem: string,
  locate: (path: Path) => SourceLocation,
): Diagnostic {
  const name = blockName(block);
  if (block.type !== "table") {
    return {
      code: "layout/oversize",
      message: `${name} ${problem}`,
      hint: OVERSIZE_HINTS[block.type],
      location: locate(path),
    };
  }
  const at = row ?? 0;
  if (block.transpose) {
    return {
      code: "layout/oversize",
      message: `the row of head entry ${at + 1} of ${name} ${problem}`,
      hint: "A transposed table prints each head entry as a row with its values across, and breaks between these rows, never inside one: shorten the values, or split the table into two.",
      location: locate([...path, "head", at]),
    };
  }
  const [what, rowPath]: [string, Path] =
    at === 0
      ? [`the head of ${name}`, [...path, "head"]]
      : [`row ${at} of ${name}`, [...path, "rows", at - 1]];
  return {
    code: "layout/oversize",
    message: `${what} ${problem}`,
    hint: "A table breaks between its rows, never inside one: shorten the cells of this row, or give a narrow column more of the width (widths).",
    location: locate(rowPath),
  };
}

/**
 * A box may end this far right of the text area, or a cell's content be this much wider than its column: a gap of
 * width `line` ends at the edge, give or take Typst's floating point, and nothing narrower than a hair can be seen.
 */
const WIDTH_TOLERANCE_PT = 0.1;

/** A table, numbered, in a solution or in a part's work. */
type MarkedTable = Extract<MarkedBlock, { type: "table" }> | IrWorkTable;

/** Which table a cell belongs to: a block, by its place in the IR, or a field of a part. */
type TableKey =
  | { readonly block: readonly number[] }
  | { readonly part: string; readonly field: number };

/** A table cell as laid out, by its printed row and column; in points, from the left of the page. */
interface CellBox {
  readonly key: TableKey;
  readonly row: number;
  readonly column: number;
  /** The left and right edges of the room for its content, within the cell's inset. */
  readonly left: number;
  readonly right: number;
  readonly least?: number;
  readonly piece?: number;
}

/** Every table cell of `report`, once each (a repeated head is laid out again on every page), in document order. */
function cellBoxes(report: LayoutReport): CellBox[] {
  const found = new Map<string, CellBox>();
  for (const marker of report.units) {
    if (marker.column === undefined) continue;
    const { row = 0, column, x, inset = 0, room = 0 } = marker;
    const { least, piece } = marker;
    const key: TableKey =
      "part" in marker
        ? { part: marker.part, field: marker.field }
        : { block: marker.block };
    const name = JSON.stringify([key, row, column]);
    const known = found.get(name);
    // The end marker of a cell with a piece too wide for it.
    if (known !== undefined && piece !== undefined) {
      found.set(name, { ...known, piece });
    }
    if (known !== undefined) continue;
    const left = x + inset;
    found.set(name, {
      key,
      row,
      column,
      left,
      right: left + room,
      ...(least === undefined ? {} : { least }),
    });
  }
  return [...found.values()];
}

/**
 * The table that `key` names, with its path in the file and its name in a message.
 *
 * @throws {Error} for a key that names no table: a bug in Sheetsmith
 */
function tableAt(
  ir: Ir,
  key: TableKey,
): {
  readonly table: MarkedTable;
  readonly path: Path;
  readonly name: string;
} {
  if ("block" in key) {
    const { block, path } = blockAt(ir, key.block);
    if (block.type === "table") {
      return { table: block, path, name: blockName(block) };
    }
  } else {
    const found = [...partsOf(ir)].find(({ part }) => part.id === key.part);
    const field = found?.part.work[key.field];
    if (found !== undefined && field?.type === "table") {
      return {
        table: field,
        path: [...found.path, "work", key.field, "table"],
        name: `the table in part "${key.part}"`,
      };
    }
  }
  throw new Error(`a cell marker names no table: ${JSON.stringify(key)}`);
}

/**
 * The table that `cell` belongs to, and the head entry or cell as written in the file that it prints: a printed
 * row and column, turned back for a transposed table and counted without the head row or column.
 */
function cellAt(
  ir: Ir,
  cell: CellBox,
): {
  readonly table: MarkedTable;
  readonly name: string;
  readonly entry: number;
  readonly what: string;
  readonly path: Path;
} {
  const { table, path, name } = tableAt(ir, cell.key);
  const [entry, row] = table.transpose
    ? [cell.row, cell.column - 1]
    : [cell.column, cell.row - 1];
  return row < 0
    ? {
        table,
        name,
        entry,
        what: `head entry ${entry + 1} of ${name}`,
        path: [...path, "head", entry],
      }
    : {
        table,
        name,
        entry,
        what: `cell ${entry + 1} of row ${row + 1} of ${name}`,
        path: [
          ...path,
          "rows",
          // The empty rows of an open table are one number in the file.
          ...(typeof table.rows === "number" ? [] : [row, entry]),
        ],
      };
}

/** How a hint tells the author to make room in a table: a transposed table's rows share the width. */
const roomInTable = (table: MarkedTable): string =>
  table.transpose
    ? "A transposed table has a column per row, so its rows share the width: shorten the values, or split the table into two."
    : "Shorten the cell, or give its column more of the width (widths).";

/** Points in millimetres, rounded, for a message. */
const mm = (points: number): string => ((points * 25.4) / 72).toFixed(0);

/** Points in millimetres with one decimal, for a message, rounded by `round`. */
const tenths = (points: number, round: (value: number) => number): string =>
  (round((points * 254) / 72) / 10).toFixed(1);

/** "24.1 mm wide, wider than its room (24.0 mm)": rounded apart, so a hair too much never reads as two equal widths. */
const wider = (piece: number, room: number, words = "wide, wider"): string => {
  return `${tenths(piece, Math.ceil)} mm ${words} than its room (${tenths(Math.max(room, 0), Math.floor)} mm)`;
};

/**
 * `layout/oversize` for each printed column of a table in `report` that is left no room or runs past the right edge
 * of the text area, and for each decimal column whose numbers are wider than its cells, at its first cell that does
 * so. Typst sets both without a warning: a table whose fixed widths leave no room for its auto columns
 * (`widths: [0.5, 0.5, auto]`) gives them no width at the text area's right edge, and sets their text in the margin
 * up to the page's edge, one word per line (verified with Typst 0.15.1); a number that cannot break runs past its
 * cell, over the next cell or off the page. Each column is reported once: the cells of a printed column share its edges, and the numbers of a
 * head entry share one width. A gap in a cell is checked with the gaps (`wideGapDiagnostics`).
 */
export function wideCellDiagnostics(
  report: LayoutReport,
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  const reported = new Set<string>();
  const once = (key: unknown): boolean => {
    const text = JSON.stringify(key);
    if (reported.has(text)) return false;
    reported.add(text);
    return true;
  };
  return cellBoxes(report).flatMap((cell): Diagnostic[] => {
    const room = cell.right - cell.left;
    const { table, name, entry, what, path } = cellAt(ir, cell);
    const past = cell.right - report.area.right;
    // A column with no room is drawn at the text area's right edge, its content in the margin.
    const squeezed = room <= WIDTH_TOLERANCE_PT;
    if (
      (squeezed || past > WIDTH_TOLERANCE_PT) &&
      once(["edge", cell.key, cell.column])
    ) {
      return [
        {
          code: "layout/oversize",
          message: squeezed
            ? `${what} is left no room in the text column in ${variant}`
            : `${what} runs ${mm(past)} mm past the right edge of the text column in ${variant}`,
          hint:
            table.widths?.[entry] === "auto"
              ? "The shares in widths leave this auto column no room, so its text is set in the margin: give the other columns less of the width, or give every column a share."
              : `A table is at most as wide as the text column, and each column needs room within its insets. ${roomInTable(table)}`,
          location: locate(path),
        },
      ];
    }
    if (cell.least === undefined || cell.least <= room + WIDTH_TOLERANCE_PT) {
      return [];
    }
    if (!once(["decimal", cell.key, entry])) return [];
    return [
      {
        code: "layout/oversize",
        message: `the numbers of head entry ${entry + 1} of ${name} are ${mm(cell.least)} mm wide, wider than their cells (${mm(room)} mm), in ${variant}`,
        hint: `The numbers of a decimal column share one width and are never broken. ${roomInTable(table)}`,
        location: locate(path),
      },
    ];
  });
}

/** A column as laid out: the path in the file of what it holds, and its edges. */
interface ColumnBox {
  readonly path: Path;
  /** From the left of the page, in points. */
  readonly left: number;
  readonly right: number;
  /** How to make room in it. */
  readonly hint: string;
}

/** How to widen a column of parts, a figure row or a side block. */
const COLUMN_HINTS = {
  part: "Set span: full to give this part the whole width.",
  row: "A figure row shares the text width among its figures.",
  items:
    "A side block shares the text width between its figure and its items: a smaller ratio gives the items more of it.",
  figure:
    "A side block shares the text width between its figure and its items: a larger ratio gives the figure's column more of it.",
} as const;

/** Every column of `report`. A part's column covers the whole item, without a containing figure or side. */
function columnBoxes(report: LayoutReport, ir: Ir): ColumnBox[] {
  return report.columns.map(({ block, column, x, room }) => ({
    path:
      column === "part"
        ? [...problemPath(ir, block[0] ?? 0), "items", block[1] ?? 0, "part"]
        : [...blockAt(ir, block).path, column],
    left: x,
    right: x + room,
    hint: COLUMN_HINTS[typeof column === "number" ? "row" : column],
  }));
}

/** What a line break cannot split, for a message: Typst does not say which piece of the text it is. */
const PIECE = "a word, formula, inline code or gap";

/** How to get rid of a piece that is too wide, whatever it stands in. */
const PIECE_HINT =
  "A line breaks between words, after a hyphen, and in a formula after an operator or a relation: use shorter words, or a hyphen where a long one may break.";

/** The same for a display formula, which Typst never breaks by itself. */
const DISPLAY_HINT =
  "A display formula is never broken into lines: split it yourself, with \\begin{aligned} … \\\\ … \\end{aligned}, or write two formulas.";

/**
 * `layout/oversize` for each table cell and head entry, and for each other text, that holds a
 * piece no line break can split wider than its room, at that cell or field, and for each line of a code listing wider
 * than its room, at that line. The values of a head entry of a transposed
 * table are reported once, at the first: they are its columns, which only get room together. `reported` are the
 * places of the gaps that do not fit (`wideGapDiagnostics`): a gap is such a piece too, and is not reported twice.
 *
 * @throws {Error} for a marker whose text the IR does not hold: a bug in Sheetsmith
 */
export function widePieceDiagnostics(
  report: LayoutReport,
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
  reported: readonly Diagnostic[],
): Diagnostic[] {
  const known = new Set(
    reported.map(({ location }) => JSON.stringify(location)),
  );
  const oversize = (
    where: string,
    { piece, room }: { readonly piece: number; readonly room: number },
    hint: string,
    path: Path,
    remedy = PIECE_HINT,
  ): Diagnostic[] => {
    const location = locate(path);
    if (known.has(JSON.stringify(location))) return [];
    return [
      {
        code: "layout/oversize",
        message: `${PIECE} in ${where} is ${wider(piece, room)}, in ${variant}`,
        hint: `${remedy} ${hint}`.trimEnd(),
        location,
      },
    ];
  };
  const seriesReported = new Set<string>();
  const cells = cellBoxes(report).flatMap((cell) => {
    if (cell.piece === undefined) return [];
    const { table, entry, what, path } = cellAt(ir, cell);
    const series = JSON.stringify([cell.key, entry]);
    const isValue = table.transpose && cell.column > 0;
    if (isValue && seriesReported.has(series)) return [];
    const found = oversize(
      what,
      { piece: cell.piece, room: cell.right - cell.left },
      roomInTable(table),
      path,
    );
    if (isValue && found.length > 0) seriesReported.add(series);
    return found;
  });
  const texts = report.pieces.flatMap((marker) => {
    // Only a line of a listing is named by its place in `body`; a listing's caption is a text like any other.
    if (marker.path[0] === "body") {
      const { block, path: blockPath } = blockAt(ir, marker.block);
      if (block.type !== "code") {
        throw new Error(`no code listing at ${JSON.stringify(marker.block)}`);
      }
      const line = Number(marker.path[1]);
      const { piece, room } = marker;
      // Every character of the theme's monospaced font is as wide as the others, and the IR holds no tabs.
      const columns = columnsOf(block.body[line] ?? "");
      const fitting = Math.floor((columns * Math.max(room, 0)) / piece);
      return [
        {
          code: "layout/oversize" as const,
          message: `line ${line + 1} of ${blockName(block)} is ${wider(piece, room)}, in ${variant}`,
          hint: `A line of a listing is never wrapped, as a line break can change what code means: shorten it, or break it where the language allows. About ${fitting} characters fit here${block.numbers ? ", a few more without numbers" : ""}.`,
          location: locate([...blockPath, "body", line]),
        },
      ];
    }
    const [problemIndex = -1, itemIndex = -1] = marker.block;
    const problem = ir.problems[problemIndex];
    const item = problem?.items[itemIndex];
    const field = marker.path[0];
    if (
      item === undefined &&
      marker.path.length === 1 &&
      typeof field === "string" &&
      ["title", "source", "eyebrow", "unit", "kind", "subject"].includes(field)
    ) {
      const where =
        problem === undefined ? "the sheet" : `problem ${problem.number}`;
      const path = problem === undefined ? [] : problemPath(ir, problemIndex);
      const hint =
        field === "kind"
          ? "Reduce size.eyebrow in the theme to make room for this label."
          : field === "subject"
            ? "Shorten the subject name in the config under subjects."
            : `Shorten the ${field} or add a space or hyphen where the word may break.`;
      return [
        {
          code: "layout/oversize" as const,
          message: `a word in the ${field} of ${where} is ${wider(marker.piece, marker.room)}, in ${variant}`,
          hint,
          location: locate([...path, field]),
        },
      ];
    }
    if (item?.type === "wordbank") {
      // The entries are printed in another order than in the file, so the message quotes the entry.
      const entry = item.words[Number(marker.path[1])];
      if (entry === undefined) {
        throw new Error(`no entry at ${JSON.stringify(marker.path)}`);
      }
      return oversize(
        `the entry "${plainText(entry)}" of the word bank`,
        marker,
        "The entry already has the whole width of the box.",
        [...blockAt(ir, marker.block).path, "words"],
      );
    }
    const holder = item ?? problem ?? ir.meta;
    const { path, name, display } = markedText(ir, holder, marker);
    if (variant === "key" && marker.path.at(-1) !== "result") {
      // walkIr locates an option at its work field. The key can name the exact correct option.
      const option = marker.path.indexOf("choices");
      return oversize(
        option < 0
          ? "an answer key entry"
          : "a correct option in the answer key",
        marker,
        path.includes("work") && path.includes("table")
          ? "An arrow keeps a table label with its answer."
          : "",
        option < 0 ? path : [...path, ...marker.path.slice(option)],
      );
    }
    const remedy = display ? DISPLAY_HINT : PIECE_HINT;
    // The key has no columns: it lists the parts beside a figure like any other.
    if (item?.type === "side" && variant !== "key") {
      const column = marker.path[0] === "figure" ? "figure" : "items";
      return oversize(
        `${name}the ${column} column of ${blockName(item)}`,
        marker,
        COLUMN_HINTS[column],
        path,
        remedy,
      );
    }
    const paired =
      item?.type === "part" &&
      report.columns.some(
        ({ column, block }) =>
          column === "part" &&
          block[0] === problemIndex &&
          block[1] === itemIndex,
      );
    if (paired && marker.room <= 0) {
      if (known.has(JSON.stringify(locate(path)))) return [];
      return [
        {
          code: "layout/oversize" as const,
          message: `${name}${textName(item, marker.path)} has no room left in its column in ${variant}`,
          hint: `Reduce space.column or space.label-gutter in the theme. ${COLUMN_HINTS.part}`,
          location: locate(path),
        },
      ];
    }
    return oversize(
      `${name}${textName(item, marker.path)}`,
      marker,
      paired
        ? COLUMN_HINTS.part
        : marker.path.includes("figures")
          ? COLUMN_HINTS.row
          : "",
      path,
      remedy,
    );
  });
  return [...cells, ...texts];
}

/** What to do about each thing of a work field that does not fit. */
const MISFIT_HINTS = {
  starter:
    "A line of the starter is never wrapped, as a line break can change what code means: shorten the line, or write it as two.",
  entry: PIECE_HINT,
  column: `${PIECE_HINT} Fewer columns give each option more room.`,
  matching: `${PIECE_HINT} The prompts and the candidates each have half of the width; outside a side block that is more.`,
  axis: "The label of an axis is one line beside its arrow, inside the grid: shorten it, or make the graph larger. The prompt can say what the axes show.",
  plot: "A canvas is not made smaller to fit, as that would leave less room to draw: write a smaller width, or width: 1 for the whole column. In a side block, another ratio gives it more width.",
  grid: "The cells of a grid keep the size the theme gives them: a side block with another ratio, or no side block, gives the field more width.",
} as const;

/** How to fit the image of the canvas `work`, `needed` wide at its height, into `room`. */
function imageHint(
  work: IrWorkField | undefined,
  needed: number,
  room: number,
): string {
  const height =
    work?.type === "canvas" && work.canvas.type === "figure"
      ? work.canvas.height
      : "";
  const millimetres =
    Number.parseFloat(height) * (height.endsWith("cm") ? 10 : 1);
  const most = Math.floor((millimetres * room) / needed);
  // Less than 1 mm is no room to draw in, and the schema refuses 0mm.
  const remedy =
    most < 1
      ? "crop the image to what is needed"
      : `write height: ${most}mm or less, or crop the image to what is needed`;
  return `The image keeps its proportions, so its height sets its width: ${remedy}. In a side block, another ratio gives it more width.`;
}

/**
 * `layout/oversize` for each misfit of `report`, at its work field: a starter line, in `write` and `compact`, an axis
 * label, a grid, a canvas (its plot at `width`), or an option or a statement, in every variant but `key`; a prompt or a
 * candidate to match at its own text in its pair, in the order they are printed. Typst would wrap the line over the row
 * above, or set the label over the axes.
 *
 * @throws {Error} for a marker whose part the IR does not hold: a bug in Sheetsmith
 */
export function misfitDiagnostics(
  report: LayoutReport,
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  const parts = new Map(
    [...partsOf(ir)].map((found) => [found.part.id, found]),
  );
  return report.misfits.map(
    ({ part, field, what, side, needed, room, nth = 1 }) => {
      const found = parts.get(part);
      if (found === undefined) {
        throw new Error(`a layout marker names the unknown part "${part}"`);
      }
      const work = found.part.work[field];
      const inColumns = work?.type === "choices" && work.columns > 1;
      const named = (): [name: string, hint: string] => {
        switch (what) {
          case "starter":
            return [`line ${nth} of the starter`, MISFIT_HINTS.starter];
          case "entry":
            return [
              `${PIECE} in entry ${nth}`,
              inColumns ? MISFIT_HINTS.column : MISFIT_HINTS.entry,
            ];
          case "prompt":
            return [`${PIECE} in prompt ${nth}`, MISFIT_HINTS.matching];
          case "candidate":
            return [
              `${PIECE} in candidate ${CANDIDATE_LABELS[nth - 1] ?? nth}`,
              MISFIT_HINTS.matching,
            ];
          case "image":
            return ["the image", imageHint(work, needed, room)];
          case "plot":
            return ["the coordinate system", MISFIT_HINTS.plot];
          case "grid":
            return ["the grid", MISFIT_HINTS.grid];
          case "x":
          case "y":
            return [`the label of the ${what} axis`, MISFIT_HINTS.axis];
        }
      };
      const [name, hint] = named();
      const paired =
        side === "width" &&
        report.columns.some(
          ({ column, block }) =>
            column === "part" &&
            ir.problems[block[0] ?? 0]?.items[block[1] ?? 0] === found.part,
        );
      return {
        code: "layout/oversize",
        message: `${name} in part "${part}" is ${wider(needed, room, side === "width" ? undefined : "high, higher")}, in ${variant}`,
        hint: paired ? `${hint} ${COLUMN_HINTS.part}` : hint,
        location: locate([
          ...found.path,
          "work",
          field,
          ...(what === "plot" ? ["canvas", "width"] : []),
          ...(work?.type === "matching" ? pairText(work, what, nth) : []),
        ]),
      };
    },
  );
}

/**
 * Where the author wrote the prompt or the candidate printed at place `nth`, from the field: the candidates are printed
 * in another order than the pairs (docs/specs/matching.md, M-02), so one is found by the prompt that its letter answers.
 *
 * @throws {Error} for a place the field does not have: a bug in Sheetsmith
 */
function pairText(
  { prompts }: Extract<IrWorkField, { type: "matching" }>,
  what: LayoutReport["misfits"][number]["what"],
  nth: number,
): Path {
  const pair =
    what === "prompt"
      ? nth - 1
      : prompts.findIndex(({ match }) => match === CANDIDATE_LABELS[nth - 1]);
  if (prompts[pair] === undefined) {
    throw new Error(`a layout marker names no text to match: ${what} ${nth}`);
  }
  return ["matching", pair, what === "prompt" ? 0 : 1];
}

const PLOT_HINTS = {
  size: "Give the figure or canvas more width (width, or ratio in a side block), or the axis a larger step or a shorter range.",
  axis: `${PIECE_HINT} The caption or the prompt can say more.`,
  label:
    "A label in a plot is one line inside the grid: use a short name, such as N or $g$, and say more in the caption or the prompt.",
  place:
    "It could be read as the name of the wrong line. Use a short name, give the figure or canvas more width (width, or ratio in a side block) or the axes a range where the lines are further apart, or leave out this label.",
} as const;

/** What a plot marker is about: its name in a message, its key in the plot and how to make room. */
function plotPart({ what, nth = 1 }: LayoutReport["plots"][number]): {
  readonly name: string;
  readonly path: Path;
  readonly hint: string;
} {
  switch (what) {
    case "cell":
      return {
        name: "a cell of the grid",
        path: ["x", "step"],
        hint: PLOT_HINTS.size,
      };
    case "x-numbers":
    case "y-numbers":
      return {
        name: `a number of the ${what[0] ?? ""} axis`,
        path: [what === "x-numbers" ? "x" : "y", "step"],
        hint: `Fewer than two numbers fit beside this axis, so it would show no scale. ${PLOT_HINTS.size}`,
      };
    case "x":
    case "y":
      return {
        name: `${PIECE} in the label of the ${what} axis`,
        path: [what, "label"],
        hint: PLOT_HINTS.axis,
      };
    case "point":
    case "line":
      return {
        name: `the label of ${what} ${nth}`,
        path: [`${what}s`, nth - 1, "label"],
        hint: PLOT_HINTS.label,
      };
    case "line-place":
      return {
        name: `the label of line ${nth}`,
        path: ["lines", nth - 1, "label"],
        hint: PLOT_HINTS.place,
      };
  }
}

/** The plot that `within` names in the figure row or side block `block`. */
const plotOf = (
  block: MarkedBlock,
  within: number | "figure" | undefined,
): MarkedBlock | undefined => {
  if (block.type === "side") return block.figure;
  if (block.type !== "figures" || typeof within !== "number") return block;
  return block.figures[within];
};

/**
 * The name in a message of the figure or canvas that `marker` is about, and the path of its map in the file.
 *
 * @throws {Error} for a marker whose part the IR does not hold: a bug in Sheetsmith
 */
function plotPlace(
  ir: Ir,
  marker: LayoutReport["plots"][number],
): { readonly name: string; readonly path: Path } {
  if ("part" in marker) {
    const path = partPaths(ir).get(marker.part);
    if (path === undefined) {
      throw new Error(
        `a layout marker names the unknown part "${marker.part}"`,
      );
    }
    return {
      name: `the canvas in part "${marker.part}"`,
      path: [...path, "work", marker.field, "canvas"],
    };
  }
  const { within } = marker;
  const { block, path } = blockAt(ir, marker.block);
  return {
    name: blockName(plotOf(block, within) ?? block),
    path: [...path, ...(within === undefined ? [] : [within])],
  };
}

/** `layout/oversize` for each thing in a plot of `report` that has no room, at its key in the plot. */
export function plotDiagnostics(
  report: LayoutReport,
  ir: Ir,
  variant: Variant,
  locate: (path: Path) => SourceLocation,
): Diagnostic[] {
  return report.plots.map((marker) => {
    const { what, side, needed, room } = marker;
    const { name, path: inner, hint } = plotPart(marker);
    const { name: figure, path } = plotPlace(ir, marker);
    const problem =
      what === "cell"
        ? `the cells of the grid in ${figure} would be ${tenths(room, Math.floor)} mm wide, less than the ${tenths(needed, Math.ceil)} mm that keep its lines apart`
        : what === "line-place"
          ? `${name} in ${figure} has no place beside its line that is ${tenths(needed, Math.ceil)} mm away from every other line`
          : `${name} in ${figure} is ${wider(needed, room, side === "width" ? undefined : "high, higher")}`;
    return {
      code: "layout/oversize",
      message: `${problem}, in ${variant}`,
      hint,
      location: locate([...path, "plot", ...inner]),
    };
  });
}

/** What an entry of a word bank says, for a message: its text, a formula as its LaTeX. */
const plainText = ({
  children,
}: {
  readonly children: readonly InlineNode[];
}): string =>
  children
    .map((node) => {
      if ("children" in node) return plainText(node);
      if ("value" in node) return node.value;
      if (node.type === "math") return `$${node.tex}$`;
      return node.type === "ref" ? node.printed : "";
    })
    .join("");

/** The value that `keys` lead to from `from`, a part of the IR. */
const valueAt = (from: unknown, keys: readonly (string | number)[]): unknown =>
  keys.reduce<unknown>(
    (value, key) =>
      (value as Record<string | number, unknown> | undefined)?.[key],
    from,
  );

/**
 * What the text at `keys` in `item` is, for a message; without an item, a text of the document's or a problem's own:
 * the lead or a given value. A side block's texts are named by their column, except in the key.
 */
function textName(
  item: IrItem | IrSideItem | undefined,
  keys: LayoutReport["pieces"][number]["path"],
): string {
  const [key, index, ...rest] = keys;
  switch (item?.type) {
    case "side":
      return textName(item.items[Number(index)], rest);
    case undefined:
      return key === "lead"
        ? "the lead"
        : `the ${keys.at(-1) ?? ""} of given value ${Number(index) + 1}`;
    case "part": {
      const field = key === "work" ? "label of a work field" : key;
      return `the ${field ?? ""} of part "${item.id}"`;
    }
    case "figure":
    case "plot":
    case "table":
    case "code":
      return `the caption of ${blockName(item)}`;
    case "figures":
      return `the caption of figure ${item.figures[Number(index)]?.number ?? ""}`;
    case "note":
      return blockName(item);
    default:
      return `the ${item?.type ?? "text"}`;
  }
}

/**
 * The text that a piece marker names in `holder`, an item, a problem or the meta: its path in the file, as the walk
 * over the IR has it, and which block of it, "paragraph 2 in " or "item 3 of the list in ", unless the text is one
 * paragraph; `display` is whether that block is a display formula. A note's label, the printed name of its `kind`,
 * stands beside the note's text.
 */
function markedText(
  ir: Ir,
  holder: unknown,
  { path: keys, within }: LayoutReport["pieces"][number],
): {
  readonly path: Path;
  readonly name: string;
  readonly display: boolean;
} {
  const isKind = keys.at(-1) === "kind";
  const root = valueAt(
    holder,
    isKind ? [...keys.slice(0, -1), "text"] : keys,
  ) as TextRoot | InlineRoot | undefined;
  const first = root?.children[0];
  for (const visit of walkIr(ir)) {
    if (first === undefined || visit.kind !== "node" || visit.node !== first) {
      continue;
    }
    return isKind
      ? {
          path: [...visit.path.slice(0, -1), "kind"],
          name: "a note's label in ",
          display: false,
        }
      : {
          path: visit.path,
          name: blockInText(root, within),
          display: root?.children[within[0] ?? 0]?.type === "math_display",
        };
  }
  throw new Error(`no text at ${JSON.stringify(keys)} in the IR`);
}

/** The block of `root` at `within`, for a message, counted among its kind; "" for a text of one paragraph. */
function blockInText(
  root: TextRoot | InlineRoot | undefined,
  [index, item]: readonly number[],
): string {
  const blocks = root?.children ?? [];
  const type = index === undefined ? undefined : blocks[index]?.type;
  if (index === undefined || (item === undefined && blocks.length === 1)) {
    return "";
  }
  const alike = blocks.filter((other) => other.type === type).length;
  const nth = blocks
    .slice(0, index + 1)
    .filter((other) => other.type === type).length;
  if (item !== undefined) {
    return `item ${item + 1} of ${alike > 1 ? `list ${nth}` : "the list"} in `;
  }
  return `${type === "math_display" ? "display formula" : "paragraph"} ${nth} in `;
}

/** Whether `path` is a table cell's, in a row: a head holds no gap (`lint/gap-in-table-head`). */
const inCell = (path: Path): boolean =>
  path.some((key, index) => key === "table" && path[index + 1] === "rows");

/**
 * The path in the file of the field that holds each gap `variant` draws as a blank or slot, in document order: every
 * gap in `write` and `compact`, which keeps the label of a field it does not draw when it holds a gap
 * (docs/specs/blanks.md, B-06); none in `solution` and `key`, which print the answers. The parts' answer fields hold no gap (`lint/gap-in-solution`), the document's lead
 * and given values neither (`lint/gap-outside-problem`).
 */
function blankPaths(ir: Ir, variant: Variant): Path[] {
  if (variant !== "write" && variant !== "compact") return [];
  return [...walkIr(ir)].flatMap((visit) => {
    if (visit.kind !== "node") return [];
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
 * `layout/oversize` for each gap of `report` that does not fit where it stands, at the field that holds it: one in a
 * table cell runs past either edge of the cell's room (a right-aligned cell overflows to the left), one in a column of
 * a side block or a figure row past either edge of the column, any other past the right edge of the text area. A table
 * cell that is exactly one gap is drawn no wider than its cell.
 *
 * @throws {Error} when the variant drew another number of gaps than the IR holds for it, or a gap in a cell has no
 * cell: a bug in Sheetsmith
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
  const cells = new Map(
    cellBoxes(report).map((cell) => {
      const at = cellAt(ir, cell);
      return [JSON.stringify(at.path), { ...cell, ...at }];
    }),
  );
  const columns = columnBoxes(report, ir);
  return boxes.flatMap((box, index) => {
    const at = paths[index];
    if (at === undefined) throw new Error(`no gap at ${index}`);
    const width = `a gap ${mm(box.width)} mm wide`;
    if (!inCell(at)) {
      // The innermost column the gap stands in, if any: a centred caption overflows on both sides.
      const column = columns.findLast(({ path }) => isInside(at, path));
      if (column !== undefined) {
        if (
          box.x >= column.left - WIDTH_TOLERANCE_PT &&
          box.x + box.width <= column.right + WIDTH_TOLERANCE_PT
        ) {
          return [];
        }
        return {
          code: "layout/oversize",
          message: `${width} runs past its column (${mm(column.right - column.left)} mm) in ${variant}`,
          hint: `A gap is never broken across lines, so it must fit the column it stands in, less the space of a part's label: make it narrower, or write width=line for the rest of the line. ${column.hint}`,
          location: locate(at),
        };
      }
      if (box.x + box.width <= report.area.right + WIDTH_TOLERANCE_PT) {
        return [];
      }
      return {
        code: "layout/oversize",
        message: `${width} runs off the right edge of the page in ${variant}`,
        hint: "A gap is never broken across lines, so it must fit the text column, less the space of a part's label: make it narrower, or write width=line for the rest of the line.",
        location: locate(at),
      };
    }
    const cell = cells.get(JSON.stringify(at));
    if (cell === undefined) {
      throw new Error(`no table cell drawn for the gap at ${index}`);
    }
    if (
      box.x >= cell.left - WIDTH_TOLERANCE_PT &&
      box.x + box.width <= cell.right + WIDTH_TOLERANCE_PT
    ) {
      return [];
    }
    return {
      code: "layout/oversize",
      message: `${width} in ${cell.what} is wider than its column (${mm(cell.right - cell.left)} mm) in ${variant}`,
      hint: `A gap is never broken across lines. Make it narrower, or a cell that is exactly one gap, which is drawn as wide as its cell at most. ${roomInTable(cell.table)}`,
      location: locate(at),
    };
  });
}
