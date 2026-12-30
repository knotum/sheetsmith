/**
 * Loads `sheetsmith.config.yaml` from a content root: YAML with positions and lint, the config schema, and the tool
 * pin. `tool` is the single source of the version a content repository runs with, so any other version refuses it
 * (`config/tool-version`) instead of building with behaviour the repository was never checked against.
 */
import path from "node:path";
import { isScalar, type Scalar } from "yaml";

import {
  byLocation,
  SheetsmithError,
  type Diagnostic,
  type SourceLocation,
} from "../errors.ts";
import { validate, type Validated } from "../schema/validate.ts";
import { compareVersions, toolVersion } from "../version.ts";
import {
  loadYaml,
  loadYamlFile,
  readYamlSource,
  type YamlFile,
} from "../yaml/load.ts";
import { sourceOffset } from "../yaml/scalar.ts";
import { configSchema, type Config } from "./schema.ts";

/** The config file's name; the directory that holds it is the content root. */
export const CONFIG_FILE = "sheetsmith.config.yaml";

/** The version that `tool` names, and its place. */
export interface PinnedVersion {
  readonly version: string;
  readonly location: SourceLocation;
}

/** The pin of a linted file, with what it takes to replace the version. */
export interface Pin extends PinnedVersion {
  /** Start of the version within the original text, after any quotes or block header. */
  readonly offset: number;
}

/**
 * If the content root `root` pins a different version, return it before applying this version's lint or schema.
 * Undefined if the file is unreadable, its syntax is wrong or `tool` is not a version.
 */
export function otherPin(root: string): PinnedVersion | undefined {
  const loaded = loadYamlFile(path.join(root, CONFIG_FILE), { lint: false });
  return loaded.ok ? otherPinIn(loaded.yaml) : undefined;
}

function otherPinIn(yaml: YamlFile): PinnedVersion | undefined {
  const tool = toolScalar(yaml);
  if (tool === undefined || tool.value === toolVersion) return undefined;
  return pinnedVersion(tool, yaml);
}

/** The pin of a linted file, also if its other keys are wrong. */
export function pinIn(yaml: YamlFile): Pin | undefined {
  const tool = toolScalar(yaml);
  if (tool === undefined) return undefined;
  return {
    ...pinnedVersion(tool, yaml),
    offset: sourceOffset(tool, yaml.source, 0),
  };
}

/** The value of `tool` if it is a version. An empty file, a scalar and a list have no such key. */
function toolScalar(yaml: YamlFile): Scalar<string> | undefined {
  const tool = yaml.document.get("tool", true);
  return isScalar<string>(tool) &&
    configSchema.shape.tool.safeParse(tool.value).success
    ? tool
    : undefined;
}

const pinnedVersion = (
  tool: Scalar<string>,
  yaml: YamlFile,
): PinnedVersion => ({
  version: tool.value,
  location: yaml.locate(tool.range?.[0] ?? 0),
});

/**
 * Loads and validates the config of the content root `root`.
 * @throws {SheetsmithError} `config/tool-version` for a changed pin after version selection
 */
export function loadConfig(
  root: string,
  { versionSelected = false } = {},
): Validated<Config> {
  const file = path.join(root, CONFIG_FILE);
  const read = readYamlSource(file);
  if (!read.ok) return read;
  const loaded = loadYaml(file, read.source);
  if (versionSelected) {
    // A changed pin is still readable when the new config breaks this version's lint. Never reread the file.
    const parsed = loaded.ok
      ? loaded
      : loadYaml(file, read.source, { lint: false });
    const pin = parsed.ok ? otherPinIn(parsed.yaml) : undefined;
    if (pin !== undefined) {
      throw new SheetsmithError(
        "config/tool-version",
        `this content repository now pins sheetsmith ${pin.version}, but this command started with sheetsmith ${toolVersion}`,
        `Run the command again to use sheetsmith ${pin.version}. Stop a running watch with Ctrl-C first.`,
        pin.location,
      );
    }
  }
  if (!loaded.ok) return loaded;
  const validated = validate(configSchema, loaded.yaml, "config");

  // The pin is compared even when other keys are wrong, as long as `tool` itself is a version.
  const pin = pinIn(loaded.yaml);
  if (pin === undefined || pin.version === toolVersion) return validated;

  const mismatch: Diagnostic = {
    code: "config/tool-version",
    message: `this content repository pins sheetsmith ${pin.version}, but this is sheetsmith ${toolVersion}`,
    hint:
      compareVersions(pin.version, toolVersion) < 0
        ? `Run this project with sheetsmith ${pin.version}. To move it to ${toolVersion}, run sheetsmith upgrade in its folder, then check and rebuild the worksheets.`
        : `Run this project with sheetsmith ${pin.version}. Keep its tool pin and use that version of Sheetsmith.`,
    location: pin.location,
  };
  return {
    ok: false,
    diagnostics: [
      ...(validated.ok ? [] : validated.diagnostics),
      mismatch,
    ].sort(byLocation),
  };
}
