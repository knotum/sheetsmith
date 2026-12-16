/**
 * Contract (docs/testing.md): no answer in a student variant, in the text layer or the PDF bytes; no solution in the
 * key (spec: _Rules of the arc_, slice A6). `fixtures/render/leak/` holds one document whose solution, result,
 * answer, hints and mistakes carry sentinel words; it is built in all four variants, and each PDF must contain none
 * of the sentinels its variant may not show: write and compact none at all, key no solution, answer, hint or
 * mistake, solution no answer, hint or mistake. The student IR that write and compact read must hold none either.
 *
 * A search that finds nothing proves nothing on its own, so the last test runs the same searches where the sentinels
 * belong: the solution's text and result in the solution's text layer, its two headings in its bytes (the outline),
 * one as an ASCII literal and one, with an en dash, as UTF-16BE in hex, its formulas in its bytes as well (the
 * equations' alt text, slice B1); the result in the key.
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
  solution: ["QXSOLTEXT", "QXSOLLIST", "QXSOLMATH", "QXHEADASCII", "QXHEADUTF"],
  result: ["QXRESULT", "QXRESMATH"],
  answer: ["QXANSWER", "QXUNIT"],
  hints: ["QXHINT"],
  mistakes: ["QXMISTAKE"],
};
type Kind = keyof typeof sentinels;

/** What each variant must not contain (spec: _Rules of the arc_). */
const forbidden: Record<Variant, readonly Kind[]> = {
  write: ["solution", "result", "answer", "hints", "mistakes"],
  compact: ["solution", "result", "answer", "hints", "mistakes"],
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
      ...[...sentinels.solution, ...sentinels.result].map(
        (text) => `${text} in the text layer`,
      ),
      "QXHEADASCII in the bytes as ASCII",
      "QXHEADUTF in the bytes as UTF-16BE in hex",
      "QXSOLMATH in the bytes as ASCII",
      "QXRESMATH in the bytes as ASCII",
    ]),
  );
  expect(await occurrences(pdfOf("key"), sentinels.result)).toContain(
    "QXRESULT in the text layer",
  );
});
