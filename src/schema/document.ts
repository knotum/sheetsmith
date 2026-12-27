/**
 * The schema of a document file (spec: _Document fields_, _Problem fields_), version 1 as far as phase A builds it.
 * Unknown keys are errors at every level. The checks that need more than one value or the file system - ids, the
 * subject against the config, figure files, missing solutions - are the document lint (`src/document/lint.ts`),
 * which runs once this schema passes.
 *
 * `schema/document.v1.json` is generated from this schema (`pnpm schema`); the descriptions are its documentation
 * and the hints of errors about the field.
 */
import { z } from "zod";

import { localeTag } from "../locale/tag.ts";
import { items } from "./items.ts";
import { headerField, idPattern, license, variant } from "./shared.ts";
import type { RefinementParams } from "./validate.ts";
import { id, inline, plain, text } from "./values.ts";

/** `{ label, value }`: a given quantity, such as "Length" and "1.0 m". */
export const given = z
  .array(
    z.strictObject({
      label: inline.describe("What is given, such as Length (inline text)."),
      value: inline.describe("Its value, such as 1.0 m (inline text)."),
    }),
  )
  .describe("Given values: a list of { label, value } (inline text each).");

export const problem = z
  .strictObject({
    id: id.describe(
      "The problem's stable key: lower case letters, digits and single hyphens, unique in the document. main is reserved.",
    ),
    title: plain
      .optional()
      .describe(
        "Shown after the number or in a pill on the right, as the theme sets it.",
      ),
    source: plain
      .optional()
      .describe(
        "Attribution, right-aligned in the problem header (printed as written).",
      ),
    columns: z
      .int()
      .min(1)
      .max(2)
      .optional()
      .describe(
        "Use 2 to pair consecutive parts in write and compact. The default is 1. Solution and key always use one column.",
      ),
    given: given.optional(),
    items,
  })
  .describe(
    "A numbered problem: id and items, optionally title, source, columns and given.",
  );

export type Problem = z.output<typeof problem>;

/** A school year: a whole number of at least 1. */
const year = z.int().min(1);

const level = z
  .union([
    z
      .strictObject({
        from: year.describe("The first school year, such as 9."),
        to: year
          .optional()
          .describe(
            "The last school year, if more than one, such as 10; not less than from.",
          ),
        school: plain
          .optional()
          .describe("The kind of school, if it matters. It is not printed."),
      })
      .superRefine(
        (value, context) => {
          if (value.to === undefined || value.to >= value.from) return;
          context.addIssue({
            code: "custom",
            path: ["to"],
            message: `"to" (${value.to}) lies before "from" (${value.from})`,
            params: {
              code: "wrong-type",
              sameAs: "from",
            } satisfies RefinementParams,
          });
        },
        { when: (payload) => payload.issues.length === 0 },
      ),
    z.literal("uni"),
  ])
  .describe(
    "The target level: { from: 9 }, { from: 9, to: 10, school: … } in school years, or uni.",
  );

const paramName = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

const budget = z.int().min(1).optional();

/**
 * The most pages each variant may have (slice C2). Only the build's page check reads it, so it is not one of the
 * `documentFields`, which the IR repeats.
 */
const pageBudget = z
  .strictObject({
    write: budget,
    compact: budget,
    solution: budget,
    key: budget,
  })
  .describe(
    "The most pages a variant may have, each a whole number of at least 1: { write: 2, compact: 1 }. The build of a variant with more pages fails.",
  );
export type PageBudget = z.output<typeof pageBudget>;

/** The document's fields that its IR repeats: all but its content (`problems` or `items`) and `max_pages`. */
export const documentFields = {
  schema: z
    .literal(1)
    .describe("The format version: 1. Every document starts with schema: 1."),
  kind: z
    .literal("worksheet")
    .describe(
      "The document type: worksheet. More kinds come with later versions of the format.",
    ),
  lang: localeTag
    .optional()
    .describe(
      "The document's language: a BCP 47 tag such as en or de-CH. Default: the config's lang.",
    ),
  title: plain.describe("The title, printed as written; also the PDF's title."),
  subject: z
    .string()
    .regex(idPattern)
    .describe(
      "The subject: a key of the config's subjects, equal to the subject folder the document lies in.",
    ),
  level,
  eyebrow: plain
    .optional()
    .describe(
      "Text above the title on student copies, replacing kind, subject and unit.",
    ),
  source: plain
    .optional()
    .describe("Public attribution for the footer's {source} placeholder."),
  topic: plain.describe("The topic, printed in the running header."),
  unit: plain
    .optional()
    .describe('An optional third eyebrow segment, such as "Optics".'),
  difficulty: z
    .enum(["basic", "standard", "advanced"])
    .optional()
    .describe("For filtering: basic, standard or advanced."),
  duration: z
    .int()
    .min(1)
    .optional()
    .describe("The expected working time in whole minutes."),
  tags: z.array(plain).optional().describe("Search terms, as a list of text."),
  authors: z
    .array(plain)
    .optional()
    .describe("The authors' names for the credits line, as a list."),
  license: license
    .optional()
    .describe(
      "The content licence: an SPDX id such as CC-BY-NC-SA-4.0, or proprietary. Default: the config's license.",
    ),
  publish: z
    .array(variant)
    .optional()
    .describe(
      "Variants copied to the publish directory: write, compact, solution, key. Default: the config's publish; [] publishes nothing.",
    ),
  default_variant: z
    .enum(["write", "compact"])
    .optional()
    .describe(
      "The student variant a download page offers first: write (the default) or compact.",
    ),
  header_fields: z
    .array(headerField)
    .optional()
    .describe(
      "The fill-in line on page 1 of write and compact: a list of name, date, class, printed in this order; [] hides the line. Default: the config's, else the theme's.",
    ),
  params: z
    .record(
      paramName,
      z.strictObject({
        value: z
          .string()
          .min(1)
          .describe(
            'The value as text, so its digits stay as written: quote numbers, "2.50".',
          ),
        unit: plain.optional().describe("Its unit, such as m."),
      }),
    )
    .optional()
    .describe(
      'Named values for figure scripts and lint: name: { value: "2.50", unit: m }. A name starts with a letter and holds letters, digits and _.',
    ),
  lead: text
    .optional()
    .describe(
      "An intro paragraph below the title. Write it as a block scalar (lead: |).",
    ),
  given: given.optional(),
  meta: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Free data for other tools; rendering ignores it."),
};

const CONTENT_HINT =
  "A document holds either problems (a list of numbered problems) or items (the blocks and parts of one problem without a header), not both.";

export const documentSchema = z
  .strictObject({
    ...documentFields,
    max_pages: pageBudget.optional(),
    problems: z
      .array(problem)
      .min(1)
      .optional()
      .describe(
        "Numbered problems, each { id, items }. Use either problems or items.",
      ),
    items: items
      .optional()
      .describe(
        "Shorthand for a single problem without a header: its blocks and parts. Use either problems or items.",
      ),
  })
  .superRefine(
    (value, context) => {
      const hasProblems = value.problems !== undefined;
      const hasItems = value.items !== undefined;
      if (hasProblems && hasItems) {
        context.addIssue({
          code: "custom",
          path: ["items"],
          message: 'a document has "problems" or "items", not both',
          params: {
            code: "problems-and-items",
            sameAs: "problems",
            at: "key",
            hint: CONTENT_HINT,
          } satisfies RefinementParams,
        });
      } else if (!hasProblems && !hasItems) {
        context.addIssue({
          code: "custom",
          message: 'missing "problems" or "items"',
          params: {
            code: "missing-field",
            hint: `Add one. ${CONTENT_HINT}`,
          } satisfies RefinementParams,
        });
      }
    },
    // Runs alongside other errors, so a document that lacks its content says so in the first run.
    {
      when: (payload) =>
        typeof payload.value === "object" &&
        payload.value !== null &&
        !Array.isArray(payload.value),
    },
  )
  // The same rule for editors: exactly one of the two.
  .meta({ oneOf: [{ required: ["problems"] }, { required: ["items"] }] })
  .describe(
    "A Sheetsmith document: schema, kind, title, subject, level, topic, and either problems or items.",
  );

/** A document as validated, before the `items` shorthand is expanded (`src/document/normalise.ts`). */
export type DocumentInput = z.output<typeof documentSchema>;
