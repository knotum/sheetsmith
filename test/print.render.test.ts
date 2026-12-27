/**
 * Contract (docs/specs/print.md): the hairline between problems never opens or closes a page (P-01), and a result
 * with formulas has one rule below all of it (P-02). Read from the lines each PDF draws, on A4 and Letter. A heading
 * that cannot stay with its part's first unit fails the build, and one that is parted from it on purpose does not
 * (P-05). A short table stays on one page with its caption (P-07). A problem's source never runs into its title (P-08).
 * The footer prints every credit, name, stamp and page number or fails the build (P-09). A heading, a running
 * header or a key entry without room fails at the relevant field (P-10).
 *
 * The sheet for P-01 and P-02 is pairs of problems, each pair on a new page. The first problem of each pair is one line (7 mm) longer
 * than in the pair before, so its end moves past the foot of the page in steps smaller than the 10 mm above a
 * hairline: in some pair the hairline has no room although the problem has. The build would also fail on Typst's
 * warning if the layout did not settle.
 *
 * Mutation probe: drawing the hairline in the flow, as a block 10 mm below the problem, fails both papers at the
 * line above a header; drawing it whenever the page has room fails both at the line below a problem;
 * setting a result as `par(highlighted(…))` fails both at the result's rule.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, expect, it, vi } from "vitest";

import { toolPaths } from "../src/paths.ts";
import { buildContent } from "../src/render/build.ts";
import type { Tokens } from "../src/theme/schema.ts";
import { toolVersion } from "../src/version.ts";
import { foundForms, horizontalRules, pdfBytes, textRuns } from "./pdf.ts";

const root = mkdtempSync(path.join(tmpdir(), "sheetsmith-print-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const PAIRS = 12;
const problem = (id: string, lines: number, end: string) => `
  - id: ${id}
    items:
      - part:
          id: ${id}-part
          prompt: Find both numbers.
          solution: [${"text: Step., ".repeat(lines)}text: Done.]
          result: $a = 2$, $b = \\frac{1}{2}$${end}`;
const pairs = Array.from(
  { length: PAIRS },
  (_, pair) =>
    problem(`long${pair}`, 22 + pair, "") +
    problem(`short${pair}`, 0, "\n      - break: [solution]"),
);

/** A problem whose part `id` is introduced by a heading and `text`; `rest` ends the part. */
const introduced = (id: string, text: string, rest: string) => `
  - id: ${id}-problem
    items:
      - text: ${text}
      - part: { id: ${id}, prompt: Decide., solution: Done., ${rest} }`;
const statements = (count: number) =>
  `work: { truefalse: [${"{ text: $1 + 1 = 2$, correct: true }, ".repeat(count)}] }`;

// `count` statements and a graph of `graph` mm just fit on a page with their introduction, one row or 5 mm more do not.
it.each([
  { paper: "a4", count: 28, graph: 230 },
  { paper: "letter", count: 25, graph: 210 },
] as const)(
  "$paper: a heading left alone before a part that fits on a page fails, unless it is meant",
  async ({ paper, count, graph }) => {
    const content = mkdtempSync(path.join(root, "introduced-"));
    cpSync(
      path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    const write = (slug: string, problems: string[]) => {
      const folder = path.join(content, "documents", "physics", slug);
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        path.join(folder, "document.yaml"),
        `schema: 1\nkind: worksheet\ntitle: Rules\nsubject: physics\nlevel: { from: 8 }\ntopic: Rules\nproblems:${problems.join("")}\n`,
      );
    };
    const short = "Read this.";
    const fill = (height: number) =>
      `work: [{ graph: ${height}mm }, { lines: fill }]`;
    write("kept", [
      introduced("list", short, statements(count)),
      introduced("filled", short, fill(graph)),
      introduced(
        "broken",
        short,
        `page_break: [write, compact, solution], ${statements(count + 1)}`,
      ),
      introduced("long", "Read on. ".repeat(150), statements(count + 1)),
      introduced("split", short, "work: { lines: 60 }"),
    ]);
    write("parted", [
      introduced("list", short, statements(count + 1)),
      introduced("filled", short, fill(graph + 5)),
    ]);
    const report = await buildContent({
      cwd: content,
      variants: ["write", "compact", "solution", "key"],
      paper,
      png: false,
    });
    expect(
      report.diagnostics.map(({ code, message, location }) => [
        code,
        /part "\w+" does not fit in \w+ with/.exec(message)?.[0] ?? message,
        path.basename(path.dirname(location?.file ?? "")),
      ]),
    ).toEqual(
      ["list write", "filled write", "list compact", "list solution"].map(
        (at) => {
          const [part = "", variant = ""] = at.split(" ");
          return [
            "layout/oversize",
            `part "${part}" does not fit in ${variant} with`,
            "parted",
          ];
        },
      ),
    );
    expect(report.outputs).toHaveLength(5);
  },
);

// The tables end at every distance from the foot of a page, in steps of a line, about as high as a row.
it("a short table keeps to its caption and heading on one page, a long one splits and repeats its head", async () => {
  const content = mkdtempSync(path.join(root, "tables-"));
  cpSync(
    path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
    path.join(content, "sheetsmith.config.yaml"),
  );
  const folder = path.join(content, "documents", "physics", "tables");
  mkdirSync(folder, { recursive: true });
  // Every cell names its table: transposed, the second entry of `head` and of each row is a printed row of its own.
  const table = (id: string, rows: number, more = "") =>
    `table: { caption: ${id}-caption, head: [${id}-head, ${id}-b], rows: [${Array.from({ length: rows }, (_, row) => `[${id}-${row}, ${id}-${row}b]`).join(", ")}]${more} }`;
  const steps = 14;
  const problems = Array.from({ length: steps }, (_, step) => {
    const lines = "text: Step., ".repeat(20 + step);
    return `
  - id: item${step}
    items:
      - part: { id: item${step}-part, prompt: Read., solution: [${lines}] }
      - heading: i${step}-heading
      - ${table(`i${step}`, 4)}
      - break: [solution]
  - id: solved${step}
    items:
      - part: { id: solved${step}-part, prompt: Read., solution: [${lines}heading: s${step}-heading, ${table(`s${step}`, 4, ", transpose: true")}] }
      - break: [solution]`;
  });
  writeFileSync(
    path.join(folder, "document.yaml"),
    `schema: 1\nkind: worksheet\ntitle: Tables\nsubject: physics\nlevel: { from: 8 }\ntopic: Tables\nproblems:${problems.join("")}
  - id: long
    items: [${table("long", 40)}]\n`,
  );
  const report = await buildContent({
    cwd: content,
    variants: ["solution"],
    paper: "a4",
    png: false,
  });
  expect(report.diagnostics).toEqual([]);
  const runs = await textRuns(report.outputs[0]?.pdf ?? "");
  const pages = (id: string) =>
    runs.flatMap(({ str, page }) => (str.startsWith(`${id}-`) ? [page] : []));
  for (let step = 0; step < steps; step++) {
    for (const id of [`i${step}`, `s${step}`]) {
      // The heading, the caption and all ten cells.
      expect(pages(id), id).toHaveLength(12);
      expect(new Set(pages(id)), id).toHaveLength(1);
    }
  }
  expect(new Set(pages("long"))).toHaveLength(2);
  expect(runs.filter(({ str }) => str === "long-head")).toHaveLength(2);
});

// T-10 and T-11. The header gets half the width. A value that fitted beside a short auto
// header must fail at its cell if reserving half the width leaves it too little room.
it("a work table with inner lines centres values beside a wide header and rejects overflow", async () => {
  const content = mkdtempSync(path.join(root, "inner-"));
  mkdirSync(path.join(content, "_test"));
  writeFileSync(
    path.join(content, "_test", "tokens.json"),
    `{"extends":"default","header":{"rule":false,"fields":[]},"field":{"table-style":"inner","table-head-width":0.5}}`,
  );
  writeFileSync(
    path.join(content, "sheetsmith.config.yaml"),
    `tool: ${toolVersion}\ntheme: ./_test\nsubjects: { physics: { en: Physics } }\n`,
  );
  for (const [slug, value] of [
    ["fits", "A"],
    ["wide", "X".repeat(25)],
  ] as const) {
    const folder = path.join(content, "documents", "physics", slug);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      path.join(folder, "document.yaml"),
      `schema: 1
kind: worksheet
title: Timer
subject: physics
level: { from: 6 }
topic: Measurements
items:
  - part:
      id: runs
      prompt: Trial B took twice as long as trial A. Complete the table.
      work:
        table:
          head: [Trial, Time]
          transpose: true
          rows: [[${value}, '1 s'], [B, '{{2 s}}']]
`,
    );
  }
  const { outputs, diagnostics } = await buildContent({
    cwd: content,
    variants: ["write"],
    png: false,
  });
  expect(
    diagnostics.map(({ code, location }) => [code, location?.line]),
  ).toEqual([["layout/oversize", 15]]);
  expect(outputs.map(({ slug }) => slug)).toEqual(["fits"]);
  const pdf = outputs[0]?.pdf ?? "";
  const rules = await horizontalRules(pdf);
  expect(rules).toHaveLength(1);
  const { x = 0, width = 0 } = rules[0] ?? {};
  const runs = (await textRuns(pdf)).filter(
    ({ str }) => str === "A" || str === "B",
  );
  // Two equal columns in the right half have their centres at 5/8 and 7/8 of the rule.
  expect(
    runs.map(({ x: start, width: length }) => (start + length / 2 - x) / width),
  ).toEqual([expect.closeTo(5 / 8, 2), expect.closeTo(7 / 8, 2)]);
});

it.each(["a4", "letter"] as const)(
  "%s: a long source stands below the problem's title, a short one beside it",
  async (paper) => {
    const content = mkdtempSync(path.join(root, "sources-"));
    cpSync(
      path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    const folder = path.join(content, "documents", "physics", "sources");
    mkdirSync(folder, { recursive: true });
    const title = "Bremsweg und Geschwindigkeitsbegrenzung";
    const sources = [
      "Eigene Aufgabe nach einem Versuch aus dem Unterricht, Messwerte ausgedacht und gerundet",
      "Messwerte ausgedacht",
    ];
    const tall = (id: string) =>
      Array.from({ length: 1200 }, (_, word) => `${id}${word}`).join(" ");
    writeFileSync(
      path.join(folder, "document.yaml"),
      `schema: 1\nkind: worksheet\ntitle: Sources\nsubject: physics\nlevel: { from: 8 }\ntopic: Sources\nproblems:${sources
        .map(
          (source, index) =>
            `\n  - { id: p${index}, title: ${title}, source: "${source}", items: [text: Read.] }`,
        )
        .join("")}
  - { id: tall-source, title: Short, source: "${tall("s")}", items: [text: Read.] }
  - { id: tall-title, title: "${tall("t")}", source: Short, items: [text: Read.] }\n`,
    );
    const report = await buildContent({
      cwd: content,
      variants: ["write"],
      paper,
      png: false,
    });
    expect(report.diagnostics).toEqual([]);
    const runs = await textRuns(report.outputs[0]?.pdf ?? "");
    const titles = runs.filter(({ str }) => str.endsWith(title));
    const [long, short] = sources.map((source) =>
      runs.find(({ str }) => str === source),
    );
    // Both titles stay on one line. A line of the title is 21 pt high.
    expect(titles).toHaveLength(2);
    const drop = (index: number, source = long) =>
      (titles[index]?.y ?? 0) - (source?.y ?? 0);
    expect(drop(0)).toBeGreaterThan(12);
    expect(drop(0)).toBeLessThan(30);
    expect(Math.abs(drop(1, short))).toBeLessThan(5);
    const end = (run = short) => (run?.x ?? 0) + (run?.width ?? 0);
    expect(short?.x).toBeGreaterThan(end(titles[1]));
    expect(end(long)).toBeCloseTo(end(short), 0);
    // A header taller than a page breaks: each of its words is printed once, above the bottom margin (18 mm).
    const words = runs
      .filter(({ y }) => y > 51)
      .flatMap(({ str }) => str.match(/\b[st]\d+\b/g) ?? []);
    expect(words).toEqual(`${tall("s")} ${tall("t")}`.split(" "));
  },
);

/** A worksheet for the width checks. Each of the six common fields occupies one line. */
function printExample(
  content: string,
  slug: string,
  title: string,
  body: string,
  topic = "Measurements",
) {
  const folder = path.join(content, "documents", "physics", slug);
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    path.join(folder, "document.yaml"),
    `schema: 1
kind: worksheet
title: ${title}
subject: physics
level: { from: 8 }
topic: ${topic}
${body}
`,
  );
}

// The code is 165.6 mm wide. It fits the full 170 mm on A4, but would fail a width check
// that still deducted the 8 mm label gutter. A note keeps its own 3 mm of padding.
it("each problem uses the full width until its first part, even beside a figure", async () => {
  const content = mkdtempSync(path.join(root, "introductions-"));
  cpSync(
    path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
    path.join(content, "sheetsmith.config.yaml"),
  );
  const code = "X".repeat(79);
  const axis = "{ from: -2, to: 2, step: 1 }";
  printExample(
    content,
    "introductions",
    "Grids",
    `problems:
  - id: read
    items:
      - side:
          position: left
          ratio: 0.3
          figure: { alt: First grid, plot: { x: ${axis}, y: ${axis} } }
          items: [{ text: Read. }]
      - side:
          ratio: 0.4
          figure: { alt: Second grid, plot: { x: ${axis}, y: ${axis} } }
          items:
            - heading: Coordinates
            - part: { id: origin, prompt: Locate., solution: Centre. }
            - text: Inside.
      - text: Outside.
  - id: draw
    given: [{ label: Step, value: One }]
    items:
      - text: '\`${code}\`'
      - note: { kind: rule, text: Count. }
      - part: { id: copy, prompt: Draw., work: { squares: 20mm }, solution: Copy. }
      - heading: Check`,
  );
  const report = await buildContent({
    cwd: content,
    variants: ["write"],
    png: false,
  });
  expect(report.diagnostics).toEqual([]);
  const [write] = report.outputs;
  if (!write) throw new Error("Missing writing copy");
  const runs = await textRuns(write.pdf);
  const x = (word: string) => runs.find(({ str }) => str === word)?.x;
  const mm = 72 / 25.4;
  for (const word of ["Coordinates", "Given", code]) {
    expect(x(word), word).toBeCloseTo(22 * mm);
  }
  expect(x("Count.")).toBeCloseTo(25 * mm);
  for (const word of ["Locate.", "Inside.", "Outside.", "Draw.", "Check"]) {
    expect(x(word), word).toBeCloseTo(30 * mm);
  }
  expect(write.layout.grids[0]?.x).toBeCloseTo(30 * mm);
  const [left, right] = write.layout.columns.filter(
    ({ column }) => column === "figure",
  );
  expect(left?.x).toBeCloseTo(22 * mm);
  // Both figures keep their width. The first leaves 5 mm before the text beside it.
  expect(left?.room).toBeCloseTo(0.3 * 162 * mm);
  expect(x("Read.")).toBeCloseTo((22 + 0.3 * 162 + 5) * mm);
  expect(right?.room).toBeCloseTo(0.4 * 162 * mm);
});

it("an unbreakable heading fails at its field only in variants that print it", async () => {
  const content = mkdtempSync(path.join(root, "headings-"));
  cpSync(
    path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
    path.join(content, "sheetsmith.config.yaml"),
  );
  const word = "X".repeat(140);
  printExample(
    content,
    "headings",
    word,
    `unit: ${word}
problems:
  - id: angles
    title: ${word}
    source: ${word}
    items: [text: Read.]`,
    word,
  );
  const report = await buildContent({
    cwd: content,
    variants: ["write", "key"],
    png: false,
  });
  expect(
    report.diagnostics.map(({ code, location }) => [code, location?.line]),
  ).toEqual([3, 7, 10, 11, 6, 3, 6].map((line) => ["layout/oversize", line]));
  expect(report.outputs).toHaveLength(0);
});

it("the running title wraps beside the logo and name or fails once at the title", async () => {
  const content = mkdtempSync(path.join(root, "headers-"));
  mkdirSync(path.join(content, "_test", "assets"), { recursive: true });
  cpSync(
    path.join(
      toolPaths.themes,
      "../fixtures/content/documents/physics/sketches/figures/bands.png",
    ),
    path.join(content, "_test", "assets", "mark.png"),
  );
  const tokens = path.join(content, "_test", "tokens.json");
  writeFileSync(
    tokens,
    `{"extends":"default","page":{"margin":{"top":"24mm"}},"header":{"name":"Study group","tagline":"Revision series","logo":"mark.png","right":"title"},"problem":{"title":"pill"}}`,
  );
  writeFileSync(
    path.join(content, "sheetsmith.config.yaml"),
    `tool: ${toolVersion}\ntheme: ./_test\nsubjects: { physics: { en: Physics } }\n`,
  );
  for (const [slug, count] of [
    ["fits", 9],
    ["tall", 24],
  ] as const) {
    printExample(
      content,
      slug,
      "Measuring angles ".repeat(count).trim(),
      "problems: [{ id: angles, title: Full turn, items: [text: Read., break: [write], text: Draw.] }]",
    );
  }
  // The text alone fits across the page, but the pill needs a further 1 em on either side.
  printExample(
    content,
    "pill",
    "Angles",
    `problems:
  - id: angles
    title: ${"X".repeat(92)}
    items: [text: Read.]`,
  );
  const { outputs, diagnostics } = await buildContent({
    cwd: content,
    variants: ["write"],
    png: false,
  });
  expect(diagnostics).toMatchObject([
    {
      code: "layout/oversize",
      location: { line: 9 },
      message: expect.stringContaining("title of problem 1") as string,
    },
    {
      code: "layout/oversize",
      location: { line: 3 },
      message: expect.stringContaining("running header") as string,
    },
  ]);
  expect(outputs.map(({ slug }) => slug)).toEqual(["fits"]);
  const runs = await textRuns(outputs[0]?.pdf ?? "");
  for (const page of [1, 2]) {
    const header = runs.filter(
      (run) => run.page === page && run.y > ((297 - 24) * 72) / 25.4,
    );
    expect(
      header
        .map(({ str }) => str)
        .join(" ")
        .replaceAll(/\s/g, ""),
    ).toBe("StudygroupRevisionseriesPhysics" + "Measuringangles".repeat(9));
    expect(header.every(({ y }) => y < (297 * 72) / 25.4 - 7)).toBe(true);
  }

  // This name would fit alone. It leaves no room for the topic, so point to its theme token.
  writeFileSync(
    tokens,
    `{"extends":"default","header":{"name":"${"X".repeat(80)}"}}`,
  );
  const named = await buildContent({
    cwd: content,
    slug: "fits",
    variants: ["write"],
    png: false,
  });
  expect(named.diagnostics).toMatchObject([
    {
      code: "layout/oversize",
      location: { file: tokens },
      message: expect.stringContaining("header.name") as string,
    },
  ]);

  // A complete theme can omit the logo size. The square then takes its side from space.problem.
  cpSync(path.join(toolPaths.themes, "default"), path.join(content, "_test"), {
    recursive: true,
  });
  const theme = JSON.parse(readFileSync(tokens, "utf8")) as Tokens;
  theme.header.logo = "mark.png";
  delete theme.header["logo-size"];
  theme.space.problem = "24mm";
  const source = JSON.stringify(theme, null, 2);
  writeFileSync(tokens, source);
  const logo = await buildContent({
    cwd: content,
    slug: "fits",
    variants: ["write"],
    png: false,
  });
  const line =
    source.split("\n").findIndex((row) => row.includes('"problem": "24mm"')) +
    1;
  expect(logo.diagnostics).toMatchObject([
    {
      code: "layout/oversize",
      location: { file: tokens, line },
      message: expect.stringContaining("space.problem") as string,
      hint: expect.stringContaining("Set header.logo-size") as string,
    },
  ]);
});

it("narrow label gutters and oversized header bands point to the theme tokens that need changing", async () => {
  const content = mkdtempSync(path.join(root, "gutter-"));
  mkdirSync(path.join(content, "_test"));
  const tokens = path.join(content, "_test", "tokens.json");
  writeFileSync(
    path.join(content, "sheetsmith.config.yaml"),
    `tool: ${toolVersion}\ntheme: ./_test\nsubjects: { physics: { en: Physics } }\n`,
  );
  printExample(
    content,
    "turns",
    "Angles",
    `problems:
  - id: turns
    items:
      - part: { id: half, prompt: Half a turn?, solution: Divide by two., result: 180 degrees }
      - part: { id: full, prompt: A full turn?, solution: Twice a half turn., result: 360 degrees }`,
  );
  for (const [variant, right, height, line, field, at] of [
    ["key", "title", "22mm", "0.5mm", "height", 6],
    ["write", "inline", "1mm", "22mm", "line", 7],
  ] as const) {
    writeFileSync(
      tokens,
      `{
  "extends":"default",
  "space":{"label-gutter":"1mm"},
  "page":{"margin":{"top":"24mm"}},
  "header":{"right":"${right}","bar":{
    "height":"${height}",
    "line":"${line}",
    "color":"#222222","line-colors":["#222222","#777777"]
  }}
}`,
    );
    const report = await buildContent({
      cwd: content,
      variants: [variant],
      png: false,
    });
    expect(report.diagnostics).toMatchObject([
      {
        code: "layout/oversize",
        location: { file: tokens, line: 3 },
        hint: expect.stringContaining("Increase space.label-gutter") as string,
      },
      {
        code: "layout/oversize",
        location: { file: tokens, line: at },
        hint: expect.stringContaining(`Reduce header.bar.${field}`) as string,
      },
    ]);
  }
  // The key gives the number and letter twice the label gutter, enough for both here.
  writeFileSync(
    tokens,
    `{"extends":"default","space":{"label-gutter":"3.5mm"}}`,
  );
  const fitting = await buildContent({
    cwd: content,
    variants: ["key"],
    png: false,
  });
  expect(fitting.diagnostics).toEqual([]);
});

it("the key reports wide gap answers, labelled table entries and correct choices at their fields", async () => {
  const content = mkdtempSync(path.join(root, "key-"));
  cpSync(
    path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
    path.join(content, "sheetsmith.config.yaml"),
  );
  const word = "X".repeat(90);
  printExample(
    content,
    "answers",
    "Measurements",
    `items:
  - text: 'First {{${word}}}.'
  - part:
      id: answers
      prompt: Read.
      work:
        - choices:
            - { text: ${word}, correct: true }
            - { text: ${word} }
        - table:
            head: [Trial, ${"X".repeat(42)}]
            rows:
              - [East, '{{${"X".repeat(42)}}}']`,
  );
  const { diagnostics } = await buildContent({
    cwd: content,
    variants: ["key"],
    png: false,
  });
  expect(
    diagnostics.map(({ code, location }) => [code, location?.line]),
  ).toEqual([8, 19, 14].map((line) => ["layout/oversize", line]));
});

// Two lines of the default footer fit above a margin of 18 mm, one above 12 mm.
it.each([
  { paper: "a4", bottom: 18, refused: ["many"] },
  { paper: "letter", bottom: 18, refused: ["many"] },
  { paper: "a4", bottom: 12, refused: ["many", "some"] },
] as const)(
  "$paper, bottom margin $bottom mm: a footer prints whole and clear of the edge, or fails the build",
  async ({ paper, bottom, refused }) => {
    vi.stubEnv("SHEETSMITH_REVISION", "1a2b3c4");
    vi.stubEnv("SHEETSMITH_DATE", "2026-01-31");
    const content = mkdtempSync(path.join(root, "footers-"));
    mkdirSync(path.join(content, "_test"));
    writeFileSync(
      path.join(content, "_test", "tokens.json"),
      `{ "extends": "default", "page": { "margin": { "bottom": "${bottom}mm" } } }`,
    );
    writeFileSync(
      path.join(content, "sheetsmith.config.yaml"),
      `tool: ${toolVersion}\ntheme: ./_test\nlang: de\nlicense: CC-BY-SA-4.0\nsubjects:\n  physics: { en: Physics, de: Physik }\n`,
    );
    const some =
      "Fachgruppe Naturwissenschaft, Redaktion Unterricht, Fachschaft Physik, Arbeitsgruppe Physik der Beispielschule Musterstadt";
    const credits = {
      one: "Fachschaft Physik",
      some,
      many: `${some}, ${some}`,
    };
    for (const [slug, authors] of Object.entries(credits)) {
      const folder = path.join(content, "documents", "physics", slug);
      mkdirSync(folder, { recursive: true });
      // Ten pages, so the page number grows by a digit.
      writeFileSync(
        path.join(folder, "document.yaml"),
        `schema: 1\nkind: worksheet\ntitle: Footers\nsubject: physics\nlevel: { from: 8 }\ntopic: Footers\nauthors: [${authors}]\nitems: [${"text: Read., break: [write, compact, solution], ".repeat(9)}part: { id: a, prompt: Read., solution: Done., result: Done. }]\n`,
      );
    }
    const names = {
      write: "",
      compact: "",
      solution: "Lösung · ",
      key: "Lösungsschlüssel · ",
    };
    const variants = ["write", "compact", "solution", "key"] as const;
    const report = await buildContent({
      cwd: content,
      variants: [...variants],
      paper,
      png: false,
    });
    expect(
      report.diagnostics.map(({ code, message, location }) => [
        code,
        /^the footer does not fit in (\w+)/.exec(message)?.[1],
        path.basename(path.dirname(location?.file ?? "")),
        location?.line,
      ]),
    ).toEqual(
      refused.flatMap((slug) =>
        variants.map((variant) => ["layout/oversize", variant, slug, 7]),
      ),
    );
    expect(report.outputs).toHaveLength(4 * (3 - refused.length));
    const middle = ((paper === "a4" ? 595.28 : 612) + (4 * 72) / 25.4) / 2;
    for (const { slug, variant, pdf } of report.outputs) {
      const footers = (await textRuns(pdf)).filter(
        ({ y }) => y < (bottom * 72) / 25.4,
      );
      const pages = variant === "key" ? 1 : 10;
      for (let page = 1; page <= pages; page++) {
        const runs = footers.filter((run) => run.page === page);
        const text = `CC-BY-SA-4.0 · ${credits[slug as keyof typeof credits]}${names[variant]}1a2b3c4 · 2026-01-31Seite ${page} / ${pages}`;
        const printed = runs.map(({ str }) => str).join("");
        expect(printed.replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
        for (const run of runs) {
          // The baseline of a line of 9 pt that ends 3 mm above the edge.
          expect(run.y).toBeGreaterThan((3 * 72) / 25.4 + 1.8);
          const next = runs.filter(({ x, y }) => y === run.y && x > run.x);
          for (const { x } of next) expect(run.x + run.width).toBeLessThan(x);
        }
        const from = runs.find(({ str }) => /^(Lösung|1a2b)/.test(str));
        const to = runs.find(({ str }) => str.includes("2026-01-31"));
        const center = ((from?.x ?? 0) + (to?.x ?? 0) + (to?.width ?? 0)) / 2;
        if (slug === "one") expect(center).toBeCloseTo(middle, 0);
        else expect(center).toBeGreaterThan(middle + 50);
      }
    }
  },
);

it.each(["a4", "letter"] as const)(
  "%s: no hairline opens or closes a page, and one rule underlines a whole result with formulas",
  async (paper) => {
    const folder = path.join(root, "documents", "physics", "rules");
    mkdirSync(folder, { recursive: true });
    cpSync(
      path.join(toolPaths.themes, "../fixtures/content/sheetsmith.config.yaml"),
      path.join(root, "sheetsmith.config.yaml"),
    );
    writeFileSync(
      path.join(folder, "document.yaml"),
      `schema: 1\nkind: worksheet\ntitle: Rules\nsubject: physics\nlevel: { from: 8 }\ntopic: Rules\nproblems:${pairs.join("")}\n`,
    );
    const report = await buildContent({
      cwd: root,
      variants: ["solution"],
      paper,
      png: false,
    });
    expect(report.diagnostics).toEqual([]);
    const pdf = report.outputs[0]?.pdf ?? "";
    const rules = await horizontalRules(pdf);
    // The running header's rule is as long as a hairline between problems.
    const length = rules[0]?.width ?? 0;
    const marks = [
      ...(await textRuns(pdf)),
      ...rules.map((rule) => ({ ...rule, str: "" })),
    ].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    const long = (mark: (typeof marks)[number] | undefined) =>
      mark?.str === "" && Math.abs(mark.width - length) < 0.1;
    const indices = (start: string) =>
      marks.flatMap(({ str }, index) => (str.startsWith(start) ? [index] : []));

    const headers = indices("Problem");
    expect(headers).toHaveLength(2 * PAIRS);
    // One long line right above each header: the running header's at the top of a page, else a hairline.
    for (const index of headers.slice(1)) {
      expect(long(marks[index - 1])).toBe(true);
      expect(long(marks[index - 2])).toBe(false);
    }
    // Every long line but the running header's has a problem's header right below it, so none closes a page.
    marks.forEach((mark, index) => {
      const opens = marks.findIndex(({ page }) => page === mark.page);
      if (!long(mark) || marks.slice(opens, index).every((m) => !long(m)))
        return;
      const next = marks[index + 1];
      expect(next?.page === mark.page && next.str).toMatch(/^Problem/);
    });

    const ends = indices("Done.");
    expect(ends).toHaveLength(2 * PAIRS);
    for (const end of ends) {
      const after = marks.slice(end + 1);
      // The first line longer than a fraction's bar.
      const at = after.findIndex(({ str, width }) => str === "" && width > 20);
      const texts = after.slice(0, at).filter(({ str }) => str !== "");
      // The whole result stands above its rule, from the numerator down to the denominator.
      expect(texts.map(({ str }) => str).join("")).toBe("1𝑎=2,𝑏=2");
      const { x = 0, width = 0 } = after[at] ?? {};
      expect(x).toBeCloseTo(Math.min(...texts.map((run) => run.x)), 0);
      // Typst leaves a little space beside a fraction, which belongs to the formula.
      const right = Math.max(...texts.map((run) => run.x + run.width));
      expect(x + width - right).toBeGreaterThanOrEqual(-0.1);
      expect(x + width - right).toBeLessThan(2);
    }
  },
);

// A4 leaves 160 mm after margins and a 10 mm gutter. With numbers at the axes, the whole width is grid.
// The labels at −7 and 7 stand 28 half-unit cells apart, first 5 mm each, then 4 mm at the explicit width.
// The same wave written two ways leaves the third grid and returns. Both names print, the expressions stay out.
it("a plot canvas uses the theme's full width for cells unless the author sets a width", async () => {
  const content = mkdtempSync(path.join(root, "canvas-"));
  const folder = path.join(content, "documents", "maths", "scales");
  mkdirSync(folder, { recursive: true });
  mkdirSync(path.join(content, "_test"));
  writeFileSync(
    path.join(content, "_test", "tokens.json"),
    `{"extends":"default","space":{"label-gutter":"10mm"},"field":{"canvas-width":1},"figure":{"numbers":"axes","grid-style":"dots"}}`,
  );
  writeFileSync(
    path.join(content, "sheetsmith.config.yaml"),
    `tool: ${toolVersion}\ntheme: ./_test\nlang: en\nlicense: MIT\nsubjects:\n  maths: { en: Maths }\n`,
  );
  const plot =
    "{ x: { from: -8, to: 8, step: 0.5 }, y: { from: -3, to: 3, step: 0.5 } }";
  writeFileSync(
    path.join(folder, "document.yaml"),
    `schema: 1
kind: worksheet
title: Scales
subject: maths
level: { from: 8 }
topic: Grids
items:
  - part:
      id: draw
      prompt: Draw a horizontal line through the origin on each grid.
      work:
        - canvas: { plot: ${plot}, alt: First grid }
        - canvas: { plot: ${plot}, alt: Second grid, width: 128mm }
        - canvas:
            plot:
              x: { from: -2, to: 2, step: 0.125, unit: pi }
              y: { from: -1, to: 1, step: 0.5 }
              lines:
                - { function: '2*sin(2*x)', label: Wave }
                - { function: '4*sin(x)*cos(x)', label: Twin }
            alt: Wave on a grid.
      solution: Trace the x axis.
`,
  );
  const report = await buildContent({
    cwd: content,
    variants: ["write"],
    png: false,
  });
  expect(report.diagnostics).toEqual([]);
  const pdf = report.outputs[0]?.pdf ?? "";
  const runs = await textRuns(pdf);
  const marks = runs
    .filter(({ str }) => /^−?7$/.test(str))
    .map(({ x, width }) => ((x + width / 2) * 25.4) / 72);
  expect(marks).toHaveLength(4);
  expect((marks[1] ?? 0) - (marks[0] ?? 0)).toBeCloseTo(140, 1);
  expect((marks[3] ?? 0) - (marks[2] ?? 0)).toBeCloseTo(112, 1);
  const layer = runs.map((run) => run.str).join("");
  expect(layer).toContain("−3π/2−π−π/2π/2π3π/2");
  expect(layer).toContain("Wave");
  expect(layer).toContain("Twin");
  const student = readFileSync(
    path.join(content, "build", "scales", "ir.student.json"),
    "utf8",
  );
  expect(student).toMatch(/"pieces":\s*\[\s*\[/);
  for (const expression of ["2*sin(2*x)", "4*sin(x)*cos(x)"]) {
    expect(student).not.toContain(expression);
    expect(layer).not.toContain(expression);
    expect(foundForms(pdfBytes(pdf), expression)).toEqual([]);
  }
});

// The first grid leaves room for the shorter part alone. Both columns must move together, with
// the grids level and clear of the denominator even when the paragraph spacing is only 1 mm.
it("a pair moves as one row and its grids clear the taller prompt at the same height", async () => {
  const content = mkdtempSync(path.join(root, "columns-"));
  const folder = path.join(content, "documents", "maths", "pairs");
  const theme = path.join(content, "themes", "_test");
  mkdirSync(folder, { recursive: true });
  mkdirSync(theme, { recursive: true });
  writeFileSync(
    path.join(content, "sheetsmith.config.yaml"),
    `tool: ${toolVersion}\ntheme: ./themes/_test\nsubjects: { maths: { en: Maths } }\n`,
  );
  writeFileSync(
    path.join(theme, "tokens.json"),
    '{"extends":"default","field":{"align":"page"},"space":{"paragraph":"1mm"}}',
  );
  writeFileSync(
    path.join(folder, "document.yaml"),
    String.raw`schema: 1
kind: worksheet
title: Parts of a whole
subject: maths
topic: Division
level: { from: 6 }
problems:
  - id: shares
    columns: 2
    items:
      - part: { id: whole, span: full, prompt: Draw a square., work: { squares: 140mm }, solution: Four equal sides and four right angles. }
      - part: { id: small, marks: 1, prompt: 'Double $\dfrac{1}{7}$.', work: { dots: 20mm }, solution: Two sevenths. }
      - part: { id: large, marks: 2, prompt: Draw the result., work: { dots: 80mm }, solution: Shade two of seven equal parts. }
`,
  );
  const report = await buildContent({
    cwd: content,
    variants: ["write"],
    png: false,
  });
  expect(report.diagnostics).toEqual([]);
  const [write] = report.outputs;
  if (!write) throw new Error("Missing writing copy");
  const mm = 72 / 25.4;
  const grids = write.layout.grids;
  expect(grids.map(({ page, x }) => [page, Math.round(x / mm)])).toEqual([
    [1, 22],
    [1, 192],
    [2, 22],
    [2, 102],
    [2, 112],
    [2, 192],
  ]);
  const top = grids[2]?.y ?? 0;
  expect(grids[4]?.y).toBeCloseTo(top);
  const runs = await textRuns(write.pdf);
  // Each number and its unit end at the right edge of that part's column.
  const marks = runs.flatMap(({ str, x, width }, i) =>
    /^marks?$/.test(str)
      ? [[runs[i - 1]?.str, str, Math.round((x + width) / mm)]]
      : [],
  );
  expect(marks).toEqual([
    ["1", "mark", 102],
    ["2", "marks", 192],
  ]);
  const denominator = runs.find(({ str }) => str === "7");
  expect(denominator?.page).toBe(2);
  // PDF baselines count from the foot of the page, layout positions from the top.
  expect((top + (denominator?.y ?? 0)) / mm - 297).toBeGreaterThan(1.5);

  // The gutter consumes each 6 mm column. Compact still needs room for both prompts.
  writeFileSync(
    path.join(theme, "tokens.json"),
    '{"extends":"default","space":{"column":"158mm"}}',
  );
  const narrow = await buildContent({
    cwd: content,
    variants: ["compact"],
    png: false,
  });
  expect(narrow.diagnostics.map(({ code }) => code)).toEqual([
    "layout/oversize",
    "layout/oversize",
  ]);

  // The compact pair starts with a starter and a gap label. A later label must not shift either one.
  writeFileSync(path.join(theme, "tokens.json"), '{"extends":"default"}');
  writeFileSync(
    path.join(folder, "document.yaml"),
    `schema: 1
kind: worksheet
title: Counting
subject: maths
topic: Addition
level: { from: 6 }
problems:
  - id: counts
    columns: 2
    items:
      - part: { id: start, prompt: Begin., work: { code: 2, starter: seed }, solution: Start at zero. }
      - part:
          id: total
          prompt: Count the sides of a triangle and write down what you find.
          work:
            - { box: 20mm, label: 'Value = {{3}}' }
            - { table: { head: [Number], rows: 1 }, label: Record }
`,
  );
  const compact = await buildContent({
    cwd: content,
    variants: ["compact"],
    png: false,
  });
  expect(compact.diagnostics).toEqual([]);
  const [copy] = compact.outputs;
  if (!copy) throw new Error("Missing compact copy");
  const text = await textRuns(copy.pdf);
  const starter = text.find(({ str }) => str === "seed");
  const gap = text.find(({ str }) => str === "Value");
  expect(Math.abs((starter?.y ?? 0) - (gap?.y ?? 100))).toBeLessThan(2);
});
