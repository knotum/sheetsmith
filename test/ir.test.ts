/**
 * Spec, slice A4: every fixture IR validates against `schema/ir.v1.json`. The file is read as committed and checked
 * with a JSON Schema validator of its own (Ajv), not with the zod schema it was generated from, so a generation
 * that loses a rule fails here; `just verify` checks that the file is current.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { expect, it } from "vitest";

import { checkContent } from "../src/check.ts";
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
it.each(report.documents.map(({ slug }) => slug))(
  "the IR of %s validates against ir.v1.json",
  (slug) => {
    const ir = report.irs.find((candidate) => candidate.slug === slug);
    expect(ir).toBeDefined();
    // Through JSON, as Typst and every other reader receive it.
    validate(JSON.parse(JSON.stringify(ir)));
    expect(validate.errors ?? []).toEqual([]);
  },
);
