/**
 * Contract (docs/specs/install.md, I-02): an archive holds the runtime packages that E-15 names, each with its licence.
 * CI builds archives only for a release, so this finds an update that would stop that build.
 */
import { expect, it } from "vitest";

import { runtimePackages } from "../src/bundle/contents.ts";

it("finds the runtime packages with their licences", () => {
  const names = runtimePackages().map(({ name }) => name);
  const packages = names.flatMap(
    (name) =>
      /^node_modules\/((?:@[^/]+\/)?[^/]+)\/package\.json$/.exec(name)?.[1] ??
      [],
  );

  expect(packages.sort()).toEqual([
    "commander",
    "katex",
    "unpdf",
    "yaml",
    "zod",
  ]);
  expect(names).toEqual(
    expect.arrayContaining([
      ...packages.map((name) => `node_modules/${name}/LICENSE`),
      "node_modules/unpdf/dist/licenses/LICENSE_PDFJS",
    ]),
  );
});
