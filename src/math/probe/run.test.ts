/** The check in `just verify` that the support list was probed with the versions in use (docs/testing.md, _Formulas_). */
import { expect, it } from "vitest";

import { versionDrift } from "./run.ts";

const recorded = { katex: "1.0.0", mitex: "1.0.0", typst: "1.0.0" };

it.each(["katex", "mitex", "typst"])(
  "an update of %s needs a new probe",
  (name) => {
    const drift = versionDrift(recorded, { ...recorded, [name]: "1.0.1" });
    expect(drift).toEqual([expect.stringContaining(`${name} is 1.0.1`)]);
  },
);
