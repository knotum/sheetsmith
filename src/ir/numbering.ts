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
 *
 * Every variant reads the same IR (the student form is a projection that keeps every number), so numbers and
 * references are identical in all four variants by construction.
 *
 * Slices that add numbered or referable items add them to `numberDocument`, in document order: the figures inside a
 * `figures` row or a `side` block (slice B5) count with the other figures where they stand. Notes and code listings
 * join the id space but are no targets: a reference to one is `lint/unknown-reference` (`references.ts`), so they
 * are never added here.
 */
import type { NormalisedDocument } from "../document/normalise.ts";
import type { Problem } from "../schema/document.ts";
import type { Figure, Part } from "../schema/items.ts";
import type { Table } from "../schema/table.ts";

/** What a reference may point to, with what its printed form needs. */
export type Target =
  | { readonly kind: "problem"; readonly number: number }
  | {
      readonly kind: "part";
      /** The number of the part's problem. */
      readonly problem: number;
      readonly label: string;
    }
  | { readonly kind: "figure" | "table"; readonly number: number };

export interface Numbering {
  /** Every id a reference may name, with its target. */
  readonly targets: ReadonlyMap<string, Target>;
  /** The number of `problem`, from 1. */
  problemNumber(problem: Problem): number;
  /** The label of `part`: a, b, c, … */
  partLabel(part: Part): string;
  /** The number of the figure item `figure`, from 1. */
  figureNumber(figure: Figure): number;
  /** The number of the table item `table`, from 1. */
  tableNumber(table: Table): number;
}

/**
 * Numbers every problem, part, figure item and table item of `document` in document order. The numbers are keyed by the
 * document's own objects, which the IR builder reads afterwards, so there is no second count that could differ.
 */
export function numberDocument(document: NormalisedDocument): Numbering {
  const targets = new Map<string, Target>();
  const problems = new Map<Problem, number>();
  const parts = new Map<Part, string>();
  const figures = new Map<Figure, number>();
  const tables = new Map<Table, number>();
  // Ids are unique (`lint/duplicate-id`); should one repeat, the document fails anyway, and the first one counts.
  const register = (id: string | undefined, target: Target): void => {
    if (id !== undefined && !targets.has(id)) targets.set(id, target);
  };

  document.problems.forEach((problem, index) => {
    const number = index + 1;
    problems.set(problem, number);
    if (!document.shorthand) register(problem.id, { kind: "problem", number });
    let partCount = 0;
    for (const item of problem.items) {
      if ("part" in item) {
        const label = partLabel(++partCount);
        parts.set(item.part, label);
        register(item.part.id, { kind: "part", problem: number, label });
      } else if ("figure" in item) {
        const figureNumber = figures.size + 1;
        figures.set(item.figure, figureNumber);
        register(item.figure.id, { kind: "figure", number: figureNumber });
      } else if ("table" in item) {
        const tableNumber = tables.size + 1;
        tables.set(item.table, tableNumber);
        register(item.table.id, { kind: "table", number: tableNumber });
      }
    }
  });

  return {
    targets,
    problemNumber: (problem) => assigned(problems, problem, "problem"),
    partLabel: (part) => assigned(parts, part, "part"),
    figureNumber: (figure) => assigned(figures, figure, "figure"),
    tableNumber: (table) => assigned(tables, table, "table"),
  };
}

/** The number or label `numbers` holds for `node`; a node the walk did not number is a bug in the builder. */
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
