/**
 * docs/specs/blanks.md: a student variant names each gap to fill in, in the document's language and at its place in the
 * tagged reading order, and prints nothing more for it. The expected order is written by hand from the document below.
 * It holds every way a gap is drawn: in a line, to the end of a line, as a whole cell, and in formulas, one of them made
 * of a gap alone. The cell without a gap, the lines to write on and the letters "gapslot" and "gapanswer" after a line
 * break in a formula are no gaps. The solution is the positive control: the answers stand where the student variants have
 * the label, in a formula each as a group in braces (B-07).
 * The label of writing space stays in compact and solution only when it holds a gap (B-06): before the starter, and in
 * the solution the first one before the worked solution, the next after it.
 *
 * Mutation probes, each reverted: leaving `gap-area` out of `gap-cell` (`typst/src/table.typ`) or of `math-slot`
 * (`typst/src/gaps.typ`), or passing `node.tex_blank` as the alt text (`typst/src/math.typ`), fails both languages.
 * So does passing `node.tex` as the alt text there, in the solution.
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import type { Variant } from "../src/schema/shared.ts";
import { pdfText, taggedPages } from "./pdf.ts";

const languages = [
  { lang: "en", label: "[blank]" },
  { lang: "de", label: "[Lücke]" },
];

const document = (lang: string) => String.raw`schema: 1
kind: worksheet
lang: ${lang}
title: QXTITLE
subject: physics
level: { from: 9 }
topic: QXTOPIC
items:
- part:
    id: gaps
    prompt: |
      QXSTART {{QXA | width=s}} and **{{QXB}}** then {{QXC | width=line}} QXNEXT

      $x^{2} + \gap{QXD}\,t = \frac{\gap[s]{QXE}}{3}$ or $\gap{\frac{1}{2}}$

      $$ \begin{aligned} a &= b^{\gap{QXF}} \\gapslot{1} \\gapanswer{2} \end{aligned} $$
    work:
    - table: { head: [H, I, J], rows: [[K, '{{QXG}}', ''], [L, 'M {{QXH | width=s}}', N]] }
    - { lines: 1, label: 'QXFIRST {{QXI}}' }
    - { code: 1, starter: QXCODE, label: 'QXSECOND $\gap{QXJ}$' }
    - lines: 2
    - { lines: 1, label: QXPLAIN }
    solution: QXEND
`;

const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-blanks-"));
let report: BuildReport;
beforeAll(async () => {
  cpSync(
    path.join(toolDir, "fixtures/content/sheetsmith.config.yaml"),
    path.join(content, "sheetsmith.config.yaml"),
  );
  for (const { lang } of languages) {
    const folder = path.join(content, "documents", "physics", lang);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, "document.yaml"), document(lang));
  }
  const variants = ["write", "compact", "solution"] as const;
  report = await buildContent({ cwd: content, variants, png: false });
});
afterAll(() => {
  rmSync(content, { recursive: true, force: true });
});

it.each(languages)(
  "$lang: each gap is named at its place in the reading order, and only there",
  async ({ lang, label }) => {
    expect(report.diagnostics).toEqual([]);
    const pdf = (variant: Variant) =>
      report.outputs.find(
        (output) => output.slug === lang && output.variant === variant,
      )?.pdf ?? "";
    const order = async (variant: Variant) =>
      (await taggedPages(pdf(variant)))
        .join(" ")
        .replace(/\s+/g, " ")
        .replace(/^.*(?=QXSTART)/, "")
        .trim();
    const student = [
      `QXSTART [${label}] and [${label}] then [${label}] QXNEXT`,
      String.raw`[x^{2} + ${label}\,t = \frac{${label}}{3}] or [${label}]`,
      String.raw`[\begin{aligned} a &= b^{${label}} \\gapslot{1} \\gapanswer{2} \end{aligned}]`,
      `H I J K [${label}] L M [${label}] N`,
      `QXFIRST [${label}] QXSECOND [${label}]`,
    ].join(" ");
    expect(await order("write")).toBe(`${student} 1 QXCODE QXPLAIN`);
    expect(await order("compact")).toBe(`${student} QXCODE`);
    // Not printed: the page's text has no label.
    expect(await pdfText(pdf("write"))).not.toContain(label.slice(1, -1));

    const solution = [
      "QXSTART QXA and QXB then QXC QXNEXT",
      String.raw`[x^{2} + {QXD}\,t = \frac{{QXE}}{3}] or [{\frac{1}{2}}]`,
      String.raw`[\begin{aligned} a &= b^{{QXF}} \\gapslot{1} \\gapanswer{2} \end{aligned}]`,
      "H I J K QXG L M QXH N QXFIRST QXI QXEND QXSECOND [{QXJ}]",
    ].join(" ");
    expect(await order("solution")).toBe(solution);
  },
);
