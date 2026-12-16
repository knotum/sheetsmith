/**
 * The note block (spec: _Blocks_, slice B4): `note: { id, kind, title, text }`, a highlighted box. Its `title` is
 * inline text, its `text` text (spec: _Text classes_). A note takes part in the id space, so its id is unique in the
 * document, but it is no reference target: `[@id]` of a note is `lint/unknown-reference` (spec: _Ids and references_).
 * Its kind is printed as a label in the document's language (`note.<kind>` in `locales/<lang>.yaml`).
 */
import { z } from "zod";

import { id, inline, text } from "./values.ts";

/** The kinds of a note, each printed with its name from the locale. */
export const noteKinds = [
  "definition",
  "rule",
  "formula",
  "example",
  "warning",
] as const;
export const noteKind = z
  .enum(noteKinds)
  .describe(
    "What the note holds, printed as its label: definition, rule, formula, example or warning.",
  );

const noteShape = {
  id: id.optional(),
  kind: noteKind,
  title: inline
    .optional()
    .describe("A title after the kind's label (inline text)."),
  text: text.describe(
    "The note's content: paragraphs, lists and display math. Write it as a block scalar (text: |).",
  ),
};

/** A note item; its id only keeps the id space unique. */
export const note = z
  .strictObject(noteShape)
  .describe(
    "A highlighted box: { id, kind, title, text }; kind and text are required. A note cannot be referred to.",
  );

/** A note in a solution: no id, as no block of a solution has one. */
export const solutionNote = z
  .strictObject(noteShape)
  .omit({ id: true })
  .describe("A note in a solution: { kind, title, text }, without an id.");

export type Note = z.output<typeof note>;
export type SolutionNote = z.output<typeof solutionNote>;
