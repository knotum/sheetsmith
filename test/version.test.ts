/**
 * Contract (docs/testing.md): the guide a new author follows pins the version of the tool that it ships with. The
 * release pull request moves the marked example with the version, and this test fails when the marker is gone.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { toolVersion } from "../src/version.ts";

it("the first worksheet guide pins the tool version", () => {
  const guide = readFileSync(
    path.join(toolDir, "docs", "public", "index.md"),
    "utf8",
  );
  const marked =
    /<!-- x-release-please-start-version -->\n([^]*?)<!-- x-release-please-end -->/.exec(
      guide,
    )?.[1];

  expect(
    marked?.split("\n").filter((line) => line.startsWith("tool:")),
  ).toEqual([`tool: ${toolVersion}`]);
});
