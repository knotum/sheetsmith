/**
 * Spec, slice A4: every fixture IR validates against `schema/ir.v1.json`; from slice A5 on, so does its student form,
 * which `write` and `compact` receive (E-07). The file is read as committed and checked with a JSON Schema validator
 * of its own (Ajv), not with the zod schema it was generated from, so a generation that loses a rule fails here;
 * `just verify` checks that the file is current. The student form's objects are closed and its math refuses `\gap`,
 * so a student IR that held a solution, a result or a gap's answer, in text or in a formula, fails too.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { expect, it } from "vitest";

import { checkContent } from "../src/check.ts";
import { studentIr } from "../src/ir/student.ts";
import { toolDir } from "../src/paths.ts";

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
});

// Until slice B2 blanks math gaps (`tex_blank`), a formula with `\gap` holds its answer: no student form may carry it.
it.each([
  { type: "math", tex: "U = \\gap{-L \\cdot \\dot I}" },
  { type: "math_display", tex: "U = \\gap[30mm]{-L \\cdot \\dot I}" },
])("a student IR with \\gap in $type fails ir.v1.json", (formula) => {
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
  expect(validate(student)).toBe(false);
});
