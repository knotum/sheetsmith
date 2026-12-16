/**
 * Contracts (docs/testing.md): "The PDF shows the document's text in order" (tree-equals-PDF, slice A5), "Same
 * input, same bytes" (slice A6) and "Nothing silently lost" (a refused document, a Typst warning, a missing font, an
 * oversize part). The fixture content root is built once with the pinned Typst; every PDF's body text (between the
 * theme's top and bottom margin) must equal the text its IR gives for that variant, word by word. A document with a
 * node the renderer cannot draw yet must fail with `render/not-implemented` and leave no PDF, not even one of an
 * earlier build.
 *
 * The expected text is written here from the spec's tables (_Page layout_, _Output variants_), not taken from the
 * renderer: header fields in the student variants, the eyebrow (kind · subject · unit, or the variant's name), the
 * title, then - except in the key - the lead, the given values and each problem's header, given values and items: a
 * part's label and prompt, then the labels of its work fields in write, its solution and result in solution. A text
 * gap prints nothing in write and compact (its blank) and its answer in solution. The key has, after the title, a
 * line for a problem that owns gaps before its first part, "1" and their answers, then one line per part with a
 * result or gaps: "1 a)" (or "a)"), the result and the answers, separated by "; " (`rope`, the text gap fixture).
 * Answer specs, hints and mistakes are in no variant. The footer of every page holds the expanded credits template, the variant's name in solution
 * and key only, the revision stamp and the page counters.
 *
 * Formulas (slice B1): `fall`, the math fixture, builds with the vendored mitex and the default theme's math font, and
 * its PDFs show no LaTeX: no `\`, `$` or `{{` in the text layer.
 *
 * Gaps (slice B2): the layout markers around each blank and slot of `coil`, the gap fixture, measure its size, and
 * the blanks of two consecutive lines lie one gap line pitch apart.
 *
 * Tables and notes (slice B4): `swing` holds both as plain text, so its PDFs are compared word by word like the others:
 * a note's kind and title, then its text; "Table n" and the caption above a table, then its head and its rows, a
 * transposed table head entry by head entry with its values. `stretch`, the table fixture, has a table longer than a
 * page whose head is printed again on the next page, decimal columns whose separators stand one above another, and a
 * transposed series printed row by row; a table row, a head or a note taller than a page, and a gap or decimal numbers
 * wider than their cell, fail with `layout/oversize` (`fixtures/render/refused/`, `tall` and `narrow`).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, expect, it } from "vitest";

import type { SourceLocation } from "../src/errors.ts";
import type { Ir, IrItem, IrSolutionItem } from "../src/ir/schema.ts";
import { toolPaths } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import { gapsOf } from "../src/ir/gaps.ts";
import { gapBoxes } from "../src/render/layout.ts";
import { variants, type Variant } from "../src/schema/shared.ts";
import type { InlineNode, InlineRoot, TextRoot } from "../src/text/nodes.ts";
import {
  bodyPages,
  bodyText,
  footerTexts,
  pdfText,
  textRuns,
  words,
  type TextRun,
} from "./pdf.ts";

const root = path.join(toolPaths.themes, "..", "fixtures", "content");
const tokens = JSON.parse(
  readFileSync(path.join(toolPaths.themes, "default", "tokens.json"), "utf8"),
) as {
  page: { margin: { top: string; bottom: string } };
  header: { fields: string[] };
};
const margin = {
  top: Number.parseFloat(tokens.page.margin.top),
  bottom: Number.parseFloat(tokens.page.margin.bottom),
};

const refused = ["slit"];

let report: BuildReport;
beforeAll(async () => {
  // The outputs of an earlier build that a refused document must not keep.
  for (const slug of refused) {
    mkdirSync(path.join(root, "build", slug), { recursive: true });
    writeFileSync(path.join(root, "build", slug, `${slug}.pdf`), "stale");
  }
  report = await buildContent({ cwd: root, variants, png: false });
});

/** What `variant` prints of a text gap: its answer in solution; in write and compact a blank, which reads as a space. */
const gapText = (answer: string, variant: Variant): string =>
  variant === "solution" ? answer : " ";

const inline = (nodes: readonly InlineNode[], variant: Variant): string =>
  nodes
    .map((node) => {
      if (node.type === "text" || node.type === "code") return node.value;
      if (node.type === "gap") return gapText(node.answer, variant);
      if (node.type === "ref") return node.label;
      if ("children" in node) return inline(node.children, variant);
      throw new Error(`${node.type} is not rendered in slice A6`);
    })
    .join("");
const inlineText = (root: InlineRoot, variant: Variant): string =>
  inline(root.children, variant);
const text = (root: TextRoot, variant: Variant): string[] =>
  root.children.flatMap((block) => {
    if (block.type === "paragraph") return [inline(block.children, variant)];
    if (block.type === "list") {
      return block.items.map(
        (item, index) =>
          `${block.ordered ? `${index + 1}.` : "•"} ${inline(item, variant)}`,
      );
    }
    throw new Error("display math is not rendered in slice A6");
  });
const given = (
  entries: Ir["meta"]["given"],
  labels: Ir["labels"],
  variant: Variant,
) =>
  entries === undefined
    ? []
    : [
        labels.given ?? "",
        ...entries.map(
          ({ label, value }) =>
            `${inlineText(label, variant)}: ${inlineText(value, variant)}`,
        ),
      ];
/**
 * A text item, a heading, a note (its kind's label, " · " and its title, then its text) or a table: "Table n" and its
 * caption above it, then its head and its rows; transposed, each head entry with its values across.
 */
const block = (
  entry: IrItem | IrSolutionItem,
  variant: Variant,
  labels: Ir["labels"],
): string[] => {
  if (entry.type === "text") return text(entry.content, variant);
  if (entry.type === "heading") return [inlineText(entry.content, variant)];
  if (entry.type === "note") {
    const title = entry.title && `· ${inlineText(entry.title, variant)}`;
    return [
      [labels[`note.${entry.kind}`], title].filter(Boolean).join(" "),
      ...text(entry.text, variant),
    ];
  }
  if (entry.type === "table") {
    const caption = [
      "number" in entry ? `${labels.table ?? ""} ${entry.number}` : "",
      entry.caption === undefined ? "" : inlineText(entry.caption, variant),
    ];
    const printed = entry.transpose
      ? entry.head.map((head, index) => [
          head,
          ...entry.rows.flatMap((row) => row[index] ?? []),
        ])
      : [entry.head, ...entry.rows];
    return [
      ...caption,
      ...printed.map((row) =>
        row.map((cell) => inlineText(cell, variant)).join(" "),
      ),
    ];
  }
  return [];
};
const item = (entry: IrItem, variant: Variant, labels: Ir["labels"]) => {
  if (entry.type !== "part") return block(entry, variant, labels);
  const lines = [`${entry.label})`, ...text(entry.prompt, variant)];
  if (variant === "write") {
    for (const { label } of entry.work) {
      if (label !== undefined) lines.push(inlineText(label, variant));
    }
  }
  if (variant === "solution") {
    lines.push(
      ...(entry.solution ?? []).flatMap((part) => block(part, variant, labels)),
    );
    if (entry.result !== undefined) {
      lines.push(inlineText(entry.result, variant));
    }
  }
  return lines;
};

/**
 * The key (spec: _Key layout_, _Gaps_): a line for a problem that owns gaps before its first part, "1" (nothing in a
 * document written with items) and the answers; then a line per part with a result or gaps, "1 a)" and the result
 * and the answers of the gaps it owns, in document order, separated by "; ".
 */
function keyLines(ir: Ir): string[] {
  const answers = (owner: string) =>
    [...gapsOf(ir)].flatMap((gap) => {
      if (gap.kind === "math") throw new Error("math is not read as text");
      return gap.owner === owner ? [gap.answer] : [];
    });
  const lines: string[] = [];
  for (const problem of ir.problems) {
    const number = ir.meta.shorthand ? "" : `${problem.number}`;
    const own = answers(problem.id);
    if (own.length > 0) lines.push(number, own.join("; "));
    for (const entry of problem.items) {
      if (entry.type !== "part") continue;
      const shown = [
        ...(entry.result === undefined
          ? []
          : [inlineText(entry.result, "key")]),
        ...answers(entry.id),
      ];
      if (shown.length > 0) {
        lines.push(`${number} ${entry.label})`, shown.join("; "));
      }
    }
  }
  return lines;
}

function expected(ir: Ir, variant: Variant): string {
  const { meta, labels } = ir;
  const student = variant === "write" || variant === "compact";
  const lines = student
    ? (meta.header_fields ?? tokens.header.fields).map(
        (field) => labels[`header.${field}`] ?? "",
      )
    : [];
  const eyebrow = student
    ? [labels[`kind.${meta.kind}`], labels.subject, meta.unit]
    : [labels[`variant.${variant}`]];
  lines.push(eyebrow.filter(Boolean).join(" · ").toUpperCase(), meta.title);
  if (variant === "key") return [...lines, ...keyLines(ir)].join("\n");
  lines.push(...(meta.lead === undefined ? [] : text(meta.lead, variant)));
  lines.push(...given(meta.given, labels, variant));
  for (const problem of ir.problems) {
    if (!meta.shorthand) {
      lines.push(
        `${labels.problem ?? ""} ${problem.number}`,
        ...(problem.title === undefined ? [] : [`· ${problem.title}`]),
        problem.source ?? "",
      );
    }
    lines.push(...given(problem.given, labels, variant));
    lines.push(
      ...problem.items.flatMap((entry) => item(entry, variant, labels)),
    );
  }
  return lines.join("\n");
}

const rendered = ["pendulum", "ramp", "spring", "rope", "lever", "swing"];

it.each(
  rendered.flatMap((slug) => variants.map((variant) => ({ slug, variant }))),
)(
  "$slug, $variant: the PDF shows its IR's text in order",
  async ({ slug, variant }) => {
    const output = report.outputs.find(
      (candidate) => candidate.slug === slug && candidate.variant === variant,
    );
    expect(output).toBeDefined();
    const ir = JSON.parse(
      readFileSync(path.join(root, "build", slug, "ir.json"), "utf8"),
    ) as Ir;
    expect(words(await bodyText(output?.pdf ?? "", margin))).toEqual(
      words(expected(ir, variant)),
    );
  },
);

// The footer of spring on every page: the credits line "{license} · {authors}" with the config's licence and the
// document's authors, the variant's name only in solution and key (spec: _Output variants_), the stamp
// of the document folder's last commit (a "+" while it has uncommitted changes) and "Page n / N".
const variantName: Record<Variant, string> = {
  write: "",
  compact: "",
  solution: "Solution ·",
  key: "Answer key ·",
};

it.each(variants)(
  "spring, %s: the footer shows the credits, the stamp, the page and the variant's name only where it belongs",
  async (variant) => {
    const output = report.outputs.find(
      (candidate) =>
        candidate.slug === "spring" && candidate.variant === variant,
    );
    expect(output).toBeDefined();
    const footers = await footerTexts(output?.pdf ?? "", margin);
    expect(footers.length).toBeGreaterThan(0);
    footers.forEach((footer, index) => {
      const pattern = [
        "MIT · Sheetsmith fixtures",
        variantName[variant],
        String.raw`[0-9a-f]{7,}\+? · \d{4}-\d{2}-\d{2}`,
        `Page ${index + 1} / ${footers.length}`,
      ]
        .filter((part) => part !== "")
        .join(" ");
      expect(words(footer).join(" ")).toMatch(new RegExp(`^${pattern}$`));
    });
  },
);

const place = (location: SourceLocation | undefined): string =>
  location === undefined
    ? ""
    : `${path.relative(root, location.file)}:${location.line}:${location.column}`;

it("only the document with a figure fails, with render/not-implemented and no PDF", () => {
  expect(
    [...new Set(report.outputs.map((output) => output.slug))].sort(),
  ).toEqual([...rendered, "fall", "coil", "line", "stretch"].sort());
  expect(new Set(report.diagnostics.map(({ code }) => code))).toEqual(
    new Set(["render/not-implemented"]),
  );
  const at = report.diagnostics.map(({ location }) => place(location));
  // The figures of slit, also the one in a solution; their references are drawn (slice B3), the figures are not yet
  // (slice B5).
  expect(at).toEqual(
    ["23:11", "48:11", "62:13", "75:11"].map(
      (place) => `documents/physics/slit/document.yaml:${place}`,
    ),
  );
  for (const slug of refused) {
    expect(readdirSync(path.join(root, "build", slug))).toEqual(["ir.json"]);
  }
});

// Spec, slice B1 _Tests_: no LaTeX reaches the page; and no gap syntax, text or math (slice B2).
it.each(["fall", "coil"])(
  "%s, every variant: the PDF text holds no \\, $ or {{",
  async (slug) => {
    const outputs = report.outputs.filter((output) => output.slug === slug);
    expect(outputs.map(({ variant }) => variant)).toEqual(variants);
    for (const { pdf } of outputs) {
      const text = await pdfText(pdf);
      expect(text).toMatch(/\S/);
      expect(text).not.toMatch(/\\|\$|\{\{/);
    }
  },
);

it("a theme whose fonts/ lacks a family it names fails with typst/warning and leaves no PDF", async () => {
  const fixture = path.join(root, "..", "render", "missing-font");
  const failed = await buildContent({
    cwd: fixture,
    variants: ["write"],
    png: false,
  });
  expect(failed.outputs).toEqual([]);
  expect(new Set(failed.diagnostics.map(({ code }) => code))).toEqual(
    new Set(["typst/warning"]),
  );
  // Reported at the font token that names the family, not inside Sheetsmith's package.
  expect(failed.diagnostics).toContainEqual(
    expect.objectContaining({
      message: expect.stringContaining(
        '"no such sans" of the token font.body',
      ) as string,
      location: {
        file: path.join(fixture, "theme", "tokens.json"),
        line: 8,
        column: 21,
      },
    }),
  );
  expect(
    readdirSync(path.join(fixture, "build", "pendulum")).filter((file) =>
      file.endsWith(".pdf"),
    ),
  ).toEqual([]);
});

// ramp's part 1 c) would fit below the sketch of 1 b) with its prompt alone, not with its six writing lines: in write
// the prompt moves to the next page with them (spec: _Page breaking_).
it("ramp, write: a part that does not fit below another starts on the next page with its first field", async () => {
  const output = report.outputs.find(
    (candidate) => candidate.slug === "ramp" && candidate.variant === "write",
  );
  const pages = await bodyPages(output?.pdf ?? "", margin);
  const prompt = "Mark where the cart is fastest.";
  expect(pages.map((page) => words(page).join(" ").includes(prompt))).toEqual([
    false,
    true,
  ]);
});

const stretchPdf = (variant: Variant): string => {
  const output = report.outputs.find(
    (candidate) =>
      candidate.slug === "stretch" && candidate.variant === variant,
  );
  if (output === undefined) throw new Error(`no ${variant} PDF of stretch`);
  return output.pdf;
};

// Slice B4 _Acceptance_: a table longer than a page repeats its head. Table 1 of stretch holds forty readings; the
// page with its last reading is the one after the page with its first, and it starts with the head again.
it.each(["write", "compact", "solution"] as const)(
  "stretch, %s: a table longer than a page repeats its head on the next page",
  async (variant) => {
    const pages = (await bodyPages(stretchPdf(variant), margin)).map((page) =>
      words(page).join(" "),
    );
    const head = "Reading Load in N Extension in cm";
    const first = pages.findIndex((page) =>
      page.includes(`${head} 1 0.5 1.25 2 1.0 2.5`),
    );
    expect(first).toBeGreaterThanOrEqual(0);
    expect(pages.findIndex((page) => page.includes("40 20.0 50"))).toBe(
      first + 1,
    );
    expect(pages[first + 1]).toMatch(new RegExp(`^${head} \\d+ `));
  },
);

// Slice B4 _Acceptance_: decimal-aligned tables render. pdf.js reads a decimal cell of Table 1 as two runs, the part
// before the separator and the rest. Its extension column mixes 1.25, 2.5 and 5, so only alignment on the separator
// gives the integer part of every reading the same right edge; a right- or left-aligned column would not.
it("stretch, write: the decimal columns of a table align on the separator", async () => {
  const lines = new Map<string, TextRun[]>();
  for (const run of await textRuns(stretchPdf("write"))) {
    const key = `${run.page} ${run.y.toFixed(1)}`;
    lines.set(key, [...(lines.get(key) ?? []), run]);
  }
  // A reading's line: the reading, the load's integer part and decimals, the extension's integer part (and decimals).
  const readings = [...lines.values()].filter(
    ([reading, ...cells]) =>
      reading !== undefined &&
      `${cells[0]?.str ?? ""}${cells[1]?.str ?? ""}` ===
        (Number(reading.str) * 0.5).toFixed(1),
  );
  expect(readings).toHaveLength(40);
  const rightEdge = (run: TextRun | undefined) =>
    ((run?.x ?? 0) + (run?.width ?? 0)).toFixed(2);
  for (const cell of [1, 3]) {
    expect(new Set(readings.map((line) => rightEdge(line[cell])))).toHaveLength(
      1,
    );
  }
});

// Slice B4 _Acceptance_: transposed tables render. Table 2 of stretch prints each head entry as a row with its values
// across, so its text reads row by row: the lengths, then the periods.
it("stretch, write: a transposed table prints each head entry as a row", async () => {
  expect(
    words(await bodyText(stretchPdf("write"), margin)).join(" "),
  ).toContain(
    "Length in m 0.25 0.50 1.00 1.5 2.00 Period in s 1.00 1.42 2.01 2.46 2.84",
  );
});

it("two builds of ramp give the same bytes in every variant", async () => {
  const first = report.outputs
    .filter((output) => output.slug === "ramp")
    .map((output) => readFileSync(output.pdf));
  expect(first).toHaveLength(variants.length);
  const again = await buildContent({
    cwd: root,
    slug: "ramp",
    variants,
    png: false,
  });
  expect(again.diagnostics).toEqual([]);
  expect(again.outputs.map((output) => readFileSync(output.pdf))).toEqual(
    first,
  );
});

// fixtures/render/refused/: oversize, whose part is taller than a page with its first field, widegap, whose gaps are
// wider than the text column (slice B2), tall, whose table row, table head and note are each taller than a page, and
// narrow, whose gaps and decimal numbers are wider than their cells or the page and whose auto column has no room
// (slice B4), and fill, whose field of size fill comes with slice C2. None may leave a PDF of a failed variant; the
// variants of oversize without its field, of tall and narrow without their body (key), and of widegap without
// blanks, build.
it("an oversize part or gap fails with layout/oversize at its place, a fill field with render/not-implemented", async () => {
  const fixture = path.join(root, "..", "render", "refused");
  const built = await buildContent({ cwd: fixture, variants, png: false });
  const found = built.diagnostics.map(({ code, message, location }) => ({
    code,
    message,
    at: `${path.relative(fixture, location?.file ?? "")}:${location?.line ?? 0}:${location?.column ?? 0}`,
  }));
  expect(found).toEqual([
    {
      code: "render/not-implemented",
      message: expect.stringContaining("a work field of size fill") as string,
      at: "documents/physics/fill/document.yaml:15:11",
    },
    // The caption's gap at the caption, although it is written after the head and the rows; each gap in a cell, and
    // the decimal numbers of the transposed series once, at the cell; the gap cell of the series, drawn before the
    // wide gap, is not reported. The auto column left no room by widths, once, at its head entry.
    ...["write", "compact", "solution"]
      .flatMap((variant) => [
        ...(variant === "solution"
          ? []
          : [
              [
                "18:16",
                "a gap 200 mm wide runs off the right edge of the page",
              ],
              ["22:20", "a gap 80 mm wide in cell 2 of row 1 of table 1"],
              ["28:20", "a gap 80 mm wide in cell 2 of row 1 of table 2"],
            ]),
        ["28:12", "the numbers of head entry 1 of table 2"],
        ["43:40", "head entry 3 of table 3 is left no room"],
      ])
      .map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringContaining(message ?? "") as string,
        at: `documents/physics/narrow/document.yaml:${at ?? ""}`,
      })),
    {
      code: "layout/oversize",
      message: expect.stringContaining(
        'part "series" does not fit in write',
      ) as string,
      at: "documents/physics/oversize/document.yaml:10:7",
    },
    // The row at its list of cells, the head at its list, the note at its map; the row below the tall head is not
    // reported. The key prints none of them.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["15:11", "row 1 of table 1"],
        ["17:13", "the head of table 2"],
        ["22:7", "the note"],
      ].map(([at, what]) => ({
        code: "layout/oversize",
        message: `${what ?? ""} is taller than a page in ${variant}`,
        at: `documents/physics/tall/document.yaml:${at ?? ""}`,
      })),
    ),
    // The text gap in the prompt, then the math gap in the field's label, which compact does not print.
    ...[
      ["write", "12:15"],
      ["write", "14:13"],
      ["compact", "12:15"],
    ].map(([variant, at]) => ({
      code: "layout/oversize",
      message: `a gap 300 mm wide runs off the right edge of the page in ${variant ?? ""}`,
      at: `documents/physics/widegap/document.yaml:${at ?? ""}`,
    })),
  ]);
  expect(
    built.outputs.map(({ slug, variant }) => `${slug}, ${variant}`),
  ).toEqual([
    "narrow, key",
    "oversize, compact",
    "oversize, solution",
    "oversize, key",
    "tall, key",
    "widegap, solution",
    "widegap, key",
  ]);
  expect(
    readdirSync(path.join(fixture, "build", "oversize")).filter((file) =>
      file.endsWith(".pdf"),
    ),
  ).not.toContain("oversize.pdf");
});

// Spec, slice B2 _Tests_: the markers around each gap of coil in write measure its width, and a math slot's height,
// within 0.5 mm of the spec's sizes (_Gaps_, "Sizes"; the default theme's tokens): s 25 mm, m 45 mm, l 80 mm, a
// length as written, a math slot at least 12 × 8 mm, also in an exponent; a gap of width line ends at the text
// area's right edge. Written from the fixture by hand, in document order.
const MM = 72 / 25.4;
const gapSizes: {
  gap: string;
  kind: "text" | "math";
  width: number | "line";
  height?: number;
}[] = [
  { gap: "self-induction, l", kind: "text", width: 80 },
  { gap: "-L \\cdot \\dot I, m", kind: "math", width: 45, height: 8 },
  { gap: "against, m", kind: "text", width: 45 },
  { gap: "henry, s", kind: "text", width: 25 },
  { gap: "V s, 15mm", kind: "math", width: 15, height: 8 },
  { gap: "H in a field label, 60mm", kind: "text", width: 60 },
  { gap: "10 V in display math, 30mm", kind: "math", width: 30, height: 8 },
  { gap: "2 in an exponent, 5mm", kind: "math", width: 12, height: 8 },
  { gap: "in its magnetic field, line", kind: "text", width: "line" },
  { gap: "not in a charge, line", kind: "text", width: "line" },
];

const coilWrite = () => {
  const output = report.outputs.find(
    (candidate) => candidate.slug === "coil" && candidate.variant === "write",
  );
  if (output === undefined) throw new Error("no write PDF of coil");
  return { boxes: gapBoxes(output.layout), area: output.layout.area };
};

it.each(gapSizes.map((row, index) => ({ ...row, index })))(
  "coil, write: the gap $gap measures its size",
  ({ index, kind, width, height }) => {
    const { boxes, area } = coilWrite();
    expect(boxes).toHaveLength(gapSizes.length);
    const box = boxes[index];
    expect(box?.kind).toBe(kind);
    const right = (box?.x ?? 0) + (box?.width ?? 0);
    if (width === "line")
      expect(Math.abs(right - area.right)).toBeLessThan(0.5 * MM);
    else expect(Math.abs((box?.width ?? 0) / MM - width)).toBeLessThan(0.5);
    if (height !== undefined) {
      expect(Math.abs((box?.height ?? 0) / MM - height)).toBeLessThan(0.5);
    }
  },
);

// The last two gaps of coil each end their line; the second starts the next line, one gap line pitch (8 mm, token
// space.gap-line-pitch) below the first.
it("coil, write: a paragraph with gaps has a line pitch of 8 mm", () => {
  const { boxes } = coilWrite();
  const [first, second] = boxes.slice(-2);
  expect(Math.abs(((second?.y ?? 0) - (first?.y ?? 0)) / MM - 8)).toBeLessThan(
    0.5,
  );
});
