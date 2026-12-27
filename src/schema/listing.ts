/**
 * The code listing (docs/specs/listings.md): `code: { id, language, body, caption, numbers }`, printed code to read. Its
 * `body` is a string (spec: _Text classes_): never parsed, evaluated or run. The document lint refuses gap syntax in it
 * (`lint/gap-in-string`), and the IR builder a body whose line breaks YAML folded away. Not to be confused with the work
 * field `code` (`fields.ts`), rows to write code on.
 */
import { z } from "zod";

import { starterLines } from "./fields.ts";
import type { RefinementParams } from "./validate.ts";
import { id, inline, plain } from "./values.ts";

/** The most lines of a listing, which never splits: with a caption, they fit on a page of A4 or Letter. */
export const MAX_LISTING_LINES = 40;

/** A tab reaches to the next multiple of this many columns. */
const TAB_COLUMNS = 4;

const characters = new Intl.Segmenter("en", { granularity: "grapheme" });

/** The columns `text` takes in a monospaced font: its characters as read, so an ä of two code points is one. */
export const columnsOf = (text: string): number =>
  Array.from(characters.segment(text)).length;

/** `line` with spaces for its tabs, so that a character of the IR is a column of the page. */
const withoutTabs = (line: string): string =>
  line
    .split("\t")
    .reduce(
      (before, after) =>
        before +
        " ".repeat(TAB_COLUMNS - (columnsOf(before) % TAB_COLUMNS)) +
        after,
    );

/** The lines of a `body` as printed: without blank lines at its end, without spaces at a line's end and without tabs. */
export const listingLines = (body: string): string[] =>
  starterLines(body.trimEnd()).map(withoutTabs);

/** The keys that stay as written in the IR; `src/ir/schema.ts` reuses them. */
export const listingShape = {
  language: plain
    .optional()
    .describe(
      "The programming language, such as python: kept for other tools, not printed.",
    ),
  numbers: z
    .boolean()
    .default(false)
    .describe("true prints a number before each line, from 1. Default false."),
};

const body = plain
  .refine((value) => value.trim() !== "", {
    error: "the body of a listing must not be blank",
    params: {
      code: "wrong-type",
      hint: "Write the code to print as a block scalar (body: |). For empty rows to write code on, use the work field code of a part.",
    } satisfies RefinementParams,
    when: (payload) => payload.issues.length === 0,
  })
  .superRefine(
    (value, context) => {
      const lines = listingLines(value).length;
      if (lines <= MAX_LISTING_LINES) return;
      context.addIssue({
        code: "custom",
        message: `the listing has ${lines} lines, more than the ${MAX_LISTING_LINES} allowed`,
        params: {
          code: "listing-too-long",
          hint: "A listing is printed on one page: leave out what the task does not need, or split the code into two listings.",
        } satisfies RefinementParams,
      });
    },
    { when: (payload) => payload.issues.length === 0 },
  )
  .describe(
    `The code, printed as written with its indentation and blank lines: 1 to ${MAX_LISTING_LINES} lines, never wrapped. Write it as a block scalar (body: |). It cannot hold gaps.`,
  );

const shape = {
  id: id.optional(),
  ...listingShape,
  body,
  caption: inline
    .optional()
    .describe("The caption above the code (inline text)."),
};

/** A listing item; its id only keeps the id space unique. */
export const listing = z
  .strictObject(shape)
  .describe(
    "Printed code to read: { id, language, body, caption, numbers }; body is required. A listing cannot be referred to.",
  );

/** A listing in a solution: no id, as no block of a solution has one. */
export const solutionListing = z
  .strictObject(shape)
  .omit({ id: true })
  .describe(
    "Printed code in a solution: { language, body, caption, numbers }, without an id.",
  );

export type SolutionListing = z.output<typeof solutionListing>;
