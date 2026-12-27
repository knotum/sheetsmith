/**
 * The release pull request moves the marked examples with the tool version. A stale pin in either example
 * makes a copied config fail before the first build.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { toolVersion } from "../src/version.ts";

it.each(["public/index.md", "specs/core.md"])(
  "%s pins the tool version",
  (file) => {
    const guide = readFileSync(path.join(toolDir, "docs", file), "utf8");
    const marked =
      /<!-- x-release-please-start-version -->\n([^]*?)<!-- x-release-please-end -->/.exec(
        guide,
      )?.[1];

    expect(
      marked?.split("\n").filter((line) => line.startsWith("tool:")),
    ).toEqual([`tool: ${toolVersion}`]);
  },
);
