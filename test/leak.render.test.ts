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
 * (except the field label's, which only write prints), the math gaps' also in its bytes (the alt text of an equation
 * with answers), and every answer in the key's text layer.
 *
 * Slice B4 adds gap cells in a table (a cell that is exactly one gap, which write and compact print as an empty cell,
 * one with a size, a gap inside a cell's text, a math gap), held to the same rules as every other gap, and a table and
 * a note in a solution, held to the solution's.
 *
 * Slice B5 adds a gap in a figure's caption and one beside a side block's figure, held to the rules of every gap, and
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
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import { variants, type Variant } from "../src/schema/shared.ts";
import { foundForms, pdfBytes, pdfText } from "./pdf.ts";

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
  ],
  result: ["QXRESULT", "QXRESMATH", "QXRESSIDE"],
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
    "QXGAPFIGSIDE",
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
  const layer = (await pdfText(pdf)).replace(/\s+/g, "");
  const bytes = pdfBytes(pdf);
  return texts.flatMap((text) => [
    ...(layer.includes(text) ? [`${text} in the text layer`] : []),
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
        .filter((text) => text !== "QXSOLFIGALT")
        .map((text) => `${text} in the text layer`),
      "QXSOLFIGALT in the bytes as ASCII",
      "QXHEADASCII in the bytes as ASCII",
      "QXHEADUTF in the bytes as UTF-16BE in hex",
      "QXSOLMATH in the bytes as ASCII",
      "QXRESMATH in the bytes as ASCII",
    ]),
  );
  expect(await occurrences(pdfOf("key"), sentinels.result)).toContain(
    "QXRESULT in the text layer",
  );

  const shownGaps = sentinels.gaps.filter((text) => text !== "QXGAPLABEL");
  const mathGaps = ["QXGAPMATH", "QXGAPWIDE", "QXGAPDISPLAY", "QXGAPCELLMATH"];
  expect(await occurrences(pdfOf("solution"), sentinels.gaps)).toEqual(
    expect.arrayContaining([
      ...shownGaps.map((text) => `${text} in the text layer`),
      ...mathGaps.map((text) => `${text} in the bytes as ASCII`),
    ]),
  );
  expect(await occurrences(pdfOf("key"), sentinels.gaps)).toEqual(
    expect.arrayContaining(
      sentinels.gaps.map((text) => `${text} in the text layer`),
    ),
  );
});
