/**
 * The design tokens of a theme (spec: _Theme_, _Default theme_): `tokens.json` is the single source of colours,
 * fonts, sizes, spacing and strokes for Typst (and, from phase D, for figure scripts). Typst reads the tokens
 * from the staged `build/theme.json` and copies no value.
 *
 * The schema is closed, so an unknown key is an error at every level. `tokensSchema` is complete: it holds for a theme
 * that extends nothing and for the merged tokens. `extendingSchema` is the same with every token optional, for a theme
 * that sets only what it changes on top of another (`load.ts`). `themeFileSchema` covers both, for the published
 * `schema/tokens.v1.json`: a JSON Schema sees one file, so only the tool can tell whether a chain is complete.
 *
 * Tokens that only phase C draws (a header bar, a logo, a name and tagline in the header, the title's accent mark)
 * accept only their "off" value for now, so a theme cannot set something the renderer would silently leave out.
 */
import { z } from "zod";

import { phraseKeys } from "../locale/schema.ts";
import { headerField } from "../schema/shared.ts";
import type { RefinementParams } from "../schema/validate.ts";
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

const template = templateString(phraseKeys)
  .min(1)
  .describe(
    "A token template: text with {page}, {pages}, {title}, {topic}, {subject}, {license}, {authors}, {variant} and {t.<locale key>}; an empty value removes its placeholder and an adjacent ' · '.",
  );

/** An entry of `lint.allow`: a token the print-safety lint checks. */
const printToken = z
  .string()
  .refine((path) => printTokens.includes(path), {
    error: "lint.allow lists only tokens the print-safety lint checks",
    params: {
      code: "unknown-key",
      hint: `Correct or remove it; the lint checks: ${printTokens.join(", ")}.`,
    } satisfies RefinementParams,
  })
  .meta({ enum: printTokens });

/** Off until phase C draws it. */
const laterNull = (what: string) =>
  z.null().describe(`${what}: null (drawn from phase C on).`);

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
      bar: laterNull("A coloured bar above the header"),
      logo: laterNull("A logo in the header"),
      name: laterNull("A name at the left of the header"),
      tagline: laterNull("A tagline below the name"),
      rule: z.boolean().describe("A hairline below the header."),
      fields: z
        .array(headerField)
        .describe(
          "The fill-in line on page 1 when neither the document nor the config sets header_fields.",
        ),
    }),
    title: z.strictObject({
      "accent-mark": z
        .literal(false)
        .describe("A mark beside the title: false (drawn from phase C on)."),
      eyebrow: z
        .boolean()
        .describe("The line above the title: kind · subject · unit."),
    }),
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
