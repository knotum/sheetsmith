/**
 * Value types of the document format that several fields share (spec: _Document format_, _Text classes_, _Lengths_).
 * Each is defined once, so a rule such as "lengths are mm or cm" holds wherever a length appears.
 *
 * Text fields are plain strings here: the text grammar (paragraphs, math, gaps, references) is parsed in slice A4,
 * which turns each `text` and `inline` value into its AST and reports grammar errors as `text/*`. The two schemas
 * stay apart now so that A4 knows which class each field belongs to.
 */
import { z } from "zod";

import { idPattern } from "./shared.ts";
import type { RefinementParams } from "./validate.ts";

/**
 * Text that may hold paragraphs, lists and display math (spec: text class "text"). Never empty: an empty prompt or
 * text block is a mistake, not a way to print nothing.
 */
export const text = z.string().min(1);

/** Text of one paragraph: no list, no display math (spec: text class "inline"). Never empty. */
export const inline = z.string().min(1);

/** A string that is printed as written and never parsed (spec: text class "string"), such as a title. */
export const plain = z.string().min(1);

/**
 * A stable key that references and later phases (web, practice mode) use: lower case letters, digits and single
 * hyphens, starting with a letter. Uniqueness and the reserved `main` are checked by the document lint.
 */
export const id = z
  .string()
  .regex(idPattern)
  .describe(
    "A stable key such as pendulum or part-b: lower case letters, digits and single hyphens, starting with a letter; unique in the document. main is reserved.",
  );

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
