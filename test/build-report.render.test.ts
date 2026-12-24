/**
 * Contract (docs/specs/build-report.md): `build --format json` names exactly the files its own run wrote, also when a
 * variant is over budget and when Typst is killed halfway, and `handout` then creates nothing. Typst is the pinned one;
 * only its death is simulated.
 */
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { build } from "../src/cli/build.ts";
import { handout } from "../src/cli/handout.ts";
import { toolDir } from "../src/paths.ts";
import { RunnerError } from "../src/render/toolchain.ts";

/** A Typst run whose arguments hold all of these is killed after it wrote its files. */
const killed = vi.hoisted((): { args: string[] } => ({ args: [] }));
vi.mock("../src/render/typst.ts", async (original) => {
  const real = await original<typeof import("../src/render/typst.ts")>();
  const runTypst: typeof real.runTypst = async (args, options) => {
    const result = await real.runTypst(args, options);
    const { args: marks } = killed;
    if (marks.length > 0 && marks.every((mark) => args.includes(mark))) {
      throw new RunnerError("runner/exec", "stopped by a signal", "Again.");
    }
    return result;
  };
  return { ...real, runTypst };
});

let scratch: string;
let printed: string;
beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "sheetsmith-report-"));
  const documents = path.join("documents", "physics");
  for (const part of ["sheetsmith.config.yaml", "ramp", "rope"]) {
    const from = part.endsWith(".yaml") ? part : path.join(documents, part);
    cpSync(
      path.join(toolDir, "fixtures", "content", from),
      path.join(scratch, "sheets", from),
      { recursive: true },
    );
  }
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    printed += String(text);
    return true;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(scratch, { recursive: true, force: true });
});

const run = async (...args: string[]) => {
  printed = "";
  const code = await build(["--root", "sheets", ...args], scratch);
  return { code, json: JSON.parse(printed) as unknown };
};
const variant = (
  name: string,
  file: string | null,
  pages: number,
  pngs: number,
  max: number | null = null,
) => ({
  variant: name,
  pages,
  max,
  pdf: file && `sheets/build/${file}.pdf`,
  pngs: Array.from(
    { length: pngs },
    (_, index) => `sheets/build/${file ?? ""}-${index + 1}.png`,
  ),
});

it("the JSON names the files of its own run, of a build that Typst's death ends too", async () => {
  const ramp = "sheets/documents/physics/ramp/document.yaml";
  const source = readFileSync(path.join(scratch, ramp), "utf8");
  writeFileSync(
    path.join(scratch, ramp),
    source.replace("unit: Mechanics", "max_pages: { write: 1, compact: 1 }"),
  );
  // The review pages of rope's solution, whose PDF is written by then.
  killed.args = ["ir=/build/rope/ir.json", "mode=solution", "png"];
  const chosen = ["write", "compact", "solution"].flatMap((name) => [
    "--variant",
    name,
  ]);
  const options = ["--paper", "letter", ...chosen];
  const partial = await run("--png", "--format", "json", ...options);
  expect(partial).toEqual({
    code: 1,
    json: {
      root: "sheets",
      paper: "letter",
      documents: [
        {
          slug: "ramp",
          subject: "physics",
          file: ramp,
          variants: [
            variant("write", null, 2, 0, 1),
            variant("compact", "ramp/ramp-compact", 1, 1, 1),
            variant("solution", "ramp/ramp-solution", 2, 2),
          ],
        },
        {
          slug: "rope",
          subject: "physics",
          file: "sheets/documents/physics/rope/document.yaml",
          variants: [
            variant("write", "rope/rope", 1, 1),
            variant("compact", "rope/rope-compact", 1, 1),
            variant("solution", null, 1, 0),
          ],
        },
      ],
      errors: [
        expect.objectContaining({
          file: ramp,
          line: 8,
          column: 21,
          code: "layout/page-budget",
          hint: expect.stringMatching(/\S/) as string,
        }),
        {
          file: null,
          line: null,
          column: null,
          code: "runner/exec",
          message: "stopped by a signal",
          hint: "Again.",
        },
      ],
      notes: [],
    },
  });
  const written = JSON.stringify(partial.json).match(/sheets\/build\/[^"]+/g);
  const onDisk = ["ramp", "rope"].flatMap((slug) =>
    readdirSync(path.join(scratch, "sheets", "build", slug))
      .filter((file) => /\.(?:pdf|png)$/.test(file))
      .map((file) => `sheets/build/${slug}/${file}`),
  );
  expect(onDisk.sort()).toEqual(written?.sort());

  // Text mode still ends with the runner's error alone, which main.ts prints on stderr.
  printed = "";
  killed.args = ["ir=/build/rope/ir.json", "mode=solution"];
  await expect(
    build(["--root", "sheets", ...options], scratch),
  ).rejects.toMatchObject({ code: "runner/exec" });
  expect(printed).toBe("");

  // A later run names its own file only, though the first run's compact copy is still there.
  killed.args = [];
  expect(
    await run("rope", "--variant", "write", "--format", "json"),
  ).toMatchObject({
    code: 0,
    json: {
      paper: "a4",
      documents: [{ variants: [variant("write", "rope/rope", 1, 0)] }],
      errors: [],
    },
  });
  expect(
    existsSync(path.join(scratch, "sheets/build/rope/rope-compact.pdf")),
  ).toBe(true);

  // A handout whose second variant is killed holds back the first one too.
  printed = "";
  killed.args = ["ir=/build/rope/ir.student.json", "mode=compact"];
  const students = ["--variant", "write", "--variant", "compact"];
  expect(
    await handout(
      ["rope", "--root", "sheets", "--format", "json", ...students],
      scratch,
    ),
  ).toBe(1);
  expect(JSON.parse(printed)).toMatchObject({
    handout: null,
    files: [],
    errors: [{ code: "runner/exec" }],
  });
  expect(existsSync(path.join(scratch, "sheets/build/rope/rope.pdf"))).toBe(
    true,
  );
  expect(existsSync(path.join(scratch, "sheets/handout"))).toBe(false);
});
