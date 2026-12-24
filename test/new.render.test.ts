/**
 * Contract (docs/testing.md): what `sheetsmith new` writes into a fresh folder builds in every variant on one page,
 * on A4 and Letter, and its student copies hold no answer, in the text layer, the PDF bytes or the student IR. The
 * phrases are written from the starter by hand, each in words no prompt uses; the solution and key must show them.
 *
 * Mutation probe: appending a part's result to its prompt in the student form (`part` in `src/ir/student.ts`) makes
 * both languages fail.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, it, vi } from "vitest";

import { newDocument } from "../src/cli/new.ts";
import { buildContent } from "../src/render/build.ts";
import { variants } from "../src/schema/shared.ts";
import { foundForms, pdfBytes, pdfText } from "./pdf.ts";

const dir = mkdtempSync(path.join(tmpdir(), "sheetsmith new "));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

it.each([
  {
    lang: "en",
    results: ["cost 96 euros", "needs 3 tours", "takes 45 minutes"],
    solutions: ["Every student needs", "room for only 20", "Count back"],
  },
  {
    lang: "de",
    results: ["kostet 96 Euro", "braucht 3 F", "dauert 45 Minuten"],
    solutions: ["Jedes Kind braucht", "reichen nur", "noch einmal 25"],
  },
])(
  "the $lang starter builds and keeps its answers out of the student copies",
  async ({ lang, results, solutions }) => {
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    try {
      const args = ["maths/trip", "--root", lang, "--lang", lang];
      expect(newDocument(args, dir)).toBe(0);
    } finally {
      stdout.mockRestore();
    }
    const root = path.join(dir, lang);
    for (const paper of ["letter", "a4"] as const) {
      const report = await buildContent({
        cwd: root,
        variants,
        paper,
        png: false,
      });
      expect(report.diagnostics).toEqual([]);
      const answers = [...results, ...solutions];
      const shown = { write: [], compact: [], solution: answers, key: results };
      for (const { variant, pdf } of report.outputs) {
        const text = (await pdfText(pdf)).replace(/\s+/g, " ");
        const bytes = pdfBytes(pdf);
        expect(
          answers.filter(
            (answer) =>
              text.includes(answer) || foundForms(bytes, answer).length > 0,
          ),
        ).toEqual(shown[variant]);
      }
      expect(
        report.outputs.map(({ variant, layout }) => [variant, layout.pages]),
      ).toEqual(variants.map((variant) => [variant, 1]));
    }
    const student = readFileSync(
      path.join(root, "build", "trip", "ir.student.json"),
      "utf8",
    );
    expect(answersIn(student, [...results, ...solutions, '"correct"'])).toEqual(
      [],
    );
  },
);

const answersIn = (text: string, answers: readonly string[]): string[] =>
  answers.filter((answer) => text.includes(answer));
