/**
 * Value types of the document format that several fields share (spec: _Document format_, _Text classes_, _Lengths_).
 * Each is defined once, so a rule such as "lengths are mm or cm" holds wherever a length appears.
 *
 * Text fields are strings here; the IR builder parses each `text` and `inline` value into its AST (`src/text/`) and
 * reports grammar errors as `text/*`. The two classes carry a type brand, so a field's schema is the one place that
 * says which class it belongs to: the builder can only hand a `TextSource` to the text parser and an `InlineSource`
 * to the inline one, and the type checker fails a builder that forgets a field's class.
 */
import { z } from "zod";

import { idPattern } from "./shared.ts";
import type { RefinementParams } from "./validate.ts";

/**
 * Text that may hold paragraphs, lists and display math (spec: text class "text"). Never empty: an empty prompt or
 * text block is a mistake, not a way to print nothing.
 */
export const text = z.string().min(1).brand<"text">();
export type TextSource = z.output<typeof text>;

/** Text of one paragraph: no list, no display math (spec: text class "inline"). Never empty. */
export const inline = z.string().min(1).brand<"inline">();
export type InlineSource = z.output<typeof inline>;

/** A table's cell: text of the class "inline", or `''` for one that stays empty in every variant (docs/specs/tables.md). */
export const cell = z.string().brand<"cell">();
export type CellSource = z.output<typeof cell>;

/** A string that is printed as written and never parsed (spec: text class "string"), such as a title. */
export const plain = z.string().min(1);

/**
 * A stable key that references and later phases (web, practice mode) use: lower case letters, digits and single
 * hyphens, starting with a letter. Uniqueness and the reserved `main` are checked by the document lint. One
 * definition (`id`) in the document and the IR schema.
 */
export const id = z
  .string()
  .regex(idPattern)
  .describe(
    "A stable key such as pendulum or part-b: lower case letters, digits and single hyphens, starting with a letter; unique in the document. main is reserved.",
  )
  .meta({ id: "id" });

/** `<number>mm` or `<number>cm`, above zero; no other unit is legal (spec: _Lengths_). */
const LENGTH = /^(\d+(?:\.\d+)?)(mm|cm)$/;

export const length = z
  .string()
  .regex(LENGTH)
  .refine((value) => Number(LENGTH.exec(value)?.[1]) > 0, {
    error: "a length must be above zero",
    params: {
      code: "wrong-type",
      hint: "A length is a number above zero followed by mm or cm, such as 40mm or 4.5cm.",
    } satisfies RefinementParams,
    // Only a value of the right form has a number to compare.
    when: (payload) => payload.issues.length === 0,
  });

/** `fill`: the field extends to the bottom margin (spec: _Work fields_). */
export const fill = z.literal("fill");
