# Spec amendment: Field reference

> Status: Experimental, second lab run, 2026-12-24. Applies to the local branch `sheetsmith-lab` only and is not signed
> off by the maintainer. It brings the generated field reference of core's slice D4 forward.

Goal: an author finds every key, whether it is needed and what it accepts without reading JSON or guessing. The result is
the [field reference](../user/fields.md). The guides keep the examples and the reasons.

## Decisions

| # | Decision | Reason and tradeoff | Way back |
| --- | --- | --- | --- |
| F-01 | `docs/user/fields.md` is generated from the input schemas of the config and the document, by `just schema`. `just schema-check` fails when it is stale. | The page cannot drift from the validation. Its wording is that of the schema descriptions, which are also error hints, so some repeat the value column. | Remove the file from `generate.ts` and edit it by hand. |
| F-02 | Every map with documented keys gets a section by itself. A list of titles and guide links in `field-reference.ts` only improves it. | A new field needs no change here. A new map is titled after its place, such as “Part: work”, until it gets an entry. | – |
| F-03 | A map that repeats an earlier one is shown as its difference: “Figure without `id`”. | Figures, tables and parts occur in up to four forms. Full tables would hide the one key that differs. | Drop `base` and `known`. |
| F-04 | An unknown schema keyword, a key without a description, two sections with one title or an entry for a map that no longer exists stops the generation. | A wrong or incomplete line is worse than none. A new kind of schema can need a few lines in the generator. | – |
| F-05 | The schemas accept what they did before. Only descriptions change, where one was wrong or left out a limit. | Documentation must not change the format. Defaults that only a description names are marked `optional`, with the default in the meaning. | – |
| F-06 | Keys may lack descriptions only in a map whose keys are all optional and take the same value, such as `max_pages`. | One line says all there is about such a map. | Describe its keys. It then gets a section. |

## Adding a field

1. Describe the key in its zod schema with `.describe()`. Name a default there if the schema has none.
2. Run `just schema`, read the new lines in `docs/user/fields.md` and commit it with the JSON Schemas.
3. For a new map, add a title and a guide link to `SECTIONS`. After a merge, run `just schema` again instead of
   resolving conflicts in the generated file by hand.

## Limits

- `KEYWORDS` in `field-reference.ts` lists the supported schema keywords. Others stop the generation, for example
  `prefixItems` (zod's `z.tuple`), `allOf`, `multipleOf`, `exclusiveMaximum` and `maxLength`. To support one, add it
  there and write it out in `value`.
- One key can take a map, a list or a single value. Two kinds of map under one key stop the generation, unless each
  repeats a map that already has a section.
- A `pattern` other than that of a length, a rule for free key names and a zod `.refine()` are not in the value
  column. The description has to state them, and the generator cannot check that it does.
- Rules between fields, such as `fill` only in the last field, are in the meaning or in the guide, not in the columns.
- The notes above the config and document tables and the guide links are written by hand. `schema-check` does not test
  whether a guide still has the linked heading.
- Theme tokens are not covered. See [making a theme](../user/themes.md).
