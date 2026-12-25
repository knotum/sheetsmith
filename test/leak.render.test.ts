/**
 * Contract (docs/testing.md): no answer in a student variant, in the text layer or the PDF bytes; no solution in the
 * key (spec: _Rules of the arc_, slices A6 and B2). `fixtures/render/leak/` holds one document whose solution,
 * result, answer, hints and mistakes carry sentinel words, and so do the answers of its gaps (text gaps with and
 * without a size, before the first part, in a prompt and in a field label; math gaps with and without a width, inline
 * and on their own line). It is built in all four variants, and each PDF must contain none of the sentinels its
 * variant may not show: write and compact none at all - not in the text layer and not in the bytes, where the alt
 * text of every equation lies -, key no solution, answer, hint or mistake, solution no answer, hint or mistake. The
 * student IR that write and compact read must hold none either.
 *
 * A search that finds nothing proves nothing on its own, so the last test runs the same searches where the sentinels
 * belong: the solution's text and result in the solution's text layer, its two headings in its bytes (the outline),
 * one as an ASCII literal and one, with an en dash, as UTF-16BE in hex, its formulas in its bytes as well (the
 * equations' alt text, slice B1); the result in the key. The gaps' answers are found in the solution's text layer
 * (the field label's too, docs/specs/blanks.md, B-06), the math gaps' also in its bytes (the alt text of an equation
 * with answers), and every answer in the key's text layer.
 *
 * Slice B4 adds gap cells in a table (a cell that is exactly one gap, which write and compact print as an empty cell,
 * one with a size, a gap inside a cell's text, a math gap), held to the same rules as every other gap, and a table and
 * a note in a solution, held to the solution's.
 *
 * Slice B5 adds a gap in a figure's caption, one in the caption of a figure in a row and one beside a side block's
 * figure (whose own caption holds none, `lint/gap-in-side-caption`), held to the rules of every gap, and
 * a figure in a solution, whose caption and alt text - the image's alt text lies in the PDF bytes - are held to the
 * solution's; the alt text is found in the solution's bytes, the caption in its text layer.
 *
 * Mutation probe (slice B2): writing each answer into `tex_blank` after its slot (`\gapslot{n}` followed by the
 * answer, in `src/math/gaps.ts`) makes the write and compact rows and the student IR test fail (3 failed, 3 passed).
 * A mutation that replaces the slot by the answer draws fewer slots than the IR holds gaps, so the build stops before
 * any test runs (`wideGapDiagnostics`) and never reaches these searches.
 *
 * Mutation probe (slice B5): appending a figure's full caption, as JSON, to its alt text in the student form (`figure`
 * in `src/ir/student.ts`) keeps every gap and leaks QXGAPCAPTION into the student IR and the alt text of write and
 * compact: the write and compact rows and the student IR test fail (3 failed, 3 passed).
 *
 * Plots (docs/specs/plots.md): a plot in a solution, whose labels, alt text and numbers at the axes are held to the
 * solution's. One number, 864.212, is its own sentinel, long enough not to match by chance.
 *
 * Mutation probe (docs/specs/plots.md): drawing the solution's plot in place of the worksheet's in the student form
 * (`studentIr` in `src/ir/student.ts`) keeps every item and passes the closed schema: the write and compact rows and the
 * student IR test fail, naming its labels, its number and its alt text (3 failed, 19 passed). Adding it as a further item
 * shifts the layout markers, so the build stops before these searches.
 *
 * Slice B6 holds reference example 1, a worksheet in plain words, to the same rules in both languages (`example-1`,
 * `example-1-de`). Its answers are no sentinels, so each is named by a phrase only its answer holds, long enough not
 * to match by chance in the bytes (a short number would match a coordinate there): prose, found in the text layer,
 * and the LaTeX of answers in formulas, found in the bytes, where the equations' alt text lies. The positive controls
 * find each needle where it belongs: solutions, results and gaps in the solution, results and gaps in the key, and the
 * answer, hints and mistakes, which no variant prints, in the full IR.
 *
 * Mutation probes (slice B6), each keeping every gap, so the build passes: keeping each text gap in the student form
 * and adding its answer after it as text (`inlines` in `src/ir/student.ts`), and writing each math gap's answer after
 * its slot in `tex_blank` (`src/math/gaps.ts`, as in slice B2). Each makes the write and compact rows and the student
 * IR test fail for the sentinel document and for both languages of example 1 (9 failed, 7 passed); the example's rows
 * name the text gaps' answers in the text layer, and the math gaps' LaTeX in the bytes.
 *
 * Mutation probe (docs/specs/lab.md, slice C1a): appending the sentinel of a part's result to the starter of its code
 * field in the student form (`part` in `src/ir/student.ts`) leaks QXRESFIELD into the student IR and the text layer of
 * write and compact: the write and compact rows and the student IR test fail (3 failed, 13 passed).
 *
 * Mutation probe (docs/specs/lab.md, slice C1b): passing `correct` through the projection (`entry` in
 * `src/ir/student.ts`) and the student schema crosses the correct boxes in write and compact: both choices tests fail in
 * both languages, the first naming the student IR, write and compact (4 failed, 18 passed). Through the projection
 * alone, the closed schema stops the build. Two faults that leak nothing but cross the wrong boxes in the solution, both
 * in `typst/src/choices.typ`, each fail its test in both languages (2 failed): the boxes for true and false swapped, and
 * every column of options reading the answers of the first.
 *
 * Mutation probe (`params` of the document): passing them through the projection (`PLAIN_META_KEYS` in
 * `src/ir/student.ts`) and the student schema makes the inversion test name the student IR in both languages (2 failed,
 * 20 passed). Through the projection alone, the closed schema stops the build. Dropping them from the full IR instead
 * (`meta` in `src/ir/build.ts`) fails the positive control of the same test in both languages (2 failed, 20 passed).
 *
 * Mutation probe (docs/specs/tables.md): adding the answer of a work table's text gap after the gap in the student form
 * (`workField` in `src/ir/student.ts`) keeps every gap and leaks QXGAPWORKCELL and QXGAPWORKTEXT into the student IR and
 * the text layer of write and compact: both rows and the student IR test fail (3 failed, 19 passed).
 *
 * Mutation probe (docs/specs/canvas.md): drawing the solution's plot in the canvas of the same part in the student form
 * (`part` in `src/ir/student.ts`) passes the closed schema and leaks its labels, its number and its alt text into the
 * student IR and write: the write row, the student IR test and the canvas test fail (3 failed, 20 passed). compact, which
 * prints no canvas, passes.
 *
 * Mutation probes (docs/specs/matching.md): passing `match` through the projection (`workField` in `src/ir/student.ts`)
 * and the student schema, and printing the candidates in the order of the author's pairs (`candidateOrder` in
 * `src/ir/matching.ts`), each make both matching tests fail, the first naming the student IR, write and compact (2 failed,
 * 22 passed).
 *
 * Mutation probes (docs/specs/wordbank.md), run on the three word bank tests, each naming the student IR, write and
 * compact: adding the text gaps' answers to the bank in the student form (`studentIr` in `src/ir/student.ts`) fails the
 * test with other answers and the positive control (2 failed, 1 passed); printing the entries in the author's order
 * (`wordbank` in `src/ir/build.ts`) fails the test with another listing (1 failed, 2 passed), and so does leaving only
 * entries that read the same in that order (1 failed, 2 passed).
 *
 * Mutation probe (docs/specs/listings.md): printing the code of the solution's listing in place of the worksheet's in the
 * student form (`studentIr` in `src/ir/student.ts`) passes the closed schema and leaks QXSOLPROGRAM into the student IR
 * and the text layer of write and compact: both rows, the student IR test and the listing's positive control fail (4
 * failed, 25 passed).
 *
 * Mutation probe (docs/specs/blanks.md, B-06): adding the answer of a field label's gap to the label in the student form
 * (`workField` in `src/ir/student.ts`) leaks QXGAPLABEL into the student IR and the text layer of write and compact: both
 * rows and the student IR test fail (3 failed, 26 passed).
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
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { toolDir } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import { variants, type Variant } from "../src/schema/shared.ts";
import { foundForms, pdfBytes, pdfText, taggedPages, textRuns } from "./pdf.ts";

const root = path.join(toolDir, "fixtures", "render", "leak");

/** The sentinels of the fixture, by the part key that holds them; written from the fixture, by hand. */
const sentinels = {
  solution: [
    "QXSOLTEXT",
    "QXSOLLIST",
    "QXSOLMATH",
    "QXHEADASCII",
    "QXHEADUTF",
    "QXSOLTABLE",
    "QXSOLNOTE",
    "QXSOLFIGCAPTION",
    "QXSOLFIGALT",
    "QXSOLSIDE",
    "QXSOLPLOTX",
    "QXSOLPLOTY",
    "QXSOLPLOTLINE",
    "QXSOLPLOTPOINT",
    "QXSOLPLOTALT",
    "QXSOLWORKTABLE",
    "QXSOLPROGRAM",
    "QXSOLCODECAPTION",
    // A number at the solution plot's axis.
    "864.212",
  ],
  result: ["QXRESULT", "QXRESMATH", "QXRESSIDE", "QXRESFIELD"],
  answer: ["QXANSWER", "QXUNIT"],
  hints: ["QXHINT"],
  mistakes: ["QXMISTAKE"],
  gaps: [
    "QXGAPPROBLEM",
    "QXGAPSIZED",
    "QXGAPTEXT",
    "QXGAPLABEL",
    "QXGAPMATH",
    "QXGAPWIDE",
    "QXGAPDISPLAY",
    "QXGAPCELLONE",
    "QXGAPINCELL",
    "QXGAPCELLSIZED",
    "QXGAPCELLMATH",
    "QXGAPCAPTION",
    "QXGAPSIDE",
    "QXGAPFIGROW",
    "QXGAPWORKCELL",
    "QXGAPWORKTEXT",
    "QXGAPWORKMATH",
    "QXGAPLISTING",
  ],
};
type Kind = keyof typeof sentinels;

/** What each variant must not contain (spec: _Rules of the arc_). */
const forbidden: Record<Variant, readonly Kind[]> = {
  write: ["solution", "result", "answer", "hints", "mistakes", "gaps"],
  compact: ["solution", "result", "answer", "hints", "mistakes", "gaps"],
  solution: ["answer", "hints", "mistakes"],
  key: ["solution", "answer", "hints", "mistakes"],
};

let report: BuildReport;
beforeAll(async () => {
  report = await buildContent({ cwd: root, variants, png: false });
});

const pdfOf = (variant: Variant): string => {
  const output = report.outputs.find((entry) => entry.variant === variant);
  if (output === undefined) throw new Error(`no ${variant} PDF was built`);
  return output.pdf;
};

/** Where `text` occurs in the PDF: in its text layer (whitespace removed, so a line break cannot hide it), its bytes. */
async function occurrences(
  pdf: string,
  texts: readonly string[],
): Promise<string[]> {
  const squeeze = (text: string) => text.replace(/\s+/g, "");
  const layer = squeeze(await pdfText(pdf));
  const bytes = pdfBytes(pdf);
  return texts.flatMap((text) => [
    ...(layer.includes(squeeze(text)) ? [`${text} in the text layer`] : []),
    ...foundForms(bytes, text).map((form) => `${text} in the bytes as ${form}`),
  ]);
}

it.each(variants)(
  "%s contains none of the sentinels it may not show",
  async (variant) => {
    expect(report.diagnostics).toEqual([]);
    const texts = forbidden[variant].flatMap((kind) => sentinels[kind]);
    expect(await occurrences(pdfOf(variant), texts)).toEqual([]);
  },
);

it("the student IR that write and compact read holds no sentinel", () => {
  const student = readFileSync(
    path.join(root, "build", "sentinels", "ir.student.json"),
    "utf8",
  );
  expect(
    Object.values(sentinels)
      .flat()
      .filter((text) => student.includes(text)),
  ).toEqual([]);
});

it("the same searches find the sentinels where they belong", async () => {
  const solution = await occurrences(pdfOf("solution"), [
    ...sentinels.solution,
    ...sentinels.result,
  ]);
  expect(solution).toEqual(
    expect.arrayContaining([
      ...[...sentinels.solution, ...sentinels.result]
        .filter((text) => !text.endsWith("ALT"))
        .map((text) => `${text} in the text layer`),
      "QXSOLFIGALT in the bytes as ASCII",
      "QXSOLPLOTALT in the bytes as ASCII",
      "QXHEADASCII in the bytes as ASCII",
      "QXHEADUTF in the bytes as UTF-16BE in hex",
      "QXSOLMATH in the bytes as ASCII",
      "QXRESMATH in the bytes as ASCII",
    ]),
  );
  expect(await occurrences(pdfOf("key"), sentinels.result)).toContain(
    "QXRESULT in the text layer",
  );

  const mathGaps = [
    ...["QXGAPMATH", "QXGAPWIDE", "QXGAPDISPLAY", "QXGAPCELLMATH"],
    "QXGAPWORKMATH",
  ];
  expect(await occurrences(pdfOf("solution"), sentinels.gaps)).toEqual(
    expect.arrayContaining([
      ...sentinels.gaps.map((text) => `${text} in the text layer`),
      ...mathGaps.map((text) => `${text} in the bytes as ASCII`),
    ]),
  );
  expect(await occurrences(pdfOf("key"), sentinels.gaps)).toEqual(
    expect.arrayContaining(
      sentinels.gaps.map((text) => `${text} in the text layer`),
    ),
  );
});

// docs/specs/canvas.md: a canvas with its label and alt text is printed in write and in no other variant.
it("write alone holds the canvases", async () => {
  const words = ["QZCANVASLABEL", "QZCANVASPLOT", "QZCANVASIMAGE"];
  const found = await Promise.all(
    variants.map((variant) => occurrences(pdfOf(variant), words)),
  );
  expect(
    Object.fromEntries(variants.map((name, at) => [name, found[at]])),
  ).toEqual({
    write: [
      "QZCANVASLABEL in the text layer",
      "QZCANVASPLOT in the bytes as ASCII",
      "QZCANVASIMAGE in the bytes as ASCII",
    ],
    compact: [],
    solution: [],
    key: [],
  });
});

// docs/specs/listings.md: the worksheet's own listing is no answer; every variant but the key prints it.
it("every variant but the key holds the worksheet's code listing", async () => {
  const found = await Promise.all(
    variants.map((variant) => occurrences(pdfOf(variant), ["QZLISTING"])),
  );
  const shown = ["QZLISTING in the text layer"];
  expect(found).toEqual(
    variants.map((variant) => (variant === "key" ? [] : shown)),
  );
});

/**
 * docs/specs/lab.md, slice C1b _Acceptance_: which box is correct reaches no student variant. A document is built twice
 * outside git with the same stamp, the second time with every `correct` inverted, which stays valid, and another value
 * in `params`: the student IR and the PDFs of write and compact must not change by a byte, so they tell nothing about the answers. The solution and the
 * key are the positive control: the solution's boxes are read with their texts from the structure tree, so each has to be
 * crossed or empty at its own entry, and no two columns of options have the same answers. The first part has a removed field between two others, where its solution belongs; the
 * second has none, so its solution follows the options (L-19). The long solution of the first leaves room for the prompt
 * of the second at the foot of page 1, but not for its options: they move to page 2 together.
 */
describe.each([
  { lang: "en", words: ["True", "False"], boxes: ["Crossed box", "Empty box"] },
  {
    lang: "de",
    words: ["Wahr", "Falsch"],
    boxes: ["Angekreuztes Kästchen", "Leeres Kästchen"],
  },
])("choices and true/false statements, $lang", ({ lang, words, boxes }) => {
  const [yes = "", no = ""] = words;
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-choices-"));
  const document = (first: boolean) => `schema: 1
kind: worksheet
lang: ${lang}
title: QXTITLE
subject: physics
level: { from: 9 }
topic: QXTOPIC
params: { answer: { value: "${first}", unit: m } }
items:
- part:
    id: mixed
    prompt: QXPROMPT
    work:
    - choices: [{ text: QXONE, correct: ${first} }, { text: QXTWO, correct: ${!first} }]
      columns: 4
      label: QXLABEL
    - lines: 1
    - truefalse: [{ text: QXTHREE, correct: ${first} }, { text: QXFOUR, correct: ${first} }, { text: QXFIVE, correct: ${!first} }]
    solution: |
      QXSOLUTION${"\n\n      Why.".repeat(22)}
- part:
    id: several
    prompt: QXPROMPT
    work:
      choices:
      - { text: QXSIX, correct: ${first} }
      - { text: QXSEVEN, correct: ${!first} }
      - { text: QXEIGHT, correct: ${!first} }
      - { text: QXNINE, correct: ${first} }
      - { text: QXTEN, correct: ${!first} }
      - { text: QXELEVEN, correct: ${first} }
      multiple: true
      columns: 4
    solution: QXSOLUTION
`;
  const built = async (first: boolean) => {
    const root = path.join(content, String(first));
    const folder = path.join(root, "documents", "physics", "ticks");
    mkdirSync(folder, { recursive: true });
    cpSync(
      path.join(toolDir, "fixtures/content/sheetsmith.config.yaml"),
      path.join(root, "sheetsmith.config.yaml"),
    );
    writeFileSync(path.join(folder, "document.yaml"), document(first));
    const { diagnostics, outputs } = await buildContent({
      cwd: root,
      variants,
      png: false,
    });
    expect(diagnostics).toEqual([]);
    const pdf = (variant: Variant) =>
      outputs.find((output) => output.variant === variant)?.pdf ?? "";
    const texts = async (variant: Variant) =>
      (await pdfText(pdf(variant))).replace(/\s+/g, " ");
    return { root, pdf, texts };
  };
  let original: Awaited<ReturnType<typeof built>>;
  let inverted: Awaited<ReturnType<typeof built>>;
  beforeAll(async () => {
    vi.stubEnv("SHEETSMITH_REVISION", "1a2b3c4");
    vi.stubEnv("SHEETSMITH_DATE", "2026-01-31");
    original = await built(true);
    inverted = await built(false);
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(content, { recursive: true, force: true });
  });

  it("inverting every answer changes no file a student gets", () => {
    const files = ({ root, pdf }: typeof original) => ({
      ir: path.join(root, "build/ticks/ir.student.json"),
      write: pdf("write"),
      compact: pdf("compact"),
    });
    const [before, after] = [files(original), files(inverted)];
    const names = ["ir", "write", "compact"] as const;
    expect(
      names.filter(
        (name) => !readFileSync(after[name]).equals(readFileSync(before[name])),
      ),
    ).toEqual([]);
    // Positive control: each full IR holds its own `params`, so the equal student IRs have left them out.
    const params = ({ root }: typeof original) => {
      const file = path.join(root, "build/ticks/ir.json");
      const full = JSON.parse(readFileSync(file, "utf8")) as {
        meta: { params?: unknown };
      };
      return full.meta.params;
    };
    expect([params(original), params(inverted)]).toEqual([
      { answer: { value: "true", unit: "m" } },
      { answer: { value: "false", unit: "m" } },
    ]);
  });

  it("the solution crosses the boxes in the author's order, the key lists the answers", async () => {
    // Per page, each box (x crossed, o empty) and sentinel in reading order: an option's box stands before its text, a
    // statement's boxes for true and false after it.
    const marks = async ({ pdf }: typeof original, variant: Variant) =>
      (await taggedPages(pdf(variant))).map((page) =>
        [...page.matchAll(/\[(.+?)\]|QX(?!T[IO])([A-Z]+)/g)]
          .map(([, alt = "", word]) => word ?? "xo"[boxes.indexOf(alt)] ?? alt)
          .join(" "),
      );
    expect(await marks(original, "solution")).toEqual([
      "PROMPT LABEL x ONE o TWO SOLUTION THREE x o FOUR x o FIVE o x",
      "PROMPT x SIX o SEVEN o EIGHT x NINE o TEN x ELEVEN SOLUTION",
    ]);
    expect(await marks(inverted, "solution")).toEqual([
      "PROMPT LABEL o ONE x TWO SOLUTION THREE o x FOUR o x FIVE x o",
      "PROMPT o SIX x SEVEN x EIGHT o NINE x TEN o ELEVEN SOLUTION",
    ]);
    expect(await marks(original, "write")).toEqual([
      "PROMPT LABEL o ONE o TWO THREE o o FOUR o o FIVE o o PROMPT o SIX o SEVEN o EIGHT o NINE o TEN o ELEVEN",
    ]);
    expect(await original.texts("key")).toContain(
      `a) QXONE; ${yes}, ${yes}, ${no} b) QXSIX; QXNINE; QXELEVEN`,
    );
    expect(await inverted.texts("key")).toContain(
      `a) QXTWO; ${no}, ${no}, ${yes} b) QXSEVEN; QXEIGHT; QXTEN`,
    );
  });

  it("options fill as many columns as asked for and possible, the first ones with one more", async () => {
    const runs = await textRuns(original.pdf("write"));
    const x = (word: string) =>
      runs.find(({ str }) => str === `QX${word}`)?.x ?? NaN;
    // In quarters of the part's width: six options in four columns, and two that ask for four and get halves.
    const quarter = (x("ELEVEN") - x("SIX")) / 3;
    expect(
      ["SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "ONE", "TWO"].map(
        (word) => Number(((x(word) - x("SIX")) / quarter).toFixed(2)),
      ),
    ).toEqual([0, 0, 1, 1, 2, 3, 0, 2]);
  });
});

/**
 * docs/specs/matching.md: which candidate belongs to which prompt reaches no student variant. The document is built twice
 * with the same stamp, the second time with every prompt given another of the same candidates: the student IR and the
 * PDFs of write and compact must not change by a byte, so neither the order nor a width, an alt text or the metadata
 * tells anything. The solution and the key are the positive control. Their letters are derived from the candidates as
 * write prints them, not from the code that sorts them.
 */
describe("pairs to match", () => {
  const prompts = ["QXONE", "QXTWO", "QXTHREE", "QXFOUR"];
  const candidates = ["QXRED", "QXBLUE with a long text", "QXGREEN", "$QXG$"];
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-matching-"));
  /** The candidate of the prompt at `index` when every prompt has moved on by `shift`. */
  const partner = (index: number, shift: number) =>
    candidates[(index + shift) % candidates.length] ?? "";
  const built = async (shift: number) => {
    const root = path.join(content, String(shift));
    const folder = path.join(root, "documents", "physics", "pairs");
    mkdirSync(folder, { recursive: true });
    cpSync(
      path.join(toolDir, "fixtures/content/sheetsmith.config.yaml"),
      path.join(root, "sheetsmith.config.yaml"),
    );
    const pairs = prompts.map(
      (prompt, index) => `[${prompt}, ${partner(index, shift)}]`,
    );
    writeFileSync(
      path.join(folder, "document.yaml"),
      `schema: 1
kind: worksheet
title: Pairs
subject: physics
level: { from: 9 }
topic: Pairs
items:
- part:
    id: pairs
    prompt: Match them.
    work: { matching: [${pairs.join(", ")}], label: Pairs }
`,
    );
    const { diagnostics, outputs } = await buildContent({
      cwd: root,
      variants,
      png: false,
    });
    expect(diagnostics).toEqual([]);
    const pdf = (variant: Variant) =>
      outputs.find((output) => output.variant === variant)?.pdf ?? "";
    return { root, pdf };
  };
  let original: Awaited<ReturnType<typeof built>>;
  let moved: Awaited<ReturnType<typeof built>>;
  beforeAll(async () => {
    vi.stubEnv("SHEETSMITH_REVISION", "1a2b3c4");
    vi.stubEnv("SHEETSMITH_DATE", "2026-01-31");
    original = await built(0);
    moved = await built(1);
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(content, { recursive: true, force: true });
  });

  it("other associations change no file a student gets", () => {
    const files = ({ root, pdf }: typeof original) => ({
      ir: path.join(root, "build/pairs/ir.student.json"),
      write: pdf("write"),
      compact: pdf("compact"),
    });
    const [before, after] = [files(original), files(moved)];
    expect(
      (["ir", "write", "compact"] as const).filter(
        (name) => !readFileSync(after[name]).equals(readFileSync(before[name])),
      ),
    ).toEqual([]);
  });

  it("the solution fills in the letters of the author's pairs, the key lists them", async () => {
    // In reading order: each prompt with its number and its box, then each candidate with its letter.
    const fieldOf = async ({ pdf }: typeof original, variant: Variant) =>
      (await taggedPages(pdf(variant)))
        .join(" ")
        .replace(/\s+/g, " ")
        .replace(/^.*Match them\. Pairs /, "")
        .trim();
    const student = await fieldOf(original, "write");
    expect(student).toMatch(
      /^1 \[Empty box\] QXONE 2 \[Empty box\] QXTWO 3 \[Empty box\] QXTHREE 4 \[Empty box\] QXFOUR A .+ B .+ C .+ D .+$/,
    );
    expect(await fieldOf(original, "compact")).toBe(student);
    const printed = [...student.matchAll(/ ([A-D]) \[?(QX[A-Z]+)/g)];
    expect(printed).toHaveLength(4);
    for (const [shift, sheet] of [original, moved].entries()) {
      const letters = prompts.map((_, index) => {
        const word = /QX[A-Z]+/.exec(partner(index, shift))?.[0];
        return printed.find((entry) => entry[2] === word)?.[1] ?? "none";
      });
      const boxes = [...letters];
      expect(await fieldOf(sheet, "solution")).toBe(
        student.replace(/\[Empty box\]/g, () => boxes.shift() ?? ""),
      );
      const key = (await pdfText(sheet.pdf("key"))).replace(/\s+/g, " ");
      expect(key).toContain(
        `a) ${letters.map((letter, index) => `${index + 1}: ${letter}`).join(", ")}`,
      );
    }
  });
});

/**
 * docs/specs/wordbank.md: neither the gaps' answers nor the order the author lists the words in reaches a student variant
 * through the word bank. As above, every build has the same stamp, and the files students get must not change by a byte
 * when only the answers do, or only the listing. The solution and the key are the positive control.
 */
describe("a word bank", () => {
  // The first two read the same and differ only in print, so their order must not fall back on the author's.
  const listed = [
    ...["QXRED", "'*QXRED*'", "QXBLUE"],
    ...["QXGREEN and more", "$QXG$", "QXPINK"],
  ];
  const sheets = {
    original: { words: listed, answers: ["QXRED", "QXBLUE", "QXONE"] },
    // The last word is in no bank: a bank that collected the answers would print it.
    answers: { words: listed, answers: ["QXPINK", "QXRED", "QXTWO"] },
    listing: {
      words: listed.toReversed(),
      answers: ["QXRED", "QXBLUE", "QXONE"],
    },
  };
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-wordbank-"));
  const file = (name: keyof typeof sheets, output: string) =>
    path.join(content, name, "build/bank", output);
  beforeAll(async () => {
    vi.stubEnv("SHEETSMITH_REVISION", "1a2b3c4");
    vi.stubEnv("SHEETSMITH_DATE", "2026-01-31");
    for (const [name, { words, answers }] of Object.entries(sheets)) {
      const folder = path.join(content, name, "documents/physics/bank");
      mkdirSync(folder, { recursive: true });
      cpSync(
        path.join(toolDir, "fixtures/content/sheetsmith.config.yaml"),
        path.join(content, name, "sheetsmith.config.yaml"),
      );
      const [first = "", second = "", third = ""] = answers;
      writeFileSync(
        path.join(folder, "document.yaml"),
        String.raw`schema: 1
kind: worksheet
title: Bank
subject: physics
level: { from: 9 }
topic: Bank
items:
- wordbank: { words: [${words.join(", ")}] }
- part:
    id: gaps
    prompt: 'First {{${first}}}, then {{${second}}} and $x = \gap{${third}}$.'
`,
      );
      const { diagnostics } = await buildContent({
        cwd: path.join(content, name),
        variants,
        png: false,
      });
      expect(diagnostics).toEqual([]);
    }
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(content, { recursive: true, force: true });
  });

  it.each(["answers", "listing"] as const)(
    "other %s change no file a student gets",
    (name) => {
      expect(
        ["ir.student.json", "bank.pdf", "bank-compact.pdf"].filter(
          (output) =>
            !readFileSync(file(name, output)).equals(
              readFileSync(file("original", output)),
            ),
        ),
      ).toEqual([]);
    },
  );

  it("the solution shows the same bank and the answers, the key only the answers", async () => {
    const textOf = async (output: string) =>
      (await pdfText(file("answers", output))).replace(/\s+/g, " ");
    const bank = /Word bank .*(?= a\) )/.exec(await textOf("bank.pdf"))?.[0];
    for (const word of listed) {
      expect(bank).toContain(/QX[A-Z]{2,}/.exec(word)?.[0] ?? "");
    }
    const solution = await textOf("bank-solution.pdf");
    expect(solution).toContain(bank);
    expect(solution).toContain("First QXPINK, then QXRED and");
    const key = await textOf("bank-key.pdf");
    expect(key).toContain("a) QXPINK; QXRED; ");
    expect(key).not.toContain("Word bank");
  });
});

/**
 * Reference example 1 (slice B6): per language, phrases that only one answer holds, by the part key that holds it,
 * written from the fixture by hand. Prose is found in the text layer; the LaTeX of a formula's answer in the bytes,
 * as the equation's alt text, after the backslash that the PDF string escapes.
 */
const examples: readonly {
  slug: string;
  needles: Readonly<Record<Kind, readonly string[]>>;
}[] = [
  {
    slug: "example-1",
    needles: {
      solution: [
        "keeps moving and only slows down",
        "Inserting the values",
        "the period grows from",
        "times two",
        "approx 0.889",
      ],
      result: [
        "It keeps its speed through",
        "The period doubles",
        "in the middle of the swing",
      ],
      answer: ["D*s^2/2"],
      hints: ["Insert the mass in kilograms"],
      mistakes: ["Forgetting the square root"],
      gaps: [
        "restoring force",
        "stronger",
        "kinetic energy",
        "frac{F}{s}",
        "tfrac{1}{2} D s^2",
      ],
    },
  },
  {
    slug: "example-1-de",
    needles: {
      solution: [
        "bewegt er sich weiter und wird erst langsamer",
        "Werte einsetzen",
        "Periode wächst von",
        "mal zwei",
        String.raw`mathord{,}889`,
      ],
      result: [
        "Er behält seine Geschwindigkeit",
        "Die Periode verdoppelt sich",
        "in der Mitte der Schwingung",
      ],
      answer: ["D*s^2/2"],
      hints: ["Setze die Masse in Kilogramm ein"],
      mistakes: ["Die Wurzel über dem Bruch vergessen"],
      gaps: [
        "Rückstellkraft",
        "stärker",
        "kinetische Energie",
        "frac{F}{s}",
        "tfrac{1}{2} D s^2",
      ],
    },
  },
];

describe("reference example 1", () => {
  // A content root of its own (the fixture content's config and the two documents), so this file never stages into
  // fixtures/content/build/ while the build test renders there.
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-leak-"));
  const fixtures = path.join(toolDir, "fixtures", "content");
  let built: BuildReport;
  beforeAll(async () => {
    cpSync(
      path.join(fixtures, "sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    for (const { slug } of examples) {
      const folder = path.join("documents", "physics", slug);
      cpSync(path.join(fixtures, folder), path.join(content, folder), {
        recursive: true,
      });
    }
    built = await buildContent({ cwd: content, variants, png: false });
  });
  afterAll(() => {
    rmSync(content, { recursive: true, force: true });
  });
  const pdf = (slug: string, variant: Variant) =>
    built.outputs.find(
      (output) => output.slug === slug && output.variant === variant,
    )?.pdf ?? "";

  it.each(
    examples.flatMap(({ slug, needles }) =>
      variants.map((variant) => ({ slug, needles, variant })),
    ),
  )(
    "$slug, $variant: holds no answer it may not show",
    async ({ slug, needles, variant }) => {
      expect(built.diagnostics).toEqual([]);
      const texts = forbidden[variant].flatMap((kind) => needles[kind]);
      expect(await occurrences(pdf(slug, variant), texts)).toEqual([]);
    },
  );

  // Positive controls: the student IR holds no needle, the PDFs that show an answer hold its needle, and the answer
  // spec's, the hint's and the mistake's, which no PDF shows, are spelt as in the full IR.
  it.each(examples)(
    "$slug: the student IR holds no needle, the solution and the key hold theirs",
    async ({ slug, needles }) => {
      const read = (file: string) =>
        readFileSync(path.join(content, "build", slug, file), "utf8");
      const student = read("ir.student.json");
      const all = Object.values(needles).flat();
      expect(all.filter((needle) => student.includes(needle))).toEqual([]);
      const missing = async (variant: Variant, kinds: readonly Kind[]) => {
        const texts = kinds.flatMap((kind) => needles[kind]);
        const found = await occurrences(pdf(slug, variant), texts);
        return texts.filter(
          (text) => !found.some((entry) => entry.startsWith(`${text} in`)),
        );
      };
      expect(await missing("solution", ["solution", "result", "gaps"])).toEqual(
        [],
      );
      expect(await missing("key", ["result", "gaps"])).toEqual([]);
      const full = read("ir.json");
      expect(
        [...needles.answer, ...needles.hints, ...needles.mistakes].filter(
          (needle) => !full.includes(needle),
        ),
      ).toEqual([]);
    },
  );
});
