/**
 * References (spec: _Ids and references_): `[@id]` may name a problem, part, figure or table of the same document.
 * The parser hands every reference's id to the resolver made here, which looks it up among the targets the
 * numbering found before any text was parsed (`numbering.ts`), so a reference may point forward, and writes the
 * reference's printed form into the IR:
 *
 * - a problem: "Problem 1";
 * - a part: "1 b)", or "b)" in a document written with `items`, whose one problem has no number on the page;
 * - a figure: "Figure 2"; a table: "Table 1".
 *
 * The words and the form of a part's label come from the document's locale (`problem`, `figure`, `table`, `part` in
 * `locales/<lang>.yaml`); a no-break space joins the parts of a form, so "Figure" and its number, or "1" and "b)",
 * never fall on two lines. The form is decided here once and the IR carries it as the reference's `text`: Typst
 * prints it as it is, and so can any later reader. Every part carries the same form as `ref_text`, which the key
 * prints at the part's line (`build.ts`), so a reference to a part and the key name it alike by construction.
 *
 * An id that names no target is `lint/unknown-reference`, reported at the id: one nothing has, the reserved `main`
 * (the problem of an `items` document, which has no header to refer to), and the id of anything that is no target -
 * a note, or a code listing once those exist (slice C1) - since only targets are registered.
 */
import { MAIN_PROBLEM_ID } from "../document/normalise.ts";
import { partLabel } from "../locale/schema.ts";
import { fail, type ReferenceResolver } from "../text/syntax.ts";
import type { Target } from "./numbering.ts";

/** Joins the parts of a printed reference, so they stay on one line. */
const NO_BREAK_SPACE = "\u00a0";

/** The printed form of a reference to a target of one document. */
export type PrintedForm = (target: Target) => string;

/**
 * The printed forms of a document's targets. `labels` are the locale strings of the document's language (`problem`,
 * `figure`, `table`, `part`); `shorthand` says whether the document was written with `items`.
 */
export function printedForm(
  labels: Readonly<Record<string, string>>,
  shorthand: boolean,
): PrintedForm {
  return (target) => {
    // A locale that failed to load is reported on its own, and the document fails with it.
    if (target.kind === "part") {
      const label = partLabel(labels.part ?? "{label}", target.label);
      return shorthand ? label : `${target.problem}${NO_BREAK_SPACE}${label}`;
    }
    const word = labels[target.kind] ?? target.kind;
    return `${word}${NO_BREAK_SPACE}${target.number}`;
  };
}

/** The resolver of a document's references, which prints each in the document's `printed` form. */
export function referenceResolver(
  targets: ReadonlyMap<string, Target>,
  printed: PrintedForm,
): ReferenceResolver {
  return (id, offset) => {
    const target = targets.get(id);
    if (target === undefined) return unknown(id, offset, targets);
    return { kind: target.kind, text: printed(target) };
  };
}

function unknown(
  id: string,
  offset: number,
  targets: ReadonlyMap<string, Target>,
): never {
  if (id === MAIN_PROBLEM_ID) {
    return fail(
      "lint/unknown-reference",
      offset,
      `"${MAIN_PROBLEM_ID}" cannot be referred to`,
      `${MAIN_PROBLEM_ID} is the reserved id of the one problem of a document written with items, which has no number on the page: refer to one of its parts, figures or tables instead.`,
    );
  }
  const known = [...targets.keys()];
  return fail(
    "lint/unknown-reference",
    offset,
    `no problem, part, figure or table has the id "${id}"`,
    `A reference names the id of a problem, part, figure or table of this document; a note or a code listing cannot be referred to. ${
      known.length === 0
        ? "This document has no id a reference may name."
        : `The ids it may name here: ${known.join(", ")}.`
    }`,
  );
}
