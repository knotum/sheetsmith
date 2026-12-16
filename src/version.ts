/**
 * The tool's own version, read from its `package.json`. A content repository pins exactly this version in its
 * config (`tool:`), so the version has one source: the package manifest that npm installs.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { toolDir } from "./paths.ts";

const manifest = JSON.parse(
  readFileSync(path.join(toolDir, "package.json"), "utf8"),
) as { readonly version: string };

export const toolVersion: string = manifest.version;
