/**
 * The design tokens of a theme (spec: _Theme_, _Default theme_): `tokens.json` is the single source of colours,
 * fonts, sizes, spacing and strokes for Typst (and, from phase D, for figure scripts). Typst reads the tokens
 * from the staged `build/.sheetsmith/theme.json` and copies no value.
 *
 * The schema is closed, so an unknown key is an error at every level. `tokensSchema` is complete: it holds for a theme
 * that extends nothing and for the merged tokens. `extendingSchema` is the same with every token optional, for a theme
 * that sets only what it changes on top of another (`load.ts`). `themeFileSchema` covers both, for the published
 * `schema/tokens.v1.json`: a JSON Schema sees one file, so only the tool can tell whether a chain is complete.
 */
import { z } from "zod";

import { phraseKeys } from "../locale/schema.ts";
import { headerField } from "../schema/shared.ts";
import type { RefinementParams } from "../schema/validate.ts";
import { GAP_LIKE } from "../text/syntax.ts";
import { points, printTokens } from "./print.ts";
import { templateString } from "./template.ts";

const color = z
  .string()
  .regex(/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/)
  .describe(
    "A colour as #rrggbb, or #rrggbbaa with an alpha channel, in lower case.",
  );

const length = z
  .string()
  .regex(/^\d+(?:\.\d+)?(?:pt|mm|cm)$/)
  .describe("A length in pt, mm or cm, such as 11pt or 3mm.");

/** The smallest distance between two writing or grid lines: far less would only print grey, slowly. */
const MIN_PITCH = "1mm";

const pitch = length
  .refine((value) => points(value) >= points(MIN_PITCH), {
    error: `it must be at least ${MIN_PITCH}`,
    // A malformed length is reported once, by its form.
    abort: true,
  })
  .describe(
    `The distance between two lines to write on, at least ${MIN_PITCH}: a length in pt, mm or cm, such as 5mm.`,
  );

const family = z
  .string()
  .min(1)
  .describe(
    "A font family name, as the font file states it; the file lies in the theme's fonts/ (TTF or OTF).",
  );

const template = templateString(
  "theme/unknown-placeholder",
  phraseKeys,
).describe(
  "A footer template, empty to leave this side blank, or text with {page}, {pages}, {title}, {topic}, {subject}, {license}, {authors}, {source}, {variant} and {t.<locale key>}; an empty value removes its placeholder and an adjacent ' · '.",
);

/** An entry of `lint.allow`: a token the print-safety lint checks. */
const printToken = z
  .string()
  .refine((path) => printTokens.includes(path), {
    error: "lint.allow lists only tokens the print-safety lint checks",
    params: {
      code: "theme/unknown-key",
      hint: `Correct or remove it; the lint checks: ${printTokens.join(", ")}.`,
    } satisfies RefinementParams,
  })
  .meta({ enum: printTokens });

const headerText = z
  .string()
  .min(1)
  .refine((value) => !GAP_LIKE.test(value), {
    error: "Header text prints as written. Remove the gap and its answer.",
  })
  .nullable();

const weight = z
  .int()
  .min(100)
  .max(900)
  .describe("Font weight, for example 700 for bold.");
const positive = length.refine(
  (value) => points(value) > 0 && Number.isFinite(points(value)),
  {
    error: "use a positive length",
  },
);
const bar = z.strictObject({
  height: positive,
  color,
  line: positive,
  "line-colors": z.array(color).min(2),
});
const mark = z.strictObject({ width: positive, height: positive });

export const tokensSchema = z
  .strictObject({
    extends: z
      .null()
      .describe(
        "The theme this one extends: null for a complete theme, which sets every token.",
      ),
    color: z.strictObject({
      text: color,
      "text-muted": color,
      line: color,
      "field-line": color,
      surface: color,
      accent: color,
      dark: color,
      "figure-series": z
        .array(color)
        .min(3)
        .describe("The colours of figure series 1, 2, 3, …"),
    }),
    font: z.strictObject({
      body: family,
      heading: family,
      math: family,
      mono: family,
    }),
    size: z.strictObject({
      body: length,
      small: length,
      caption: length,
      label: length,
      h1: length,
      h2: length,
      eyebrow: length,
      leading: z
        .number()
        .min(1)
        .describe(
          "The distance between baselines as a multiple of the font size.",
        ),
    }),
    text: z.strictObject({
      justify: z.boolean(),
      hyphenate: z.boolean(),
    }),
    space: z.strictObject({
      paragraph: length,
      block: length,
      part: length,
      problem: length,
      "label-gutter": length,
      column: length
        .optional()
        .describe("The gap between two columns of parts."),
      "gap-line-pitch": length,
    }),
    stroke: z.strictObject({
      hairline: length,
      rule: length,
      field: length,
    }),
    radius: z.strictObject({ box: length, note: length }),
    page: z.strictObject({
      margin: z.strictObject({
        left: length,
        right: length,
        top: length,
        bottom: length,
      }),
    }),
    header: z.strictObject({
      bar: bar
        .nullable()
        .describe(
          "A full-width band at the top of each page, with a gradient line underneath.",
        ),
      logo: z
        .string()
        .regex(/^[a-zA-Z0-9_-]+[a-zA-Z0-9_.-]*\.png$/)
        .nullable()
        .describe("A PNG file in the theme's assets folder."),
      "logo-size": positive
        .optional()
        .describe("Side of the square containing the logo."),
      name: headerText.describe("The name at the left of the header."),
      tagline: headerText.describe("Small text below the name."),
      right: z
        .enum(["inline", "topic", "title"])
        .optional()
        .describe(
          "Subject beside the topic or above the topic or title. Text can wrap within the top margin.",
        ),
      rule: z.boolean().describe("A hairline below the header."),
      fields: z
        .array(headerField)
        .describe(
          "The fill-in line on page 1 when neither the document nor the config sets header_fields.",
        ),
    }),
    title: z.strictObject({
      "accent-mark": z
        .union([z.literal(false), mark])
        .describe(
          "Rounded mark under the title, using the bar gradient or the accent colour.",
        ),
      weight: weight.optional(),
      muted: z
        .boolean()
        .optional()
        .describe(
          "Set the eyebrow and lead in muted text and enlarge the lead.",
        ),
      eyebrow: z
        .boolean()
        .describe(
          "Show the document's eyebrow or the kind, subject and unit above the title.",
        ),
    }),
    problem: z
      .strictObject({
        weight: weight.optional(),
        rule: z
          .boolean()
          .optional()
          .describe("Draw the hairline between problems."),
        title: z
          .enum(["inline", "pill"])
          .optional()
          .describe(
            "Place the title beside the number or in a pill at the right.",
          ),
      })
      .optional(),
    footer: z.strictObject({
      left: template,
      right: template,
      revision: z
        .boolean()
        .describe(
          "Whether the footer shows the revision stamp: the commit and its date.",
        ),
    }),
    field: z.strictObject({
      align: z
        .enum(["text", "page"])
        .optional()
        .describe(
          "Align writing areas and the text, headings, figures and tables after a part with the prompt (text, the default) or the column margin (page). Each problem starts at the margin.",
        ),
      "line-pitch": pitch,
      grid: pitch,
      "canvas-width": z
        .number()
        .gt(0)
        .lte(1)
        .optional()
        .describe(
          "Default share of the column for a canvas with a plot, above 0 up to 1. A width on the canvas takes precedence.",
        ),
      "table-row": length,
      "table-style": z
        .enum(["grid", "inner"])
        .optional()
        .describe(
          "Tables to fill in use a full grid by default. With inner, draw only the lines between cells, round the header and centre cells without an explicit alignment.",
        ),
      "table-head-width": z
        .union([z.number().gt(0).lt(1), z.literal("auto")])
        .optional()
        .describe(
          "Width of the left header in a transposed table to fill in, as a share of the column between 0 and 1, exclusive. The default auto fits the labels.",
        ),
      "gap-s": length,
      "gap-m": length,
      "gap-l": length,
      "gap-math-min": z
        .tuple([length, length])
        .describe("The smallest math gap slot: [width, height]."),
    }),
    highlight: z.strictObject({
      weight: z.enum(["regular", "medium", "semibold", "bold"]),
      underline: z.boolean(),
      color,
    }),
    figure: z.strictObject({
      stroke: length,
      grid: color,
      "grid-style": z
        .enum(["lines", "dots"])
        .optional()
        .describe("The grid of plots, plot canvases and graph fields."),
      numbers: z
        .enum(["outside", "axes"])
        .optional()
        .describe(
          "Place plot numbers outside the grid or at the axes with a white halo.",
        ),
      "font-size": length,
    }),
    lint: z.strictObject({
      allow: z
        .array(printToken)
        .describe(
          "Token paths whose print-safety findings this theme accepts, such as color.line; they are printed as notes.",
        ),
    }),
  })
  .describe("The design tokens of a Sheetsmith theme.");

/** A built-in name or a relative path; an absolute one, also of Windows, would tie the theme to one computer. */
const parent = z
  .string()
  .regex(/^(?![/\\]|[A-Za-z]:)./)
  .describe(
    "The theme this one extends: a built-in name such as default, or the path of a theme directory relative to this one, such as ../base; null for a theme that sets every token itself.",
  );

/** `schema` with every key optional, also in the maps it holds; a list or a value stays whole. */
const partial = (schema: z.ZodObject): z.ZodObject =>
  z.strictObject(
    Object.fromEntries(
      Object.entries(schema.shape as Record<string, z.ZodType>).map(
        ([key, value]) => [
          key,
          (value instanceof z.ZodObject ? partial(value) : value).optional(),
        ],
      ),
    ),
  );

/** A theme that extends another. */
export const extendingSchema = partial(tokensSchema).extend({
  extends: parent,
});

/** Any `tokens.json`. */
export const themeFileSchema = extendingSchema
  .extend({ extends: parent.nullable() })
  .describe(
    "The design tokens of a Sheetsmith theme; one that extends no other sets every token.",
  );

export type Tokens = z.output<typeof tokensSchema>;
