/**
 * The design tokens of a theme (spec: _Theme_, _Default theme_): `tokens.json` is the single source of colours,
 * fonts, sizes, spacing and strokes for Typst (and, from phase D, for figure scripts). Typst reads the tokens
 * from the staged `build/theme.json` and copies no value.
 *
 * The schema is closed, so an unknown key is an error at every level, and complete: a theme sets every token.
 * Slice C3 adds `extends` (a theme that sets only what it changes on top of another), the published token schema
 * `schema/tokens.v1.json` and the print-safety lint; until then `extends` is `null`, as in the spec's default block.
 *
 * Tokens that only phase C draws (a header bar, a logo, a name and tagline in the header, the title's accent mark)
 * accept only their "off" value for now, so a theme cannot set something the renderer would silently leave out.
 */
import { z } from "zod";

import { phraseKeys } from "../locale/schema.ts";
import { headerField } from "../schema/shared.ts";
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

const family = z
  .string()
  .min(1)
  .describe(
    "A font family name, as the font file states it; the file lies in the theme's fonts/ (TTF or OTF).",
  );

const template = templateString("theme/unknown-placeholder", phraseKeys)
  .min(1)
  .describe(
    "A token template: text with {page}, {pages}, {title}, {topic}, {subject}, {license}, {authors}, {variant} and {t.<locale key>}; an empty value removes its placeholder and an adjacent ' · '.",
  );

/** Off until phase C draws it. */
const laterNull = (what: string) =>
  z.null().describe(`${what}: null (drawn from phase C on).`);

export const tokensSchema = z
  .strictObject({
    extends: z
      .null()
      .describe(
        "The theme this one extends: null (extending another theme comes with slice C3).",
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
      "line-pitch": length,
      grid: length,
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
      "font-size": length,
    }),
    lint: z.strictObject({
      allow: z
        .array(z.string())
        .describe(
          "Token paths whose print-safety findings this theme accepts, such as color.line.",
        ),
    }),
  })
  .describe("The design tokens of a Sheetsmith theme.");

export type Tokens = z.output<typeof tokensSchema>;
