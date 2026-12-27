/**
 * Numbers and labels (spec: _Ids and references_), assigned once per document from its structure, before any text is
 * parsed: the IR builder reads them for the numbered nodes it writes, and the reference resolver (`references.ts`)
 * reads them for every `[@id]`, also for one that points forward to a part or figure further down. Both read this
 * one walk, so a reference always prints the number its target carries.
 *
 * - Problems are numbered from 1 in document order. The one problem of a document written with `items` gets number
 *   1 as well, but is no target: it has no header to refer to, and its id `main` is reserved.
 * - Parts are labelled a, b, …, z, aa, ab, … in the order of their problem's parts, restarting in every problem.
 * - Figures are numbered from 1 across the whole document in document order. A figure inside a solution is neither
 *   numbered nor referenced: a solution is printed in one variant only, and numbers must be identical in every
 *   variant.
 * - Tables (slice B4) are numbered the same way with a counter of their own: "Table 1" may follow "Figure 3".
 * - The figures of a `figures` row (slice B5) count with the other figures where the row stands, from left to right,
 *   and so does the figure of a `side` block; the parts beside it, in its `items`, are parts of its problem like any
 *   other and take the next labels.
 *
 * Every variant reads the same IR (the student form is a projection that keeps every number), so numbers and
 * references are identical in all four variants by construction.
 *
 * Slices that add numbered or referable items add them to `numberDocument`, in document order. Notes and code
 * listings are in the id space but are no targets: a reference to one is `lint/unknown-reference` (`references.ts`),
 * so they are never added here.
 */
import type { NormalisedDocument } from "../document/normalise.ts";
import type { Problem } from "../schema/document.ts";
import type { Figure, Part, SidePart } from "../schema/items.ts";
import type { Table } from "../schema/table.ts";

/** A problem, figure or table as a target: its kind and its number. */
export interface NumberedTarget {
  readonly kind: "problem" | "figure" | "table";
  /** From 1, in document order; figures and tables each count across the document. */
  readonly number: number;
}

/** A part as a target: the number of its problem and its label. */
export interface PartTarget {
  readonly kind: "part";
  /** The number of the part's problem. */
  readonly problem: number;
  /** a, b, c, … */
  readonly label: string;
}

/** What a reference may point to, with what its printed form needs. */
export type Target = NumberedTarget | PartTarget;

/**
 * The numbers and labels of a document. Each node comes back as a target, with what its printed form needs
 * (`references.ts`), so a node and a reference to it print alike.
 */
export interface Numbering {
  /** Every id a reference may name, with its target. */
  readonly targets: ReadonlyMap<string, Target>;
  /**
   * `problem` with its number, from 1. The problem of a document written with `items` is numbered too, but is no
   * target: it is not in `targets`, and it prints no header.
   */
  problem(problem: Problem): NumberedTarget;
  /** `part` as a target: its problem's number and its label, a, b, c, … */
  part(part: Part | SidePart): PartTarget;
  /** The figure `figure` (an item, or one of a row or a side block) with its number, from 1. */
  figure(figure: Figure): NumberedTarget;
  /** The table item `table` with its number, from 1. */
  table(table: Table): NumberedTarget;
}

/**
 * Numbers every problem, part, figure and table item of `document` in document order. The numbers are keyed by the
 * document's own objects, which the IR builder reads afterwards, so there is no second count that could differ.
 */
export function numberDocument(document: NormalisedDocument): Numbering {
  const targets = new Map<string, Target>();
  const problems = new Map<Problem, NumberedTarget>();
  const parts = new Map<Part | SidePart, PartTarget>();
  const figures = new Map<Figure, NumberedTarget>();
  const tables = new Map<Table, NumberedTarget>();
  // Ids are unique (`lint/duplicate-id`); should one repeat, the document fails anyway, and the first one counts.
  const register = (id: string | undefined, target: Target): void => {
    if (id !== undefined && !targets.has(id)) targets.set(id, target);
  };

  document.problems.forEach((problem, index) => {
    const number = index + 1;
    const target: NumberedTarget = { kind: "problem", number };
    problems.set(problem, target);
    if (!document.shorthand) register(problem.id, target);
    let partCount = 0;
    const numberPart = (part: Part | SidePart): void => {
      const target: PartTarget = {
        kind: "part",
        problem: number,
        label: partLabel(++partCount),
      };
      parts.set(part, target);
      register(part.id, target);
    };
    const numberFigure = (figure: Figure): void => {
      const target: NumberedTarget = {
        kind: "figure",
        number: figures.size + 1,
      };
      figures.set(figure, target);
      register(figure.id, target);
    };
    for (const item of problem.items) {
      if ("part" in item) numberPart(item.part);
      else if ("figure" in item) numberFigure(item.figure);
      else if ("figures" in item) item.figures.forEach(numberFigure);
      else if ("side" in item) {
        numberFigure(item.side.figure);
        for (const entry of item.side.items) {
          if ("part" in entry) numberPart(entry.part);
        }
      } else if ("table" in item) {
        const target: NumberedTarget = {
          kind: "table",
          number: tables.size + 1,
        };
        tables.set(item.table, target);
        register(item.table.id, target);
      }
    }
  });

  return {
    targets,
    problem: (problem) => assigned(problems, problem, "problem"),
    part: (part) => assigned(parts, part, "part"),
    figure: (figure) => assigned(figures, figure, "figure"),
    table: (table) => assigned(tables, table, "table"),
  };
}

/** The target `numbers` holds for `node`; a node the walk did not number is a bug in the builder. */
function assigned<Node, Value>(
  numbers: ReadonlyMap<Node, Value>,
  node: Node,
  what: string,
): Value {
  const value = numbers.get(node);
  if (value === undefined) throw new Error(`a ${what} was not numbered`);
  return value;
}

/** a, b, …, z, aa, ab, …: the label of the `n`th part of a problem (from 1). */
function partLabel(n: number): string {
  let label = "";
  for (let rest = n; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    label = String.fromCharCode(97 + ((rest - 1) % 26)) + label;
  }
  return label;
}
