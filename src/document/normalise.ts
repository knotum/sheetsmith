/**
 * Expands the document's shorthands, so later stages read one shape: a document written with `items` becomes a
 * document with one problem, id `main` (spec: _Document fields_). `shorthand` keeps how it was written, because the
 * printed forms differ: a part reference is "b)" instead of "1 b)", and the problem gets no header.
 *
 * Defaults that come from the config (`lang`, `license`, `publish`, `header_fields`) are applied by the IR builder
 * (A4), which has the config; the schema's own defaults (a figure's `width` and `styled`) are already applied.
 */
import type { DocumentInput, Problem } from "../schema/document.ts";

/** The id of the one problem of a document written with `items`; reserved, so no author id can take it. */
export const MAIN_PROBLEM_ID = "main";

export type NormalisedDocument = Omit<DocumentInput, "problems" | "items"> & {
  readonly problems: readonly Problem[];
  /** Whether the document was written with `items` rather than `problems`. */
  readonly shorthand: boolean;
};

/** The normalised form of a validated document. */
export function normalise(document: DocumentInput): NormalisedDocument {
  const { problems, items, ...fields } = document;
  if (items !== undefined) {
    return {
      ...fields,
      problems: [{ id: MAIN_PROBLEM_ID, items }],
      shorthand: true,
    };
  }
  if (problems === undefined) {
    // The schema requires exactly one of the two.
    throw new Error("a validated document has neither problems nor items");
  }
  return { ...fields, problems, shorthand: false };
}
