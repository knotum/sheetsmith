/**
 * The schema of a locale (spec: _Locales_): `locales/<lang>.yaml` holds every fixed string a page prints, so a
 * document in another language needs no change of the renderer. The schema is closed and every key is required:
 * a shipped locale is complete, and a key that a slice adds fails every locale that lacks it.
 *
 * A locale string may use the placeholders of token templates, one level deep (`src/theme/template.ts`): the
 * credits line is `"{license} · {authors}"` in every locale.
 *
 * The renderer reads the strings by their dotted key (`variant.solution`), the same key a token template names as
 * `{t.variant.solution}`; `localeKeys` lists them. Slices add keys as they print new strings: the words of references
 * (`problem`, `figure`, `table`) came with slice B3, the labels of note kinds (`note.<kind>`) with slice B4; `table`
 * also starts a table's caption ("Table 1").
 *
 * `part` is the form of a part's label, with `{label}` for its letters (a, b, …, aa): "{label})" prints "a)" beside
 * the prompt, and the key and a reference to the part print it after the problem's number ("1 b)"), as a reference to
 * a figure prints its number after the word. The form is the only locale string with a placeholder of its own; it is
 * filled in for each part, so it is no phrase and a token template cannot name it (`phraseKeys`). It holds `{label}`
 * exactly once and no other brace, so every form prints the letters once and nothing that reads as a placeholder.
 *
 * Typst does not read the words of the printed forms (`problem`, `figure`, `table`, `part`): the normaliser composes
 * each form once into the IR (`printed`, `printed_label`; `src/ir/references.ts`), and Typst prints those.
 *
 * `decimal` is the language's decimal separator, which the normaliser prints for `\num{…}` in formulas
 * (`src/math/normalise.ts`); a locale states it rather than a table in the code, so a new language brings it along.
 */
import { z } from "zod";

import { noteKinds } from "../schema/note.ts";
import { variants } from "../schema/shared.ts";
import { headerField } from "../schema/shared.ts";
import { templateString } from "../theme/template.ts";

/** A fixed string: never empty; its placeholders are checked like a template's, without `{t.…}`. */
const phrase = templateString("locale/unknown-placeholder").min(1);

/** The locale keys whose string is a form with a placeholder of its own, not a phrase. */
const FORM_KEYS: ReadonlySet<string> = new Set(["part"]);

/** The placeholder of the part form. */
const PART_LABEL = "{label}";

export const localeSchema = z
  .strictObject({
    kind: z
      .strictObject({ worksheet: phrase })
      .describe("The name of each document kind, in the title block."),
    variant: z
      .strictObject(
        Object.fromEntries(variants.map((name) => [name, phrase])) as Record<
          (typeof variants)[number],
          typeof phrase
        >,
      )
      .describe(
        "The name of each variant, in the title block and footer of solution and key.",
      ),
    part: z
      .string()
      .regex(/^[^{}]*\{label\}[^{}]*$/)
      .describe(
        'The form of a part\'s label: {label} once, for its letters, and no other braces; "{label})" prints "a)".',
      ),
    marks: z
      .strictObject({ one: phrase, other: phrase })
      .describe("The unit beside a prompt for one mark and for several marks."),
    problem: phrase.describe(
      '"Problem", before a problem\'s number in its header and in a reference to it.',
    ),
    figure: phrase.describe(
      '"Figure", before a figure\'s number in its caption and in a reference to it.',
    ),
    table: phrase.describe(
      '"Table", before a table\'s number in its caption and in a reference to it.',
    ),
    note: z
      .strictObject(
        Object.fromEntries(noteKinds.map((name) => [name, phrase])) as Record<
          (typeof noteKinds)[number],
          typeof phrase
        >,
      )
      .describe("The label of each kind of note, printed in the note's box."),
    choice: z
      .strictObject({
        statement: phrase,
        true: phrase,
        false: phrase,
        empty: phrase,
        crossed: phrase,
      })
      .describe(
        "Fields to tick: the head of true/false statements, whose words the key lists, and the alt text of an empty and of a crossed box.",
      ),
    wordbank: phrase.describe('"Word bank", above the words to choose from.'),
    gap: phrase.describe(
      'The word for a gap to fill in, never printed: "[blank]" in the alt text of a student variant.',
    ),
    given: phrase.describe('"Given", before the given values.'),
    page: phrase.describe('"Page", in the footer.'),
    decimal: z
      .enum([".", ","])
      .describe(
        "The decimal separator: \\num{2.50} in a formula prints 2.50 or 2,50.",
      ),
    credits: phrase.describe(
      'The credits line: "{license} · {authors}" in every locale.',
    ),
    header: z
      .strictObject(
        Object.fromEntries(
          headerField.options.map((name) => [name, phrase]),
        ) as Record<(typeof headerField.options)[number], typeof phrase>,
      )
      .describe("The labels of the fill-in line on page 1."),
  })
  .describe("The fixed strings of one language.");

export type Locale = z.output<typeof localeSchema>;

/** Every key of a locale, dotted (`variant.solution`), in the schema's order. */
export const localeKeys: ReadonlySet<string> = new Set(keysOf(localeSchema));

/** The keys a token template may name as `{t.<key>}`: every key but the forms, whose placeholders it cannot fill. */
export const phraseKeys: ReadonlySet<string> = new Set(
  [...localeKeys].filter((key) => !FORM_KEYS.has(key)),
);

/** The label of a part as the locale's form prints it: `form` "{label})" and `label` "b" give "b)". */
export const partLabel = (form: string, label: string): string =>
  form.replace(PART_LABEL, label);

function keysOf(schema: z.ZodType, prefix = ""): string[] {
  if (!(schema instanceof z.ZodObject)) return [prefix.slice(0, -1)];
  return Object.entries(schema.shape as Record<string, z.ZodType>).flatMap(
    ([key, value]) => keysOf(value, `${prefix}${key}.`),
  );
}

/** A locale's strings by dotted key, as the IR's `labels` and the templates read them. */
export function flattenLocale(locale: Locale): Record<string, string> {
  const flat: Record<string, string> = {};
  const walk = (value: unknown, prefix: string): void => {
    if (typeof value === "string") {
      flat[prefix.slice(0, -1)] = value;
      return;
    }
    for (const [key, inner] of Object.entries(value as object)) {
      walk(inner, `${prefix}${key}.`);
    }
  };
  walk(locale, "");
  return flat;
}
