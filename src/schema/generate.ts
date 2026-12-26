/**
 * Generates the JSON Schemas in `schema/` from the zod schemas, so the editor completion of content files and the
 * validation in `sheetsmith check` have one source. The files are committed (content files point at them with
 * `# yaml-language-server: $schema=…`).
 *
 * `pnpm schema` writes them; `pnpm schema:check` (part of `just verify`) fails when a committed file differs from
 * what the zod schemas generate.
 *
 * A schema that several places hold is written once, under `$defs`, when its zod schema carries a name:
 * `.meta({ id: "part" })`. Every other schema is written where it is used, so the files read top-down. zod's
 * `reused: "ref"` is not used: it extracts every repeated schema under a counter (`__schema12`) that renumbers with
 * any change. Both commands fail on such a name, which zod also writes for a recursive schema without an id, and on
 * one name that two files define differently: a name means one schema in every file.
 *
 * Both commands also cover the field reference for authors, `docs/public/fields.md` (`field-reference.ts`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { configSchema } from "../config/schema.ts";
import { irFileSchema } from "../ir/schema.ts";
import { toolDir } from "../paths.ts";
import { themeFileSchema } from "../theme/schema.ts";
import { documentSchema } from "./document.ts";
import { fieldReference } from "./field-reference.ts";

/**
 * The generated files by name, below `schema/`. `input` describes what an author writes (keys with defaults are
 * optional); `output` what the tool writes (the IR, whose defaults are always applied).
 */
const SCHEMAS: Readonly<
  Record<string, { schema: z.ZodType; io: "input" | "output" }>
> = {
  "config.v1.json": { schema: configSchema, io: "input" },
  "document.v1.json": { schema: documentSchema, io: "input" },
  "ir.v1.json": { schema: irFileSchema, io: "output" },
  "tokens.v1.json": { schema: themeFileSchema, io: "input" },
};

/** The JSON Schema of every generated file, by name. */
function jsonSchemas(): Map<string, Record<string, unknown>> {
  return new Map(
    Object.entries(SCHEMAS).map(([name, { schema, io }]) => [
      name,
      z.toJSONSchema(schema, { target: "draft-2020-12", io }),
    ]),
  );
}

/** The text of every generated file, by its path in the repository. */
function generatedFiles(
  schemas: Map<string, Record<string, unknown>>,
): Map<string, string> {
  return new Map([
    ...[...schemas].map(([name, json]): [string, string] => [
      `schema/${name}`,
      `${JSON.stringify(json, null, 2)}\n`,
    ]),
    [
      "docs/public/fields.md",
      fieldReference(
        schemas.get("config.v1.json") ?? {},
        schemas.get("document.v1.json") ?? {},
      ),
    ],
  ]);
}

/** The definitions that have no name of their own, or whose name two files define differently. */
function definitionProblems(
  schemas: Map<string, Record<string, unknown>>,
): string[] {
  const problems: string[] = [];
  const seen = new Map<string, { file: string; definition: unknown }>();
  for (const [file, json] of schemas) {
    const defs = (json.$defs ?? {}) as Record<string, unknown>;
    for (const [name, definition] of Object.entries(defs)) {
      if (name.startsWith("__schema")) {
        problems.push(
          `${file}: $defs/${name} has a generated name; give its zod schema one with .meta({ id: … }).`,
        );
        continue;
      }
      const first = seen.get(name);
      if (first === undefined) seen.set(name, { file, definition });
      else if (!isDeepStrictEqual(first.definition, definition))
        problems.push(
          `$defs/${name} differs between ${first.file} and ${file}; give the two zod schemas different ids.`,
        );
    }
  }
  return problems;
}

/** Writes the files, or with `check` lists the stale ones. @returns the process exit code */
function run(check: boolean): number {
  const schemas = jsonSchemas();
  const problems = definitionProblems(schemas);
  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    return 1;
  }
  const stale: string[] = [];
  for (const [name, text] of generatedFiles(schemas)) {
    const file = path.join(toolDir, name);
    if (!check) {
      writeFileSync(file, text);
      continue;
    }
    let committed: string | undefined;
    try {
      committed = readFileSync(file, "utf8");
    } catch {
      committed = undefined;
    }
    if (committed !== text) stale.push(name);
  }
  if (stale.length > 0) {
    process.stderr.write(
      `Out of date with the zod schemas: ${stale.join(", ")}. Run \`pnpm schema\` and commit the result.\n`,
    );
    return 1;
  }
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.includes("--check"));
}
