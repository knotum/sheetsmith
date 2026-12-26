/**
 * Spec, slice A4: every fixture IR validates against `schema/ir.v1.json`; from slice A5 on, so does its student form,
 * which `write` and `compact` receive (E-07). The file is read as committed and checked with a JSON Schema validator
 * of its own (Ajv), not with the zod schema it was generated from, so a generation that loses a rule fails here;
 * `just verify` checks that the file is current. The student form's objects are closed and its math holds a formula
 * with gaps only as `tex_blank`, so a student IR that held a solution, a result or a gap's answer, in text or in a
 * formula, fails too.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { expect, it } from "vitest";

import { checkContent } from "../src/check.ts";
import { gapsOf } from "../src/ir/gaps.ts";
import { studentIr } from "../src/ir/student.ts";
import { toolDir } from "../src/paths.ts";
import type { InlineNode } from "../src/text/nodes.ts";

const schema = JSON.parse(
  readFileSync(path.join(toolDir, "schema", "ir.v1.json"), "utf8"),
) as object;
// The answer spec, reused from the document schema, states "exactly one type key" as `oneOf` of `required`, which
// Ajv's strict mode rejects as a `required` without its property; the rule is valid JSON Schema.
const validate = new Ajv2020({
  allErrors: true,
  strictRequired: false,
}).compile(schema);

const report = checkContent({ cwd: path.join(toolDir, "fixtures", "content") });

// Every document of the fixture content, so a document that fails to build fails its row.
it.each(
  report.documents.flatMap(({ slug }) =>
    (["full", "student"] as const).map((form) => ({ slug, form })),
  ),
)("the $form IR of $slug validates against ir.v1.json", ({ slug, form }) => {
  const ir = report.irs.find((candidate) => candidate.slug === slug);
  expect(ir).toBeDefined();
  const written = ir && (form === "full" ? ir : studentIr(ir));
  // Through JSON, as Typst and every other reader receive it.
  validate(JSON.parse(JSON.stringify(written)));
  expect(validate.errors ?? []).toEqual([]);
  // The schema cannot tie a problem's optional `printed` to the document form: it is there exactly when the problem
  // has a header, so not in a document written with `items`.
  for (const problem of written?.problems ?? [])
    expect("printed" in problem).toBe(!written?.meta.shorthand);
});

// A formula with gaps reaches a student variant only as tex_blank and the gaps' widths (slice B2): a student IR whose
// formula holds an answer, or a \gap the normaliser did not resolve, must fail. A line break before the letters "gap"
// is no command, for the schema as for the normaliser: such a formula passes.
it.each([
  {
    valid: false,
    formula: { type: "math", tex: String.raw`U = \gapanswer{-L \cdot \dot I}` },
  },
  {
    valid: false,
    formula: { type: "math", tex: String.raw`U = \gap[30mm]{-L \cdot \dot I}` },
  },
  {
    valid: false,
    formula: {
      type: "math_display",
      tex_blank: String.raw`U = \gapslot{1}`,
      gaps: [{ width: "m", answer: String.raw`-L \cdot \dot I` }],
    },
  },
  {
    valid: true,
    formula: {
      type: "math_display",
      tex: String.raw`\begin{aligned} a &= 1 \\gap &= 2 \end{aligned}`,
    },
  },
])(
  "a student IR with $formula.type $formula.tex: valid $valid",
  ({ valid, formula }) => {
    const ir = report.irs.find((candidate) => candidate.slug === "pendulum");
    expect(ir).toBeDefined();
    const student = JSON.parse(JSON.stringify(ir && studentIr(ir))) as {
      problems: {
        items: { type: string; content?: { children: unknown[] } }[];
      }[];
    };
    const block =
      formula.type === "math"
        ? { type: "paragraph", children: [formula] }
        : formula;
    student.problems[0]?.items
      .find((entry) => entry.type === "text")
      ?.content?.children.push(block);
    expect(validate(student)).toBe(valid);
  },
);

// Slice B2, _Tests_ "ownership rows": a gap belongs to the nearest preceding part of its problem in document order,
// or to the problem before its first part (spec: _Gaps_, "Ownership"). Each gap of coil, written from the fixture by
// hand: before the first part, in prompts (text and math, inline and display), in a field label, and in a text item
// after a part. Slice B5: in sketches, a part beside a side block's figure owns the gaps in its prompt, with the
// figure on the right and on the left, and the last of them the gap in a text item after the block (the figure's
// caption holds none: lint-gap-in-side-caption.yaml).
it.each([
  ["self-induction", "coil"],
  [String.raw`-L \cdot \dot I`, "law"],
  ["against", "law"],
  ["henry", "unit"],
  [String.raw`\mathrm{V} \cdot \mathrm{s}`, "unit"],
  ["500 mH", "unit"],
  [String.raw`10\unit{V}`, "voltage"],
  ["2", "store"],
  ["in its magnetic field", "store"],
  ["in its electric field", "store"],
  ["up and down", "motion", "sketches"],
  ["highest point", "motion", "sketches"],
  ["brightest", "bands", "sketches"],
  // In a cell of the part's own table (docs/specs/tables.md).
  ["20", "compare", "walk"],
])("the gap %j belongs to %s", (answer, owner, slug = "coil") => {
  const ir = report.irs.find((candidate) => candidate.slug === slug);
  expect(ir).toBeDefined();
  const gaps = ir === undefined ? [] : [...gapsOf(ir)];
  expect(
    gaps.filter((gap) => gap.answer === answer).map((gap) => gap.owner),
  ).toEqual([owner]);
});

type Reference = Extract<InlineNode, { type: "ref" }>;

/** Every reference in `value` (any part of an IR, in either form), in document order. */
const referencesIn = (value: unknown): Reference[] => {
  if (Array.isArray(value)) return value.flatMap(referencesIn);
  if (typeof value !== "object" || value === null) return [];
  if ("type" in value && value.type === "ref") return [value as Reference];
  return Object.values(value).flatMap(referencesIn);
};

/** The printed forms of every node with the id `id` in `value` (any part of an IR, in either form). */
const targetForms = (value: unknown, id: string): object[] => {
  if (Array.isArray(value))
    return value.flatMap((entry) => targetForms(entry, id));
  if (typeof value !== "object" || value === null) return [];
  const own =
    "id" in value && value.id === id
      ? [
          {
            printed: "printed" in value ? value.printed : undefined,
            printed_label:
              "printed_label" in value ? value.printed_label : undefined,
          },
        ]
      : [];
  return [
    ...own,
    ...Object.values(value).flatMap((entry) => targetForms(entry, id)),
  ];
};

// Slice B3, _Tests_ "reference rows" (spec: _Ids and references_): each kind of target and its printed form, written
// from the fixtures by hand - a problem, parts in a document with problems (also one further down) and in one written
// with items, figures (Figure 3 in slit counts the figure without an id before it across problems, not the one in a
// solution), tables (slice B4: "Table 3" in stretch counts across problems and not the table in a solution), and (slice
// B5) the figures of sketches, numbered in document order across a figure, a row (left to right) and side blocks, and a
// part beside a side block's figure, labelled in the problem's sequence. Every reference to the target prints the same
// in the full IR and in the student form, which keeps the references of everything it keeps, and the target itself
// carries that form as its printed, which its header, caption or key line prints, and a part also the label beside its
// prompt (printed_label). Ids that name nothing (also main) and the id of a note have negative fixtures
// (lint-unknown-reference.yaml, lint-reference-main.yaml, lint-reference-note.yaml). That the PDF of every variant
// prints these forms follows from the tree-equals-PDF rows, which read each reference's printed form from the IR.
it.each([
  ["line", "slope", "problem", "Problem\u00a01"],
  ["lever", "balance", "problem", "Problem\u00a01"],
  ["lever", "moment", "part", "1\u00a0a)", "a)"],
  ["lever", "shift", "part", "2\u00a0a)", "a)"],
  ["pendulum", "period", "part", "a)", "a)"],
  ["slit", "slit-sketch", "figure", "Figure\u00a01"],
  ["slit", "narrow-slit", "figure", "Figure\u00a03"],
  ["stretch", "loads", "table", "Table\u00a01"],
  ["stretch", "missing", "table", "Table\u00a03"],
  ["sketches", "pendulum-sketch", "figure", "Figure\u00a01"],
  ["sketches", "slit-sketch", "figure", "Figure\u00a02"],
  ["sketches", "plain-graph", "figure", "Figure\u00a04"],
  ["sketches", "spring-beside", "figure", "Figure\u00a05"],
  ["sketches", "bands-photo", "figure", "Figure\u00a06"],
  ["sketches", "motion", "part", "2\u00a0a)", "a)"],
  ["slopes", "graph", "figure", "Abbildung\u00a01"],
])(
  "in %s, [@%s] is a %s printed %j",
  (slug, target, kind, printed, label?: string) => {
    const ir = report.irs.find((candidate) => candidate.slug === slug);
    expect(ir).toBeDefined();
    for (const form of ir === undefined ? [] : [ir, studentIr(ir)]) {
      const found = referencesIn(form).filter(
        (reference) => reference.target === target,
      );
      expect(found.length).toBeGreaterThan(0);
      expect(
        new Set(
          found.map((reference) => `${reference.kind} ${reference.printed}`),
        ),
      ).toEqual(new Set([`${kind} ${printed}`]));
      expect(targetForms(form, target)).toEqual([
        { printed, printed_label: label },
      ]);
    }
  },
);

/** The number of every table in `value` (any part of an IR, in either form), in document order; none for no number. */
const tableNumbers = (value: unknown): (number | undefined)[] => {
  if (Array.isArray(value)) return value.flatMap(tableNumbers);
  if (typeof value !== "object" || value === null) return [];
  if ("type" in value && value.type === "table") {
    return ["number" in value ? (value.number as number) : undefined];
  }
  return Object.values(value).flatMap(tableNumbers);
};

// docs/specs/matching.md, M-02: the letters of match, written from its pages by hand. A sheet that is already printed
// keeps its order, so these may not change; without its seed, the first part would read A, B, C, D.
it.each([
  ["terms", "A 2, C -6, D 3, B 4"],
  [
    "descriptions",
    String.raw`A y=\frac{1}{2}x, E y=-x+1\mathord{,}5, B y=3, C y=x-1, D y=-3x`,
  ],
])("in match, %s has the letters %s", (id, expected) => {
  const part = report.irs
    .find((candidate) => candidate.slug === "match")
    ?.problems[0]?.items.find((item) => item.type === "part" && item.id === id);
  const field = part?.type === "part" ? part.work[0] : undefined;
  const letters = field?.type === "matching" ? field.prompts : [];
  const candidates = field?.type === "matching" ? field.candidates : [];
  expect(
    letters
      .map(({ match }) => {
        const text = candidates.find(({ label }) => label === match)?.text;
        const [node] = text?.children ?? [];
        return `${match} ${node?.type === "math" ? node.tex.replaceAll(" ", "") : ""}`;
      })
      .join(", "),
  ).toBe(expected);
});

// Slice B4 (spec: _Ids and references_): tables are numbered in document order across the document, the number each
// caption prints; the table in a part's solution has none, and the student form, which has no solutions, keeps the
// numbers of the others. Written from stretch by hand.
it("in stretch, the tables are numbered 1, 2, 3, the one in a solution not at all", () => {
  const ir = report.irs.find((candidate) => candidate.slug === "stretch");
  expect(ir).toBeDefined();
  expect(tableNumbers(ir)).toEqual([1, undefined, 2, 3]);
  expect(tableNumbers(ir && studentIr(ir))).toEqual([1, 2, 3]);
});
