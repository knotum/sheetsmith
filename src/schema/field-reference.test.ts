/** The field reference stops at a schema it would describe incompletely (docs/specs/field-reference.md, F-04, F-06). */
import { expect, test } from "vitest";
import { z } from "zod";

import { configSchema } from "../config/schema.ts";
import { documentSchema } from "./document.ts";
import { fieldReference } from "./field-reference.ts";

const json = (schema: z.ZodType) => z.toJSONSchema(schema, { io: "input" });

/** The reference with one more document key, `extra`. */
function withExtra(extra: z.ZodType): string {
  const document = json(documentSchema);
  return fieldReference(
    json(configSchema) as object,
    {
      ...document,
      properties: { ...document.properties, extra: json(extra) },
    } as object,
  );
}

test.each([
  [
    "keys without a description",
    z.strictObject({ head: z.string(), rows: z.int().optional() }),
    '"head" has no description',
  ],
  [
    "keys of different types without a description",
    z.strictObject({ a: z.string().optional(), b: z.int().optional() }),
    '"a" has no description',
  ],
  ["a tuple", z.tuple([z.string(), z.int()]), "`prefixItems`"],
  ["multipleOf", z.number().multipleOf(5), "`multipleOf`"],
  ["exclusiveMaximum", z.number().lt(5), "`exclusiveMaximum`"],
  ["maxLength inside a list", z.array(z.string().max(5)), "`maxLength`"],
  [
    "two kinds of map under one key",
    z.union([
      z.strictObject({ a: z.string().describe("A.") }),
      z.strictObject({ b: z.string().describe("B.") }),
    ]),
    "several kinds of map",
  ],
])("stops at %s", (_, extra, message) => {
  expect(() => withExtra(extra.describe("Extra."))).toThrow(message);
});

test("stops at a key without a description", () => {
  expect(() => withExtra(z.string())).toThrow('"extra" has no description');
});

test("names the list last in a union, and a string that may be empty", () => {
  const extra = z.union([z.array(z.string()), z.string().min(1)]);
  expect(withExtra(extra.describe("Extra."))).toContain(
    "| `extra` | optional | string or list of string (may be empty) | Extra. |",
  );
});
