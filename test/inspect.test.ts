/**
 * Contract (docs/testing.md): `sheetsmith inspect` shows what a PDF holds where Sheetsmith's own PDFs have nothing, and
 * says what it could not read. The PDFs are written by hand, one without tags and one with nested marked content;
 * `handout.render.test.ts` runs the command on real student and teacher PDFs.
 */
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";

const bin = path.join(toolDir, "bin", "sheetsmith.mjs");
let cwd: string;

/** A PDF of `objects`, numbered from 1; the first is the catalog, the second the document information. */
function pdf(objects: readonly string[]): string {
  let file = "%PDF-1.7\n";
  const offsets = objects.map((body, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const size = objects.length + 1;
  return `${file}xref\n0 ${size}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size ${size} /Root 1 0 R /Info 2 0 R >>\nstartxref\n${file.length}\n%%EOF\n`;
}
const stream = (dict: string, content: string) =>
  `<< ${dict} /Length ${content.length} >>\nstream\n${content}\nendstream`;

beforeAll(() => {
  cwd = mkdtempSync(path.join(tmpdir(), "sheetsmith-inspect-"));
  mkdirSync(path.join(cwd, "folder"));
  writeFileSync(path.join(cwd, "broken.pdf"), "no PDF");
  writeFileSync(
    path.join(cwd, "sheet.pdf"),
    pdf([
      "<< /Type /Catalog /Pages 3 0 R /Metadata 7 0 R /Names << /EmbeddedFiles << /Names [(key.txt) 9 0 R] >> >> >>",
      "<< /Title (Sheet) /TeacherNote (custom info) >>",
      "<< /Type /Pages /Kids [4 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 3 0 R /MediaBox [0 0 300 300] /Contents 5 0 R /Resources << /Font << /F 6 0 R >> >> /Annots [8 0 R 10 0 R] >>",
      stream(
        "",
        "BT /F 12 Tf 20 280 Td (Header) Tj 0 -260 Td (Footer) Tj ET \u001b",
      ),
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      stream(
        "/Type /Metadata /Subtype /XML",
        '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description my:Remark="custom xmp"/></rdf:RDF></x:xmpmeta>',
      ),
      "<< /Type /Annot /Subtype /Link /Rect [0 0 9 9] /A << /S /URI /URI (https://example.org/a) >> >>",
      "<< /Type /Filespec /F (key.txt) /EF << >> >>",
      // Hidden (flag 2).
      "<< /Type /Annot /Subtype /Text /F 2 /Rect [0 0 9 9] /Contents (hidden note\\007) >>",
      "<< /Alt (f(g(y)) \\051) /ActualText <FEFF00B5009B> >>",
    ]),
    "latin1",
  );
});
afterAll(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const inspect = (...args: string[]) =>
  spawnSync(process.execPath, [bin, "inspect", ...args], {
    cwd,
    encoding: "utf8",
  });

it("shows custom metadata, hidden notes, attachments and missing tags, and leaves the folder as it was", () => {
  const before = readFileSync(path.join(cwd, "sheet.pdf"));
  const { status, stdout } = inspect("sheet.pdf", "--format", "json");
  expect(status).toBe(0);
  const report = JSON.parse(stdout) as { xmp: string[]; limits: string[] };
  expect(report).toMatchObject({
    properties: { Title: "Sheet" },
    customProperties: { TeacherNote: "custom info" },
    pages: [{ text: "Header\nFooter", readingOrder: null }],
    altTexts: ["f(g(y)) )"],
    actualTexts: ["µ\u009b"],
    annotations: [
      { type: "Link", target: "https://example.org/a" },
      { type: "Text", text: "hidden note\u0007" },
    ],
    attachments: ["key.txt"],
  });
  // No JSON parser needs the escape for U+009B, but a terminal reads the character as the start of a command.
  expect(stdout).not.toContain("\u009b");
  expect(report.xmp.join()).toContain('my:Remark="custom xmp"');
  expect(report.limits.join()).toContain("No tagged content");
  // As text, a control character is written out and never reaches the terminal, also in the file's own name.
  const odd = path.join(cwd, "odd\u001b[2J\n.pdf");
  renameSync(path.join(cwd, "sheet.pdf"), odd);
  const { stdout: text, stderr } = inspect(path.basename(odd));
  renameSync(odd, path.join(cwd, "sheet.pdf"));
  expect(text).toContain("hidden note\\u{7}");
  expect(text).toMatch(/^PDF: odd\\u\{1b\}\[2J\\u\{a\}\.pdf \(1 page\)\n/);
  // The reader warns about the unknown operator and quotes it.
  expect(stderr).toContain("\\u{1b}");
  expect(stderr).not.toContain("\u001b");
  expect(readdirSync(cwd).sort()).toEqual([
    "broken.pdf",
    "folder",
    "sheet.pdf",
  ]);
  expect(readFileSync(path.join(cwd, "sheet.pdf"))).toEqual(before);
});

it("keeps a tagged paragraph whole around nested content, without its artifacts", () => {
  writeFileSync(
    path.join(cwd, "tagged.pdf"),
    pdf([
      "<< /Type /Catalog /Pages 3 0 R /MarkInfo << /Marked true >> /StructTreeRoot 7 0 R >>",
      "<< /Title (Tagged) >>",
      "<< /Type /Pages /Kids [4 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 3 0 R /MediaBox [0 0 600 300] /Contents 5 0 R /StructParents 0 /Resources << /Font << /F 6 0 R >> >> >>",
      stream(
        "",
        [
          "BT /F 12 Tf 20 280 Td /P << /MCID 0 >> BDC (BEFORE) Tj",
          "/Span << /ActualText <FEFF00A0> >> BDC (-INSIDE-) Tj EMC (BETWEEN) Tj",
          "/Artifact BMC (HIDDEN) Tj /Span << /Lang (en) >> BDC (DEEP) Tj EMC (HIDDEN) Tj EMC",
          "(-AFTER) Tj EMC (UNTAGGED) Tj 0 -40 Td",
          "/P << /MCID 1 >> BDC (NEXT) Tj EMC ET",
        ].join("\n"),
      ),
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      "<< /Type /StructTreeRoot /K [8 0 R 9 0 R] /ParentTree << /Nums [0 [8 0 R 9 0 R]] >> >>",
      "<< /Type /StructElem /S /P /P 7 0 R /Pg 4 0 R /K 0 >>",
      "<< /Type /StructElem /S /P /P 7 0 R /Pg 4 0 R /K 1 >>",
    ]),
    "latin1",
  );
  const { stdout } = inspect("tagged.pdf");
  rmSync(path.join(cwd, "tagged.pdf"));
  expect(stdout).toContain(
    "tagged reading order, [alt text]\n  BEFORE-INSIDE-BETWEEN-AFTER NEXT\n",
  );
  // A replacement text of one no-break space can be seen.
  expect(stdout).toContain('Actual texts\n  - "\\u{a0}"\n');
});

it.each([
  [2, []],
  [2, ["sheet.pdf", "sheet.pdf"]],
  [2, ["sheet.pdf", "--format", "x\u001b[2Jml"]],
  [2, ["https://example.org/sheet.pdf"]],
  [1, ["missing\u001b[2J.pdf"]],
  [1, ["folder"]],
  [1, ["broken.pdf"]],
])("exits with %i and no report for %j", (code, args) => {
  const { status, stdout, stderr } = inspect(...args);
  expect([status, stdout]).toEqual([code, ""]);
  // The reason is in words, also for a missing file.
  expect(stderr).toMatch(
    code === 2
      ? /^sheetsmith inspect: ./m
      : /^inspect\/unreadable cannot read .+: .+ .+\n {2}hint: ./m,
  );
  // An argument with a control character is quoted with that character written out.
  expect(stderr.includes("\\u{1b}[2J")).toBe(args.join().includes("\u001b"));
  expect(stderr).not.toContain("\u001b");
});
