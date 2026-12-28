/**
 * Loads `sheetsmith.config.yaml` from a content root: YAML with positions and lint, the config schema, and the tool
 * pin. `tool` is the single source of the version a content repository runs with, so any other version refuses it
 * (`config/tool-version`) instead of building with behaviour the repository was never checked against.
 */
import path from "node:path";
import { isScalar } from "yaml";

import { byLocation, type Diagnostic } from "../errors.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { toolVersion } from "../version.ts";
import { loadYamlFile } from "../yaml/load.ts";
import { configSchema, type Config } from "./schema.ts";

/** The config file's name; the directory that holds it is the content root. */
export const CONFIG_FILE = "sheetsmith.config.yaml";

/** Loads and validates the config of the content root `root`. */
export function loadConfig(root: string): Validated<Config> {
  const loaded = loadYamlFile(path.join(root, CONFIG_FILE));
  if (!loaded.ok) return loaded;
  const { yaml } = loaded;
  const validated = validate(configSchema, yaml, "config");

  // The pin is compared even when other keys are wrong, as long as `tool` itself is a version.
  const tool = yaml.document.get("tool", true);
  const pinned = configSchema.shape.tool.safeParse(
    isScalar(tool) ? tool.value : undefined,
  );
  if (!pinned.success || pinned.data === toolVersion) return validated;

  const mismatch: Diagnostic = {
    code: "config/tool-version",
    message: `this content repository pins sheetsmith ${pinned.data}, but this is sheetsmith ${toolVersion}`,
    hint: `If you updated Sheetsmith, change this line to "tool: ${toolVersion}". Then check and build every worksheet again and look at the pages. Otherwise use sheetsmith ${pinned.data}.`,
    location: yaml.locate(isScalar(tool) ? (tool.range?.[0] ?? 0) : 0),
  };
  return {
    ok: false,
    diagnostics: [
      ...(validated.ok ? [] : validated.diagnostics),
      mismatch,
    ].sort(byLocation),
  };
}
