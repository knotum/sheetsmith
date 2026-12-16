/**
 * Generates the JSON Schemas in `schema/` from the zod schemas, so the editor completion of content files and the
 * validation in `sheetsmith check` have one source. The files are committed (content files point at them with
 * `# yaml-language-server: $schema=…`).
 *
 * `pnpm schema` writes them; `pnpm schema:check` (part of `just verify`) fails when a committed file differs from
 * what the zod schemas generate.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { configSchema } from "../config/schema.ts";
import { irFileSchema } from "../ir/schema.ts";
import { toolDir } from "../paths.ts";
import { documentSchema } from "./document.ts";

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
};

const schemaDir = path.join(toolDir, "schema");

/** The text of every generated file. */
export function generateSchemas(): Map<string, string> {
  return new Map(
    Object.entries(SCHEMAS).map(([name, { schema, io }]) => [
      name,
      `${JSON.stringify(
        z.toJSONSchema(schema, { target: "draft-2020-12", io }),
        null,
        2,
      )}\n`,
    ]),
  );
}

/** Writes the files, or with `check` lists the stale ones. @returns the process exit code */
function run(check: boolean): number {
  const stale: string[] = [];
  for (const [name, text] of generateSchemas()) {
    const file = path.join(schemaDir, name);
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
    if (committed !== text) stale.push(path.relative(toolDir, file));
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
