/**
 * Work fields: the writing space of a part (spec: _Work fields_). A field is a map with exactly one type key plus
 * that type's options; phase A has `lines` and `box`, every other type comes with slice C1. Field geometry (pitch,
 * strokes, colours) comes from the theme's tokens, so a field holds only its size and an optional `label`.
 */
import { z } from "zod";

import { oneKeyObject, type LaterKey } from "./one-key.ts";
import { fill, inline, length } from "./values.ts";

const LATER_FIELDS = Object.fromEntries(
  [
    "dots",
    "squares",
    "graph",
    "table",
    "canvas",
    "code",
    "choices",
    "truefalse",
    "matching",
  ].map((key): [string, LaterKey] => [
    key,
    { slice: "C1", what: "the remaining work fields" },
  ]),
);

/** The sizes of the phase-A fields and the label's description; the IR schema (`src/ir/schema.ts`) reuses them. */
export const lineCount = z
  .union([z.int().min(1), fill])
  .describe(
    "Writing lines: how many (a whole number of at least 1), or fill to reach the bottom margin. The pitch comes from the theme.",
  );

export const boxHeight = z
  .union([length, fill])
  .describe(
    "An empty box: its height as a length such as 40mm or 4cm, or fill to reach the bottom margin.",
  );

export const FIELD_LABEL =
  'A bold lead-in such as "Observation:", at the start of the first writing line or above the area.';

export const workField = oneKeyObject({
  noun: "work field",
  types: {
    lines: lineCount,
    box: boxHeight,
  },
  options: { label: inline.optional().describe(FIELD_LABEL) },
  later: LATER_FIELDS,
  description:
    "A writing space: { lines: 4 } or { box: 40mm }, optionally with a label. Only the last field of a part may be fill.",
  twoOfThem: "Two fields are a list: work: [{ lines: 3 }, { box: 40mm }].",
  id: "work_field",
});

export type WorkField = z.output<typeof workField>;

/** `work`: one field or a list of fields, in reading order. */
export const work = z
  .union([workField, z.array(workField).min(1)])
  .describe(
    "Writing space of the part: one field such as { lines: 4 } or { box: 40mm }, or a list of them. Only the last may be fill.",
  );

/** The fields of `work` as a list. */
export const workFields = (
  value: z.output<typeof work> | undefined,
): readonly WorkField[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Whether a field extends to the bottom margin. */
export const isFill = (field: WorkField): boolean =>
  ("lines" in field && field.lines === "fill") ||
  ("box" in field && field.box === "fill");
