/**
 * Contract (docs/specs/build-report.md): `build --format json` names exactly the files its own run wrote, also when a
 * variant is over budget and when Typst is killed halfway, and `handout` then creates nothing. Typst is the pinned one;
 * only its death is simulated.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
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

it("an output that cannot be replaced leaves other variants in the report", async () => {
  const blocked = path.join(scratch, "sheets/build/rope/rope.pdf");
  mkdirSync(blocked, { recursive: true });
  const runBoth = await run(
    "rope",
    "--format",
    "json",
    "--variant",
    "write",
    "--variant",
    "compact",
  );
  expect(runBoth).toMatchObject({
    code: 1,
    json: {
      documents: [
        {
          variants: [
            { pdf: null },
            { pdf: "sheets/build/rope/rope-compact.pdf" },
          ],
        },
      ],
      errors: [{ code: "build/output-names" }],
    },
  });
  expect(existsSync(blocked)).toBe(true);
});

it("a blocked shared theme leaves the occupant intact and reports no fresh PDF", async () => {
  const args = ["rope", "--format", "json", "--variant", "write"];
  expect((await run(...args)).code).toBe(0);
  const tokens = path.join(scratch, "sheets/build/.sheetsmith/theme.json");
  rmSync(tokens);
  mkdirSync(tokens);
  const file = path.join(tokens, "keep");
  writeFileSync(file, "old");
  expect(await run(...args)).toMatchObject({
    code: 1,
    json: {
      documents: [{ variants: [{ pdf: null }] }],
      errors: [{ code: "build/output-names" }],
    },
  });
  expect(printed).toContain("theme.json");
  expect(readFileSync(file, "utf8")).toBe("old");
});

it("a partial build retires renamed outputs even when student and teacher names trade places", async () => {
  const dir = path.join(scratch, "sheets/build/rope");
  const config = path.join(scratch, "sheets/sheetsmith.config.yaml");
  const source = readFileSync(config, "utf8");
  const built = () =>
    readdirSync(dir)
      .filter((name) => /\.(?:png|pdf)$/.test(name))
      .sort();
  const args = ["rope", "--format", "json"];
  expect((await run(...args, "--png")).code).toBe(0);
  expect(built()).toContain("rope-solution.pdf");
  const key = built().filter((name) => name.startsWith("rope-key"));
  expect(key).toContain("rope-key.pdf");
  writeFileSync(path.join(dir, "rope-notes.pdf"), "keep");
  writeFileSync(
    config,
    `${source}\nsuffixes: { write: -solution, solution: '', compact: .short }\n`,
  );
  expect((await run(...args, "--variant", "compact")).code).toBe(0);
  expect(built()).toEqual([...key, "rope-notes.pdf", "rope.short.pdf"]);
  expect((await run(...args, "--variant", "write")).code).toBe(0);
  expect(built()).toContain("rope-solution.pdf");
});

/** What `build --png` leaves of ramp's write, which has two pages, with a budget of one. */
const overflowPages = [1, 2].map(
  (page) => `sheets/build/ramp/overflow/write/page-${page}.png`,
);

// docs/specs/build-report.md, R-08: the pages come from the student IR, show nothing but a page count that failed alone,
// and do not outlive their build.
it("overflow pages: for a page budget alone, gone after any other result", async () => {
  const file = path.join(
    scratch,
    "sheets/documents/physics/ramp/document.yaml",
  );
  const source = readFileSync(file, "utf8").replace(
    "unit: Mechanics",
    "max_pages: { write: 1 }",
  );
  const shown = () =>
    overflowPages.filter((page) => existsSync(path.join(scratch, page)));
  const png = ["ramp", "--png", "--format", "json", "--variant", "write"];
  const overBudget = async () => {
    writeFileSync(file, source);
    expect(await run(...png)).toMatchObject({
      code: 1,
      json: { errors: [{ code: "layout/page-budget" }] },
    });
    expect(printed).toMatch(/page-2\.png .* about [\d.]+ mm too tall/);
    expect(shown()).toEqual(overflowPages);
  };
  const errors = async (text: string, ...args: string[]) => {
    writeFileSync(file, text);
    const { json } = await run(...args);
    expect(shown()).toEqual([]);
    expect(JSON.stringify(json)).not.toContain("overflow/");
    return (json as { errors: { code: string }[] }).errors.map(
      ({ code }) => code,
    );
  };

  await overBudget();
  expect(await errors(source.replace("write: 1", "write: 2"), ...png)).toEqual(
    [],
  );
  await overBudget();
  expect(await errors(source.replace("write: 1", "write: 0"), ...png)).toEqual([
    "schema/wrong-type",
  ]);
  await overBudget();
  const wide = source.replace("Mark where", "{{Mark | width=300mm}} where");
  expect(await errors(wide, ...png)).toEqual([
    "layout/oversize",
    "layout/page-budget",
  ]);
  expect(printed).not.toContain("mm too tall");
  // Another variant's build, and Typst's death on the pages themselves.
  await overBudget();
  expect(
    await errors(source, "ramp", "--variant", "key", "--format", "json"),
  ).toEqual([]);
  killed.args = ["ir=/build/ramp/ir.student.json", "mode=write", "--pages"];
  expect(await errors(source, ...png)).toEqual([
    "layout/page-budget",
    "runner/exec",
  ]);
  killed.args = [];

  // A handout fails as before, and neither writes nor keeps such pages.
  await overBudget();
  printed = "";
  expect(await handout(["ramp", "--root", "sheets"], scratch)).toBe(1);
  expect(shown()).toEqual([]);
  expect(existsSync(path.join(scratch, "sheets/handout"))).toBe(false);
});

// docs/specs/build-report.md, R-10: a box shorter by the hinted height fits, one 0.15 mm higher does not; no number
// where shortening is not what helps, or not by a height that can be told.
it.each([
  { paper: "a4", tokens: {}, grid: "5mm" },
  {
    paper: "letter",
    tokens: { page: { margin: { bottom: "31mm" } }, field: { grid: "4mm" } },
    grid: "4mm",
  },
])("the fit hint on $paper", async ({ paper, tokens, grid }) => {
  const sheets = path.join(scratch, "sheets");
  const config = path.join(sheets, "sheetsmith.config.yaml");
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace("theme: default", "theme: ./own"),
  );
  mkdirSync(path.join(sheets, "own"));
  writeFileSync(
    path.join(sheets, "own/tokens.json"),
    JSON.stringify({ extends: "default", ...tokens }),
  );
  const file = path.join(sheets, "documents/physics/rope/document.yaml");
  const hints = async (items: string, max = 1, ...variants: string[]) => {
    writeFileSync(
      file,
      `schema: 1\nkind: worksheet\ntitle: Fit\nsubject: physics\nlevel: { from: 8 }\ntopic: T\nmax_pages: { write: ${max}, compact: ${max}, key: ${max} }\nitems:\n${items}`,
    );
    const chosen = ["write", ...variants].flatMap((name) => [
      "--variant",
      name,
    ]);
    const args = ["rope", "--paper", paper, "--format", "json", ...chosen];
    const { errors } = (await run(...args)).json as {
      errors: { code: string; hint: string }[];
    };
    expect(errors.filter(({ code }) => code !== "layout/page-budget")).toEqual(
      [],
    );
    return errors.map(({ hint }) => hint);
  };
  const part = (id: string, work: string) =>
    `- part: { id: ${id}, prompt: Explain it., work: ${work}, solution: So., result: Yes }\n`;
  const text = "- text: A last line without a marker.\n";
  const stop = "- break: []\n";

  const tall = (box: number) =>
    part("a", `{ box: ${box.toFixed(2)}mm }`) +
    part("b", "{ squares: 60mm }") +
    text;
  const filled = (box: number) =>
    part("a", `[{ box: ${box.toFixed(2)}mm }, { dots: fill }]`);
  for (const sheet of [tall, filled]) {
    const [hint = ""] = await hints(sheet(210));
    expect(hint).toContain(`in steps of ${grid}`);
    expect(hint.includes("least height")).toBe(sheet === filled);
    const fits = 210 - Number(/about ([\d.]+) mm/.exec(hint)?.[1]);
    expect(await hints(sheet(fits))).toEqual([]);
    expect(await hints(sheet(fits + 0.15))).toHaveLength(1);
  }

  const small = part("b", "{ box: 20mm }");
  const forced = [
    ...(await hints(tall(20) + stop + small.replace("b", "c"), 1, "key")),
    ...(await hints(filled(20) + small)),
  ];
  expect(forced).toHaveLength(3);
  for (const hint of forced) expect(hint).toMatch(/^Shortening alone/);
  const unsure = [
    ...(await hints(tall(210) + stop)),
    ...(await hints(tall(600), 2)),
  ];
  expect(unsure).toHaveLength(2);
  for (const hint of unsure) expect(hint).toMatch(/^Shorten the content or/);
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
            { ...variant("write", null, 2, 0, 1), overflow: overflowPages },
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
    readdirSync(path.join(scratch, "sheets", "build", slug), {
      recursive: true,
      encoding: "utf8",
    })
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
