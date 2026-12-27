/**
 * Contracts (docs/testing.md): "The PDF shows the document's text in order" (tree-equals-PDF, slice A5), "Same
 * input, same bytes" (slice A6) and "Nothing silently lost" (a refused document, a Typst warning, a missing font, an
 * oversize part). The fixture content root is built once with the pinned Typst; every PDF's body text (between the
 * theme's top and bottom margin) must equal the text its IR gives for that variant, word by word. A document that is
 * refused leaves no PDF, not even one of an earlier build (`fixtures/render/refused/`).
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
 *
 * Figures (slice B5): `slit` shows "Figure n" and the caption below each numbered figure, a figure row's captions
 * after its figures, a side block's left column before its right one, and a figure in a solution with its caption
 * only; its SVGs hold no text, so its PDFs are compared word by word. `sketches`, the figure fixture, has labels in
 * its SVGs, so only its key is compared: the parts beside a side block's figure are listed like any other, with the
 * gaps they own. Built with the default and the `_test` theme, its staged SVGs hold each theme's colours and fonts in
 * place of the sentinels, and its PDFs embed the theme's fonts. A figure, a figure row or a side block taller than a
 * page, and a gap wider than its column, fail with `layout/oversize` (`tall`, `narrow`); a figure whose font the theme
 * lacks with `render/missing-font` (`foreign`), and one Typst cannot read with `render/figure-file` (`broken`). A word,
 * formula or inline code wider than its table cell or side column fails with `layout/oversize` (`wideword`, #34).
 *
 * Locales and fonts (slice B6): every font a PDF of the fixture content root embeds is a file of the theme's `fonts/`;
 * `glyphs`, in German, keeps Greek letters, µ, Ω, °, −, ×, ·, „“ and ß in its text layer, set in the body font with
 * no fallback font; reference example 1 in German (`example-1-de`) aligns its decimal columns on the decimal comma,
 * and both languages of the example build with Typst holding them to PDF/UA-1.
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
import { beforeAll, expect, it } from "vitest";

import type { SourceLocation } from "../src/errors.ts";
import type {
  Ir,
  IrFigure,
  IrItem,
  IrSide,
  IrSideItem,
  IrSolutionItem,
  IrWorkTable,
} from "../src/ir/schema.ts";
import { toolPaths } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import { gapsOf } from "../src/ir/gaps.ts";
import { gapBoxes } from "../src/render/layout.ts";
import { variants, type Variant } from "../src/schema/shared.ts";
import type { InlineNode, InlineRoot, TextRoot } from "../src/text/nodes.ts";
import {
  bodyPages,
  bodyText,
  embeddedFonts,
  footerTexts,
  pageSizes,
  pdfBytes,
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

let report: BuildReport;
beforeAll(async () => {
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
      if (node.type === "ref") return node.printed;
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
/** A table's head and rows, transposed each head entry with its values; an empty cell and an open table's rows are no text. */
const tableText = (
  { head, rows, transpose }: IrWorkTable,
  variant: Variant,
): string[] => {
  const cells = typeof rows === "number" ? [] : rows;
  const printed = transpose
    ? head.map((entry, index) => [
        entry,
        ...cells.flatMap((row) => row[index] ?? []),
      ])
    : [head, ...cells];
  return printed.map((row) =>
    row
      .map((cell) => (cell.type === "blank" ? "" : inlineText(cell, variant)))
      .join(" "),
  );
};
/**
 * A text item, a heading, a note (its kind's label, " · " and its title, then its text), a word bank (its label and its
 * entries, row by row), a code listing (its caption, then its lines, each after its number if it has them), a table ("Table n" and its
 * caption above it, then its head and its rows; transposed, each head entry with its values across) or a figure:
 * "Figure n" and its caption below it, a row's captions after its figures.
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
  if (entry.type === "wordbank") {
    const entries = entry.words.map((word) => inlineText(word, variant));
    return [labels.wordbank ?? "", ...entries];
  }
  if (entry.type === "code") {
    return [
      entry.caption === undefined ? "" : inlineText(entry.caption, variant),
      ...entry.body.map((line, index) =>
        entry.numbers ? `${index + 1} ${line}` : line,
      ),
    ];
  }
  if (entry.type === "table") {
    return [
      "number" in entry ? `${labels.table ?? ""} ${entry.number}` : "",
      entry.caption === undefined ? "" : inlineText(entry.caption, variant),
      ...tableText(entry, variant),
    ];
  }
  if (entry.type === "figure") {
    return [
      "number" in entry ? `${labels.figure ?? ""} ${entry.number}` : "",
      entry.caption === undefined ? "" : inlineText(entry.caption, variant),
    ];
  }
  if (entry.type === "figures") {
    return entry.figures.flatMap((figure) => block(figure, variant, labels));
  }
  return [];
};

/** A side block's figure and items as they are read: the left column, then the right. */
const readingOrder = (side: IrSide): (IrSideItem | IrFigure)[] =>
  side.position === "left"
    ? [side.figure, ...side.items]
    : [...side.items, side.figure];

const item = (
  entry: IrItem | IrSideItem,
  variant: Variant,
  labels: Ir["labels"],
): string[] => {
  if (entry.type === "side") {
    return readingOrder(entry).flatMap((inner) =>
      inner.type === "figure" || inner.type === "plot"
        ? block(inner, variant, labels)
        : item(inner, variant, labels),
    );
  }
  if (entry.type !== "part") return block(entry, variant, labels);
  const lines = [`${entry.label})`, ...text(entry.prompt, variant)];
  // docs/specs/tables.md: compact and solution print a table to fill in too, but an open one gives way to a table in
  // the solution. In the fixtures no removed field stands before one, so the solution follows them all.
  const modelled = entry.solution?.some(({ type }) => type === "table");
  for (const field of entry.work) {
    const open = field.type === "table" && typeof field.rows === "number";
    // compact keeps the starter of a code field, without the numbers of its rows.
    // Both keep the label of a removed field when it holds a gap (docs/specs/blanks.md, B-06).
    if (
      variant !== "write" &&
      field.type !== "table" &&
      field.label?.children.some(({ type }) => type === "gap")
    )
      lines.push(inlineText(field.label, variant));
    if (variant === "compact" && field.type === "code")
      lines.push(...(field.starter ?? []));
    if (variant !== "write" && field.type !== "table") continue;
    if (variant === "solution" && open && modelled === true) continue;
    if (field.label !== undefined) lines.push(inlineText(field.label, variant));
    if (field.type === "table") lines.push(...tableText(field, variant));
    if (field.type === "code")
      for (let row = 0; row < field.code; row++)
        lines.push(`${row + 1} ${field.starter?.[row] ?? ""}`);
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
    const entries = problem.items.flatMap((entry) =>
      entry.type === "side" ? readingOrder(entry) : [entry],
    );
    for (const entry of entries) {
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

/** The keys whose work tables name their answers (docs/specs/key-coverage.md, K-06), whole and written by hand. */
const namedKeys: Partial<Record<string, string[]>> = {
  walk: [
    "ANSWER KEY",
    "Walking at a steady speed",
    "1 a) Distance in m: 1 → 1.5; 3 → 4.5; 4 → 6",
    "1 b) ten times the speed",
    "Speed in m/s → Distance in m: 0.8 → 8; 2.0 → 20",
  ],
  schleifen: [
    "LÖSUNGSSCHLÜSSEL",
    "Eine Schleife lesen und ändern",
    "a) Tag 2: Runden nach Zeile 4 → 6; Ausgabe in Zeile 6 → –",
    "Tag 3: Runden nach Zeile 4 → 12; Ausgabe in Zeile 6 → Tag 3 - Ziel erreicht",
    "Tag 4: Runden nach Zeile 4 → 20; Ausgabe in Zeile 6 → Tag 4 - Ziel erreicht",
    "b) Drei Zeilen: Tag 3 - Ziel erreicht, Tag 4 - Ziel erreicht, Summe: 20",
    "c) break nach dem print im if-Block; Ausgabe: Tag 3 - Ziel erreicht, Summe: 12",
  ],
};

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

const rendered = [
  "pendulum",
  "ramp",
  "spring",
  "rope",
  "lever",
  "swing",
  "slit",
  "walk",
  "tenses",
  "schleifen",
];

it.each([
  ...rendered.flatMap((slug) => variants.map((variant) => ({ slug, variant }))),
  { slug: "sketches", variant: "key" as const },
])(
  "$slug, $variant: the PDF shows its IR's text in order",
  async ({ slug, variant }) => {
    const output = report.outputs.find(
      (candidate) => candidate.slug === slug && candidate.variant === variant,
    );
    expect(output).toBeDefined();
    const ir = JSON.parse(
      readFileSync(path.join(root, "build", slug, "ir.json"), "utf8"),
    ) as Ir;
    const named = variant === "key" ? namedKeys[slug] : undefined;
    const wanted = named?.join("\n") ?? expected(ir, variant);
    expect(words(await bodyText(output?.pdf ?? "", margin))).toEqual(
      words(wanted),
    );
  },
);

// docs/specs/listings.md: words alone show neither indentation nor blank lines, so the places of the code do. In the
// worksheet's listing, line 4 is indented by four spaces, line 6 by eight; lines 2 and 7 are blank.
it("schleifen, write: a listing keeps its indentation and its blank lines", async () => {
  const output = report.outputs.find(
    ({ slug, variant }) => slug === "schleifen" && variant === "write",
  );
  const runs = (await textRuns(output?.pdf ?? "")).filter(
    ({ page }) => page === 1,
  );
  const line = (start: string) => {
    const run = runs.find(({ str }) => str.trimStart().startsWith(start));
    if (run === undefined) throw new Error(`no line ${start}`);
    const { str, x, y, width } = run;
    const character = width / str.length;
    const indent = str.length - str.trimStart().length;
    return { x: x + indent * character, y, character };
  };
  const first = line("runden = 0");
  const pitch = first.y - line("for tag").y;
  const placed = [
    "for tag",
    "runden = runden",
    "if runden",
    'print("Tag"',
    'print("Summe:"',
  ].map((start) => {
    const { x, y } = line(start);
    return [
      Number(((x - first.x) / first.character).toFixed(1)),
      Number(((2 * (first.y - y)) / pitch).toFixed(1)),
    ];
  });
  // Characters from the left edge, lines below the first.
  expect(placed).toEqual([
    [0, 2],
    [4, 3],
    [4, 4],
    [8, 5],
    [0, 7],
  ]);
});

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

it("every document of the fixture content root builds, figures too (slice B5)", () => {
  expect(report.diagnostics.map(({ location }) => place(location))).toEqual([]);
  expect(
    [...new Set(report.outputs.map((output) => output.slug))].sort(),
  ).toEqual(
    [
      ...rendered,
      ...["fall", "coil", "line", "stretch", "sketches"],
      ...["example-1", "example-1-de", "glyphs", "plot", "rest", "quick-check"],
      ...["slopes", "brueche-addieren", "drawing", "example-2"],
      ...["lineare-funktionen", "match", "widerstand"],
    ].sort(),
  );
});

// Spec, slice B6 _Tests_: every font a PDF embeds, without its subset prefix, is a file of the theme's fonts/ - so no
// font came from anywhere else. Every PDF of the fixture content root, all with the default theme.
it("every font the PDFs embed is a file of the theme's fonts/", () => {
  const fonts = path.join(toolPaths.themes, "default", "fonts");
  const embedded = new Set(
    report.outputs.flatMap(({ pdf }) => embeddedFonts(pdf)),
  );
  expect(embedded.size).toBeGreaterThan(0);
  expect(
    [...embedded].filter(
      (name) =>
        !existsSync(path.join(fonts, `${name}.ttf`)) &&
        !existsSync(path.join(fonts, `${name}.otf`)),
    ),
  ).toEqual([]);
});

// Spec, slice B6 _Tests_: the glyph fixture's characters survive into the text layer, set in one font. The header,
// footer, eyebrow and title hold · and ß as well, so the test looks for fragments of the body that hold each glyph
// (whitespace removed, so a line break cannot hide one). glyphs has no formula and no code, so a PDF that embeds a font
// outside the body family (Source Sans 3: regular text, the semibold eyebrow, the bold title) set some glyph in a
// fallback font, which Typst does without a warning. The key prints the title block only.
const glyphFragments = [
  "α β γ δ λ π φ ω Δ Σ Ω",
  "50 µm",
  "12 Ω",
  "−5 °C",
  "3 cm × 4 cm",
  "2 N · m",
  "„Messen“ heißt",
];
it.each(["write", "compact", "solution"] as const)(
  "glyphs, %s: Greek, µ, Ω, °, −, ×, ·, „“ and ß are in the body's text layer, in the body font",
  async (variant) => {
    const output = report.outputs.find(
      (candidate) =>
        candidate.slug === "glyphs" && candidate.variant === variant,
    );
    const squeeze = (text: string) => text.replace(/\s+/g, "");
    const text = squeeze(await pdfText(output?.pdf ?? ""));
    expect(
      glyphFragments.filter((fragment) => !text.includes(squeeze(fragment))),
    ).toEqual([]);
    expect(embeddedFonts(output?.pdf ?? "")).toEqual([
      "SourceSans3-Bold",
      "SourceSans3-Regular",
      "SourceSans3-Semibold",
    ]);
  },
);

// Spec, slice B6: the decimal separator is the locale's, and a decimal column aligns on it (_Table keys_: on the first
// . or ,). The B4 table test guards ".", so only the German twin of reference example 1 is read here: its Table 1 has
// three decimal columns with eleven numbers that have decimals (one cell is a gap); pdf.js reads each as two runs, the
// part from the comma on starting with it. Aligned, those runs start at one place per column; a column that split its
// numbers only at "." would have no such run.
it("example-1-de, write: the decimal columns align on the decimal comma", async () => {
  const output = report.outputs.find(
    (candidate) =>
      candidate.slug === "example-1-de" && candidate.variant === "write",
  );
  const decimals = (await textRuns(output?.pdf ?? "")).filter(({ str }) =>
    /^,\d+$/.test(str),
  );
  expect(decimals).toHaveLength(11);
  expect(new Set(decimals.map(({ x }) => x.toFixed(2)))).toHaveLength(3);
});

// Spec, slice B5 _Tests_: the theme switch restyles the figures. sketches is built once more in a content root of its
// own whose config names the _test theme; pendulum.svg, staged for each theme, holds that theme's values (written here
// from the two tokens.json files) where the file has sentinels, its root the theme's body family and text colour as
// defaults, and no sentinel is left; so does plain.svg, which has
// styled: false and one sentinel among its own colours. The PDFs embed the theme's fonts: Source Sans 3 in the _test
// theme only for the figure with styled: false, which names it itself.
const themes = [
  {
    theme: "default",
    colours: { text: "#111111", series: "#1f5fbf", grid: "#999999" },
    body: "Source Sans 3",
    embedded: ["LibertinusMath", "SourceSans3"],
  },
  {
    theme: "_test",
    colours: { text: "#1b2a4a", series: "#0f766e", grid: "#8a9a8a" },
    body: "Source Code Pro",
    embedded: ["LibertinusMath", "SourceCodePro", "SourceSans3"],
  },
];

it.each(themes)(
  "sketches, $theme theme: the staged figures and the PDF take the theme's colours and fonts",
  async ({ theme, colours, body, embedded }) => {
    const content =
      theme === "default"
        ? root
        : mkdtempSync(path.join(tmpdir(), "sheetsmith-theme-"));
    try {
      if (content !== root) {
        const documents = path.join(
          content,
          "documents",
          "physics",
          "sketches",
        );
        cpSync(path.join(root, "documents", "physics", "sketches"), documents, {
          recursive: true,
        });
        writeFileSync(
          path.join(content, "sheetsmith.config.yaml"),
          readFileSync(
            path.join(root, "sheetsmith.config.yaml"),
            "utf8",
          ).replace(/^theme: default$/m, `theme: ${theme}`),
        );
        const built = await buildContent({
          cwd: content,
          slug: "sketches",
          variants: ["write"],
          png: false,
        });
        expect(built.diagnostics).toEqual([]);
      }
      // Staged at its path from the content root, below the document's build folder.
      const staged = (name: string) =>
        readFileSync(
          path.join(
            ...[content, "build", "sketches", "figures", "documents"],
            ...["physics", "sketches", "figures", name],
          ),
          "utf8",
        );
      const pendulum = staged("pendulum.svg");
      for (const value of [
        `<svg font-family="'${body}'" fill="${colours.text}"`,
        `fill="${colours.text}"`,
        `fill="${colours.series}"`,
        `stroke="${colours.grid}"`,
        `font-family="'${body}'"`,
        "font-family: 'Libertinus Math'",
      ]) {
        expect(pendulum).toContain(value);
      }
      expect(pendulum).not.toMatch(/#ff00f[1-5]|ss-(?:body|math)/i);
      // The file in the document folder keeps its sentinels.
      expect(
        readFileSync(
          path.join(content, "documents/physics/sketches/figures/pendulum.svg"),
          "utf8",
        ),
      ).toContain('fill="#ff00f1"');
      expect(staged("plain.svg")).toContain(`stroke="${colours.text}"`);
      const pdf = pdfBytes(
        path.join(content, "build", "sketches", "sketches.pdf"),
      );
      const families = [
        ...pdf.matchAll(/\/BaseFont\s*\/[A-Z]{6}\+([A-Za-z0-9]+)-/g),
      ];
      expect([...new Set(families.map(([, family]) => family))].sort()).toEqual(
        embedded,
      );
    } finally {
      if (content !== root) rmSync(content, { recursive: true, force: true });
    }
  },
);

// Spec, slice B1 _Tests_: no LaTeX reaches the page; and no gap syntax, text or math (slice B2). Reference example 1
// (slice B6) in both languages and the quadratic functions in reference example 2 (slice D4).
it.each(["fall", "coil", "slopes", "example-1", "example-1-de", "example-2"])(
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
  // An earlier build's page report must not outlive a build that lays nothing out.
  const built = path.join(fixture, "build", "pendulum");
  mkdirSync(built, { recursive: true });
  writeFileSync(path.join(built, "pages.json"), "stale");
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
    readdirSync(built).filter((file) => /\.pdf$|^pages\.json$/.test(file)),
  ).toEqual([]);
});

// Spec, _Page breaking_. ramp's part 1 c) would fit below the sketch of 1 b) with its prompt alone, not with its six
// writing lines: in write the prompt moves to the next page with them. The solution of 2 b) ends at the foot of page 1,
// where only the first two lines of its result fit. The last paragraph and the whole result move together.
it.each([
  {
    variant: "write",
    rule: "a part that does not fit below another starts on the next page with its first field",
    texts: ["Mark where the cart is fastest."],
  },
  {
    variant: "solution",
    rule: "a result that does not fit below its solution takes the solution's end to the next page",
    texts: [
      "Compare the mean times.",
      "The run takes less time on the steeper ramp.",
      "even if the individual times vary.",
    ],
  },
] as const)("ramp, $variant: $rule", async ({ variant, texts }) => {
  const output = report.outputs.find(
    (candidate) => candidate.slug === "ramp" && candidate.variant === variant,
  );
  const pages = await bodyPages(output?.pdf ?? "", margin);
  for (const text of texts) {
    expect(pages.map((page) => words(page).join(" ").includes(text))).toEqual([
      false,
      true,
    ]);
  }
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

// docs/specs/tables.md: the empty rows of an open table are no text, so they are read from the layout markers. The row
// to write in is the default theme's field.table-row, 8 mm; the table with a model in its solution is not printed there.
it.each([
  { variant: "write", walk: [0, 1, 2, 3], pulse: [0, 1, 2] },
  { variant: "compact", walk: [0, 1], pulse: [0, 1] },
  { variant: "solution", walk: [0], pulse: [] },
] as const)(
  "walk, $variant: an open table has its empty rows",
  ({ variant, walk, pulse }) => {
    const units =
      report.outputs.find(
        (output) => output.slug === "walk" && output.variant === variant,
      )?.layout.units ?? [];
    const rowsOf = (part: string) =>
      units.filter(
        (unit) =>
          "part" in unit &&
          unit.part === part &&
          unit.edge === "start" &&
          unit.column === 0,
      );
    expect(rowsOf("walk").map(({ row }) => row)).toEqual(walk);
    expect(rowsOf("pulse").map(({ row }) => row)).toEqual(pulse);
    const tops = rowsOf("walk").map(({ y }) => (y * 25.4) / 72);
    tops.slice(2).forEach((top, index) => {
      expect(top - (tops[index + 1] ?? 0)).toBeCloseTo(8, 2);
    });
  },
);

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

// docs/specs/lab.md, slice C2: the page count is the PDF's, also with a page break at the end of the document.
it("every PDF has the page count of its layout, on A4", async () => {
  for (const { pdf, layout } of report.outputs) {
    const a4 = Array.from({ length: layout.pages }, () => [595, 842]);
    expect(await pageSizes(pdf), pdf).toEqual(a4);
  }
});

// docs/specs/lab.md, slice C2 and Letter: ramp has two pages in write and solution and one in compact and key. Its
// budget of one page fails write only, whose pages are still in the report; solution has no budget. The report lists
// the variants of its own build alone, and goes with the PDFs once the document no longer passes the check.
it("ramp on Letter: a variant over max_pages fails at its number, and pages.json reports this build only", async () => {
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-pages-"));
  try {
    cpSync(
      path.join(root, "sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    const folder = path.join("documents", "physics", "ramp");
    const file = path.join(content, folder, "document.yaml");
    cpSync(path.join(root, folder), path.dirname(file), { recursive: true });
    const source = readFileSync(file, "utf8").replace(
      "unit: Mechanics",
      "max_pages: { write: 1, compact: 1 }",
    );
    writeFileSync(file, source);
    const built = path.join(content, "build", "ramp");
    const pages = () =>
      JSON.parse(
        readFileSync(path.join(built, "pages.json"), "utf8"),
      ) as unknown;
    const build = (chosen: readonly Variant[]) =>
      buildContent({
        cwd: content,
        variants: chosen,
        paper: "letter",
        png: false,
      });

    const all = await build(variants);
    expect(all.diagnostics).toMatchObject([
      {
        code: "layout/page-budget",
        message: "write has 2 pages on letter paper, over its budget of 1",
        location: { file, line: 8, column: 21 },
      },
    ]);
    expect(all.outputs.map(({ variant }) => variant)).toEqual(
      variants.slice(1),
    );
    expect(existsSync(path.join(built, "ramp.pdf"))).toBe(false);
    expect(pages()).toEqual({
      paper: "letter",
      variants: {
        write: { pages: 2, max: 1, built: false },
        compact: { pages: 1, max: 1, built: true },
        solution: { pages: 2, built: true },
        key: { pages: 1, built: true },
      },
    });
    for (const { pdf, layout } of all.outputs) {
      const letter = Array.from({ length: layout.pages }, () => [612, 792]);
      expect(await pageSizes(pdf), pdf).toEqual(letter);
      expect(layout.area.bottom).toBeCloseTo(792 - margin.bottom * MM);
    }

    expect((await build(["compact"])).diagnostics).toEqual([]);
    expect(pages()).toEqual({
      paper: "letter",
      variants: { compact: { pages: 1, max: 1, built: true } },
    });

    writeFileSync(file, source.replace("write: 1", "write: 0"));
    expect((await build(variants)).outputs).toEqual([]);
    expect(readdirSync(built)).toEqual([]);
  } finally {
    rmSync(content, { recursive: true, force: true });
  }
});

// fixtures/render/refused/: oversize, whose parts are taller than a page with their first field, one of them of size
// fill, widegap, whose gaps are
// wider than the text column (slice B2), tall, whose table row, table head and note are each taller than a page, and
// narrow, whose gaps and decimal numbers are wider than their cells or the page and whose auto column has no room
// (slice B4). tall also has a figure and a side block taller
// than a page, narrow gaps wider than their column in a side block and a figure row, foreign a figure in a font the
// theme lacks, and broken a figure whose SVG is not well-formed (slice B5). None may leave a PDF of a failed variant, not even one of an earlier build; the variants of
// oversize without its field, of tall, narrow and wideword without their body (key), and of widegap without blanks,
// build. wideword holds words, a formula and inline code wider than their table or side column (#34).
it("an oversize part or gap fails with layout/oversize at its place", async () => {
  const fixture = path.join(root, "..", "render", "refused");
  // The outputs of an earlier build that a refused document must not keep.
  for (const slug of ["broken", "foreign"]) {
    mkdirSync(path.join(fixture, "build", slug), { recursive: true });
    writeFileSync(path.join(fixture, "build", slug, `${slug}.pdf`), "stale");
  }
  const built = await buildContent({ cwd: fixture, variants, png: false });
  const found = built.diagnostics.map(({ code, message, location }) => ({
    code,
    message,
    at: `${path.relative(fixture, location?.file ?? "")}:${location?.line ?? 0}:${location?.column ?? 0}`,
  }));
  expect(found).toEqual([
    // At the place Typst's SVG reader names: the end tag that closes the svg before its rect.
    {
      code: "render/figure-file",
      message: expect.stringContaining(
        "found closing tag 'svg' instead of 'rect'",
      ) as string,
      at: "documents/physics/broken/figures/screen.svg:4:1",
    },
    // At the first family of the label's list, in the SVG.
    {
      code: "render/missing-font",
      message: expect.stringContaining(
        '"No Such Hand", "No Such Serif"',
      ) as string,
      at: "documents/physics/foreign/figures/plain.svg:4:35",
    },
    // The caption's gap at the caption, although it is written after the head and the rows; each gap in a cell, and
    // the decimal numbers of the transposed series once, at the cell; the gap cell of the series, drawn before the
    // wide gap, is not reported, but its answer is, and so is the word beside the wide gap (once with it). The auto
    // column left no room by widths, once, at its head entry. The gap beside the side block's figure at the part's
    // prompt, the one in the figure row at the caption.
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
              ["60:21", "a gap 80 mm wide runs past its column (35 mm)"],
              ["65:18", "a gap 80 mm wide runs past its column (51 mm)"],
            ]),
        ["28:12", "the numbers of head entry 1 of table 2"],
        ["29:34", "the numbers of head entry 2 of table 2"],
        ["43:40", "head entry 3 of table 3 is left no room"],
        ...(variant === "solution"
          ? [
              ["29:12", "cell 1 of row 2 of table 2 is"],
              ["28:20", "cell 2 of row 1 of table 2 is"],
            ]
          : []),
      ])
      .map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringContaining(message ?? "") as string,
        at: `documents/physics/narrow/document.yaml:${at ?? ""}`,
      })),
    ...[
      ["series", "11:7"],
      ["rest", "43:7"],
    ].map(([part, at]) => ({
      code: "layout/oversize",
      message: expect.stringContaining(
        `part "${part ?? ""}" does not fit in write`,
      ) as string,
      at: `documents/physics/oversize/document.yaml:${at ?? ""}`,
    })),
    // The row at its list of cells, the head at its list, the note, the figure and the side block at their maps; the
    // row below the tall head is not reported. The side block is too tall only with its part's lines (write); the key
    // prints none of them.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["15:11", "row 1 of table 1"],
        ["17:13", "the head of table 2"],
        ["22:7", "the note"],
        ["87:7", "figure 1"],
        ...(variant === "write"
          ? [["93:7", "the side block of figure 2"]]
          : []),
      ].map(([at, what]) => ({
        code: "layout/oversize",
        message: `${what ?? ""} is taller than a page in ${variant}`,
        at: `documents/physics/tall/document.yaml:${at ?? ""}`,
      })),
    ),
    // Word banks (docs/specs/wordbank.md): the tall one at its map, the wide entry, by its text, at the list.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["16:7", "^the word bank is taller than a page"],
        ["12:9", 'in the entry "The Schwingungs.*" of the word bank is'],
      ].map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(
          new RegExp(`${message ?? ""}.* in ${variant}$`),
        ) as string,
        at: `documents/physics/widebank/document.yaml:${at ?? ""}`,
      })),
    ),
    // Canvases (docs/specs/canvas.md), which only write draws: one with its prompt at the part, an image at its field, a
    // plot at its own key.
    ...[
      [
        "37:7",
        '^part "tower" does not fit in write: its prompt with its first',
      ],
      ["15:9", '^the image in part "strip" is 320.0 mm wide, .* in write$'],
      ["59:18", '^the coordinate system in part "long" is 300.0 mm wide, .*'],
      ["67:9", '^the image in part "thread" is 400.0 mm wide, .* in write$'],
      [
        "31:43",
        '^the cells of the grid in the canvas in part "cells" .* write$',
      ],
    ].map(([at, message]) => ({
      code: "layout/oversize",
      message: expect.stringMatching(new RegExp(message ?? "")) as string,
      at: `documents/physics/widecanvas/document.yaml:${at ?? ""}`,
    })),
    // Fields to tick (lab slice C1b), in every variant that draws them; the prompt is part of the unit (L-21).
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["29:7", `^part "many" .* in ${variant}: its prompt with its first`],
        ["15:9", `in entry 2 in part "options" is .* in ${variant}$`],
        ["26:11", `in entry 1 in part "statements" is .* in ${variant}$`],
      ].map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(new RegExp(message ?? "")) as string,
        at: `documents/physics/widechoice/document.yaml:${at ?? ""}`,
      })),
    ),
    // The starter's line at its field, also in compact; the axis labels in write, the only variant with the graph.
    ...[
      ["write", "15:11", "line 2 of the starter", "wide"],
      ["write", "26:9", "the label of the y axis", "high"],
      ["write", "26:9", "the label of the x axis", "wide"],
      ["compact", "15:11", "line 2 of the starter", "wide"],
    ].map(([variant, at, what, side]) => ({
      code: "layout/oversize",
      message: expect.stringMatching(
        new RegExp(
          `^${what ?? ""} in part .* mm ${side ?? ""}, .* in ${variant ?? ""}$`,
        ),
      ) as string,
      at: `documents/physics/widecode/document.yaml:${at ?? ""}`,
    })),
    // The text gap in the prompt, then the math gap in the field's label, which compact keeps without the field.
    ...[
      ["write", "12:15"],
      ["write", "14:13"],
      ["compact", "12:15"],
      ["compact", "14:13"],
    ].map(([variant, at]) => ({
      code: "layout/oversize",
      message: `a gap 300 mm wide runs off the right edge of the page in ${variant ?? ""}`,
      at: `documents/physics/widegap/document.yaml:${at ?? ""}`,
    })),
    // Code listings (docs/specs/listings.md): the tall one at its map, a wide line at that line of the file.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["20:7", "^the code listing is taller than a page"],
        ["17:9", '^line 3 of the code listing "sum" is'],
        ...(variant === "solution"
          ? [
              ["30:15", "^line 1 of the code listing is"],
              ["45:28", "in the items column of the side block of figure 1 is"],
              ["47:21", "^line 1 of the code listing is"],
            ]
          : []),
      ].map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(
          new RegExp(`${message ?? ""}.* in ${variant}$`),
        ) as string,
        at: `documents/physics/widelisting/document.yaml:${at ?? ""}`,
      })),
    ),
    // Pairs to match (docs/specs/matching.md), in every variant that draws them; the candidate by its printed letter,
    // at its text in the third pair.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["21:7", `^part "tall" .* in ${variant}: its prompt with its first`],
        ["18:16", `in prompt 2 in part "words" is .* in ${variant}$`],
        ["19:25", `in candidate A in part "words" is .* in ${variant}$`],
      ].map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(new RegExp(message ?? "")) as string,
        at: `documents/physics/widematch/document.yaml:${at ?? ""}`,
      })),
    ),
    // In plots (docs/specs/plots.md): cells too small, a point's label wider than the grid, an axis label of one word
    // wider than the figure, and an axis with room for one number; in a figure row at the plot's own keys. Then a line
    // between two others too close for its label, whose neighbours' labels stand on their free sides. A vertical
    // line is a piece of a longer one. A densely sampled arc runs close to its chord but bends away from it.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["12:39", "the cells of the grid in figure 1 would be"],
        ["21:39", "the label of point 1 in figure 2 is"],
        ["19:46", "in the label of the x axis in figure 2 is"],
        ["30:52", "a number of the x axis in figure 4 is"],
        ["40:48", "the label of line 2 in figure 5 has no place"],
        ["50:58", "the label of line 2 in figure 6 has no place"],
        ["59:46", "the label of line 1 in figure 7 has no place"],
      ].map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(
          new RegExp(`${message ?? ""} .* in ${variant}$`),
        ) as string,
        at: `documents/physics/wideplot/document.yaml:${at ?? ""}`,
      })),
    ),
    // Text as wide as the page and the captions of a figure row, listings, a single figure and a table
    // (docs/specs/print.md, P-03); nothing in the document's first problem, whose lines fit. The key prints the result
    // only.
    ...["write", "compact", "solution", "key"].flatMap((variant) =>
      [
        ...(variant === "key"
          ? []
          : [
              ["11:7", "the lead"],
              ["13:29", "the value of given value 1"],
              ["56:33", "the value of given value 1"],
              ["58:15", "item 1 of the list in the text"],
              ["62:18", "the heading"],
              ["67:22", "the caption of figure 3"],
              ["84:17", "the note"],
              ["87:19", 'display formula 1 in the prompt of part "wide"'],
            ]),
        ...(variant === "write"
          ? [["92:15", 'the label of a work field of part "wide"']]
          : []),
        ...(variant === "solution"
          ? [["94:21", 'the solution of part "wide"']]
          : []),
        ...(variant === "solution" || variant === "key"
          ? [["95:19", 'the result of part "wide"']]
          : []),
        ...(variant === "key"
          ? []
          : [["98:20", 'the caption of the code listing "swings"']]),
        ...(variant === "solution"
          ? [["106:26", 'the solution of part "listed"']]
          : []),
        ...(variant === "key"
          ? []
          : [
              ["113:20", "the caption of figure 6"],
              ["117:20", "the caption of table 2"],
            ]),
      ].map(([at, where]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(
          new RegExp(`in ${where ?? ""} is .* in ${variant}$`),
        ) as string,
        at: `documents/physics/widetext/document.yaml:${at ?? ""}`,
      })),
    ),
    // Each piece no line break can split at its head entry, cell or field; none of the text that breaks between them.
    // The gap cell's answer, the solution's second block and the result only where they are printed.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ["15:21", "head entry 2 of table 1"],
        ["18:40", "cell 2 of row 1 of table 1"],
        ["19:51", "cell 2 of row 2 of table 1"],
        ["20:43", "cell 2 of row 3 of table 1"],
        ...(variant === "solution"
          ? [["21:12", "cell 1 of row 4 of table 1"]]
          : []),
        ["75:12", "cell 1 of row 1 of table 2"],
        [
          "34:21",
          "item 1 of the list in the items column of the side block of figure 1",
        ],
        ...(variant === "solution"
          ? [
              ["40:17", "the items column of the side block of figure 1"],
              ["41:21", "the items column of the side block of figure 1"],
            ]
          : []),
        ["48:18", "the figure column of the side block of figure 2"],
      ].map(([at, where]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(
          new RegExp(`in ${where ?? ""} is .* in ${variant}$`),
        ) as string,
        at: `documents/physics/wideword/document.yaml:${at ?? ""}`,
      })),
    ),
    // Tables in a part's work (docs/specs/tables.md), the first written as a single field, not a list.
    ...["write", "compact", "solution"].flatMap((variant) =>
      [
        ...(variant === "write"
          ? [["31:7", '^part "tall" .*: its prompt with its first work field']]
          : []),
        ...(variant === "solution"
          ? []
          : [["20:21", 'cell 2 of row 1 of the table in part "narrow" is']]),
        ["27:33", 'head entry 3 of the table in part "squeezed" is left no'],
        ["17:24", 'head entry 2 of the table in part "narrow" is'],
      ].map(([at, message]) => ({
        code: "layout/oversize",
        message: expect.stringMatching(new RegExp(message ?? "")) as string,
        at: `documents/physics/worktable/document.yaml:${at ?? ""}`,
      })),
    ),
  ]);
  expect(
    built.outputs.map(({ slug, variant }) => `${slug}, ${variant}`),
  ).toEqual([
    "narrow, key",
    "oversize, compact",
    "oversize, solution",
    "oversize, key",
    "tall, key",
    "widebank, key",
    "widecanvas, compact",
    "widecanvas, solution",
    "widecanvas, key",
    "widechoice, key",
    "widecode, solution",
    "widecode, key",
    "widegap, solution",
    "widegap, key",
    "widelisting, key",
    "widematch, key",
    "wideplot, key",
    "wideword, key",
    "worktable, key",
  ]);
  // No height fits the thread: a hint of 0mm would lead to the next error.
  expect(built.diagnostics.map(({ hint }) => hint).join("\n")).not.toMatch(
    /\b0mm/,
  );
  expect(
    readdirSync(path.join(fixture, "build", "oversize")).filter((file) =>
      file.endsWith(".pdf"),
    ),
  ).not.toContain("oversize.pdf");
  expect(
    JSON.parse(
      readFileSync(path.join(fixture, "build/oversize/pages.json"), "utf8"),
    ),
  ).toMatchObject({
    variants: { write: { built: false }, compact: { built: true } },
  });
  for (const slug of ["broken", "foreign"]) {
    expect(readdirSync(path.join(fixture, "build", slug))).toEqual(["ir.json"]);
  }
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
  { gap: "500 mH in a field label, 60mm", kind: "text", width: 60 },
  { gap: "10 V in display math, 30mm", kind: "math", width: 30, height: 8 },
  { gap: "2 in an exponent, 5mm", kind: "math", width: 12, height: 8 },
  { gap: "in its magnetic field, line", kind: "text", width: "line" },
  { gap: "in its electric field, line", kind: "text", width: "line" },
];

const gapsInWrite = (slug: string) => {
  const output = report.outputs.find(
    (candidate) => candidate.slug === slug && candidate.variant === "write",
  );
  if (output === undefined) throw new Error(`no write PDF of ${slug}`);
  return { boxes: gapBoxes(output.layout), area: output.layout.area };
};

it.each(gapSizes.map((row, index) => ({ ...row, index })))(
  "coil, write: the gap $gap measures its size",
  ({ index, kind, width, height }) => {
    const { boxes, area } = gapsInWrite("coil");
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

// The last two gaps of coil each end their line. They sit one gap line pitch apart (8 mm, token
// space.gap-line-pitch). The third gap of sketches ends a paragraph beside a figure, the fourth is in the
// first item of the list right after it: a layout marker between the two would move the list (#34).
it.each([
  { slug: "coil", what: "a paragraph with gaps", from: 8 },
  { slug: "sketches", what: "a paragraph with a list after it", from: 2 },
])("$slug, write: $what has a line pitch of 8 mm", ({ slug, from }) => {
  const [first, second] = gapsInWrite(slug).boxes.slice(from);
  expect(Math.abs(((second?.y ?? 0) - (first?.y ?? 0)) / MM - 8)).toBeLessThan(
    0.5,
  );
});

// docs/specs/lab.md, slice C1a _Acceptance_: whole cells of 5 mm in the part column (162 mm on A4), from the layout
// markers at the corners of each ruled area of plot, and where the axes of its graph cross.
it.each([
  { part: "values", field: "squares: 40mm", columns: 32, rows: 8 },
  { part: "draw", field: "graph: 80mm", columns: 32, rows: 16, axes: [16, 8] },
  { part: "test", field: "dots: fill", columns: 32, rows: 18 },
])(
  "plot, write: $field draws $columns × $rows cells",
  ({ part, columns, rows, axes }) => {
    const layout = report.outputs.find(
      ({ slug, variant }) => slug === "plot" && variant === "write",
    )?.layout;
    const corner = (edge: string) => {
      const found = layout?.grids.filter(
        (marker) => marker.part === part && marker.edge === edge,
      );
      expect(found).toHaveLength(1);
      return found?.[0] ?? { page: 0, x: 0, y: 0 };
    };
    const start = corner("start");
    const cellsTo = (edge: string) => {
      const { page, x, y } = corner(edge);
      expect(page).toBe(start.page);
      return [(x - start.x) / (5 * MM), (y - start.y) / (5 * MM)];
    };
    const [right = 0, bottom = 0] = cellsTo("end");
    expect(right).toBeCloseTo(columns, 1);
    expect(bottom).toBeCloseTo(rows, 1);
    if (axes === undefined) return;
    const [x = 0, y = 0] = cellsTo("origin");
    expect([x.toFixed(1), y.toFixed(1)]).toEqual(
      axes.map((line) => line.toFixed(1)),
    );
  },
);

// docs/specs/lab.md, slice C2 _Acceptance_: a field of size fill is at least 40 mm tall and ends at most one pitch
// above the text area's bottom edge (0 for a box). `from` is the page its part starts on, `page` its own: moved goes to
// the next page with its lines, alone and header (below its problem's header) leave the fields before them behind.
const fills = [
  { slug: "plot", part: "test", from: 2, page: 2, pitch: 5 },
  { slug: "rest", part: "moved", from: 2, page: 2, pitch: 5 },
  { slug: "rest", part: "next", from: 3, page: 3, pitch: 9 },
  { slug: "rest", part: "long", from: 4, page: 5, pitch: 0 },
  { slug: "rest", part: "alone", from: 6, page: 7, pitch: 5 },
  { slug: "rest", part: "header", from: 8, page: 9, pitch: 5 },
];
it.each([
  { paper: "a4", bottom: 297 - margin.bottom },
  { paper: "letter", bottom: 279.4 - margin.bottom },
] as const)(
  "plot and rest on $paper, write: a fill field ends its page",
  async ({ paper, bottom }) => {
    const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-fill-"));
    try {
      for (const entry of [
        "sheetsmith.config.yaml",
        "documents/maths/plot",
        "documents/physics/rest",
      ]) {
        cpSync(path.join(root, entry), path.join(content, entry), {
          recursive: true,
        });
      }
      const built = await buildContent({
        cwd: content,
        variants: ["write"],
        paper,
        png: false,
      });
      expect(built.diagnostics).toEqual([]);
      expect(
        built.outputs.map(({ slug, layout }) => [slug, layout.pages]),
      ).toEqual([
        ["plot", 2],
        ["rest", 9],
      ]);
      for (const { slug, part, from, page, pitch } of fills) {
        const layout = built.outputs.find(
          (output) => output.slug === slug,
        )?.layout;
        const [start, end] = (layout?.grids ?? []).filter(
          (marker) => marker.part === part,
        );
        const unit = layout?.units.find(
          (marker) => "part" in marker && marker.part === part,
        );
        expect([unit?.page, start?.page, end?.page], part).toEqual([
          from,
          page,
          page,
        ]);
        const [top, foot] = [(start?.y ?? 0) / MM, (end?.y ?? 0) / MM];
        expect(foot - top, part).toBeGreaterThan(40 - 0.01);
        expect(foot, part).toBeLessThan(bottom + 0.01);
        expect(foot, part).toBeGreaterThan(bottom - pitch - 0.01);
      }
    } finally {
      rmSync(content, { recursive: true, force: true });
    }
  },
);

// docs/specs/lab.md, L-13: the document's given values move with its first part, so they count towards the page. The
// part fits on a page alone but not with them, so it breaks between its fields, below them on page 1. Were they not
// counted, it would leave them alone on page 2 and start on page 3.
it.each([
  { paper: "a4", box: "94mm" },
  { paper: "letter", box: "76.4mm" },
] as const)(
  "given values on $paper, write: a fill part does not leave them behind",
  async ({ paper, box }) => {
    const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-given-"));
    const head = `schema: 1
kind: worksheet
title: A cart
subject: physics
level: { from: 9 }
topic: Forces
given: [{ label: Mass, value: 200 g }]
`;
    const items = `items:
- part:
    id: cart
    prompt: Draw the cart.
    work: [{ box: 100mm }, { box: ${box} }, { squares: fill }]
    solution: It rolls.
`;
    try {
      cpSync(
        path.join(root, "sheetsmith.config.yaml"),
        path.join(content, "sheetsmith.config.yaml"),
      );
      for (const [slug, body] of [
        ["items", items],
        [
          "problems",
          `problems:\n- id: first\n  title: Rolling\n  ${items.trimEnd().replaceAll("\n", "\n  ")}\n`,
        ],
      ] as const) {
        const folder = path.join(content, "documents", "physics", slug);
        mkdirSync(folder, { recursive: true });
        writeFileSync(path.join(folder, "document.yaml"), head + body);
      }
      const built = await buildContent({
        cwd: content,
        variants: ["write"],
        paper,
        png: false,
      });
      expect(built.diagnostics).toEqual([]);
      expect(
        built.outputs.map(({ slug, layout }) => [
          slug,
          layout.pages,
          layout.units[0]?.page,
        ]),
      ).toEqual([
        ["items", 2, 1],
        ["problems", 2, 1],
      ]);
    } finally {
      rmSync(content, { recursive: true, force: true });
    }
  },
);

// docs/specs/lab.md, L-20: of a long run of short texts, only the last ones move to the next page with the part. The
// whole run would leave the title alone on page 1 (21 texts), and separate the prompt from its options when it does not
// fit on page 2 with them either (24). The fill part fits on a page with those last texts, not with the whole run.
it.each([
  { count: 21, variant: "compact", field: "choices" },
  { count: 24, variant: "compact", field: "choices" },
  { count: 21, variant: "write", field: "fill" },
] as const)(
  "$count short texts, $variant: only the last ones move with a part with $field",
  async ({ count, variant, field }) => {
    const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-run-"));
    const choices = [1, 2, 3, 4, 5, 6].map(
      (number) =>
        `{ text: Option ${number}., correct: ${String(number === 1)} }`,
    );
    const work = {
      choices: `[{ choices: [${choices.join(", ")}] }]`,
      fill: "[{ box: 100mm }, { squares: fill }]",
    }[field];
    const steps = Array.from(
      { length: count },
      (_, index) => `- text: Step ${index + 1}.\n`,
    );
    const document = `schema: 1
kind: worksheet
title: A cart
subject: physics
level: { from: 9 }
topic: Forces
items:
${steps.join("")}- part:
    id: cart
    prompt: Look at the cart.
    work: ${work}
    solution: It rolls.
`;
    try {
      cpSync(
        path.join(root, "sheetsmith.config.yaml"),
        path.join(content, "sheetsmith.config.yaml"),
      );
      const folder = path.join(content, "documents", "physics", "run");
      mkdirSync(folder, { recursive: true });
      writeFileSync(path.join(folder, "document.yaml"), document);
      const built = await buildContent({
        cwd: content,
        variants: [variant],
        paper: "a4",
        png: false,
      });
      expect(built.diagnostics).toEqual([]);
      const [output] = built.outputs;
      const pages = (await bodyPages(output?.pdf ?? "", margin)).map((page) =>
        words(page).join(" "),
      );
      const pagesOf = (text: string) =>
        pages.flatMap((page, index) => (page.includes(text) ? index + 1 : []));
      expect(pages).toHaveLength(2);
      expect(pagesOf("Step 1.")).toEqual([1]);
      expect(pagesOf(`Step ${count}.`)).toEqual([2]);
      expect(pagesOf("Look at the cart.")).toEqual([2]);
      if (field === "choices") {
        expect(pagesOf("Option 1.")).toEqual([2]);
        expect(pagesOf("Option 6.")).toEqual([2]);
      } else {
        expect(output?.layout.grids.map(({ page }) => page)).toEqual([2, 2]);
      }
    } finally {
      rmSync(content, { recursive: true, force: true });
    }
  },
);

// docs/specs/lab.md, L-21. intro: prompt and statements fit on a page together, but not with the heading and the text
// before them, which would stand alone on page 2 (docs/specs/print.md, P-05). tall: the statements alone fit on a page, with their prompt they do not. mixed: the
// same below a writing field, which only write prints: compact then sets them right after the prompt, while in solution
// the solution stands between the two.
it("compact and solution keep a prompt with the statements right after it, or fail at the part", async () => {
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-prompt-"));
  const statements = (count: number) =>
    `{ truefalse: [${Array.from({ length: count }, (_, index) => `{ text: Row ${index + 1}., correct: true }`).join(", ")}] }`;
  const introduction = "- heading: Carts\n- text: Read this first.\n";
  const documents = [
    { slug: "intro", before: introduction, work: statements(29) },
    { slug: "mixed", before: "", work: `{ lines: 1 }, ${statements(31)}` },
    { slug: "tall", before: "", work: statements(31) },
  ];
  try {
    cpSync(
      path.join(root, "sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    for (const { slug, before, work } of documents) {
      const folder = path.join(content, "documents", "physics", slug);
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        path.join(folder, "document.yaml"),
        `schema: 1
kind: worksheet
title: A cart
subject: physics
level: { from: 9 }
topic: Forces
items:
${before}- part:
    id: cart
    prompt: Look at the cart.
    work: [${work}]
    solution: It rolls.
`,
      );
    }
    const built = await buildContent({
      cwd: content,
      variants: ["compact", "solution"],
      paper: "a4",
      png: false,
    });
    expect(
      built.diagnostics.map(({ code, message, location }) => [
        path.basename(path.dirname(location?.file ?? "")),
        location?.line,
        code,
        message.replace(/, as together .*/, ""),
      ]),
    ).toEqual([
      ...["compact", "solution"].map((variant) => [
        "intro",
        11,
        "layout/oversize",
        `part "cart" does not fit in ${variant} with what introduces it: the heading, given values or short text before it would stand alone on page 2`,
      ]),
      ...[
        ["mixed", "compact", "work field 2, the first it prints,"],
        ["tall", "compact", "first work field"],
        ["tall", "solution", "first work field"],
      ].map(([slug, variant, field]) => [
        slug,
        9,
        "layout/oversize",
        `part "cart" does not fit in ${variant ?? ""}: its prompt with its ${field ?? ""} is taller than a page`,
      ]),
    ]);
    expect(built.outputs.map(({ slug, variant }) => [slug, variant])).toEqual([
      ["mixed", "solution"],
    ]);
    for (const { slug, variant, pdf } of built.outputs) {
      const pages = (await bodyPages(pdf, margin)).map((page) =>
        words(page).join(" "),
      );
      const pageOf = (text: string) =>
        pages.findIndex((page) => page.includes(text)) + 1;
      const places = ["Look at the cart.", "It rolls.", "Row 1.", "Row 31."];
      expect(places.map(pageOf), `${slug}, ${variant}`).toEqual([1, 1, 2, 2]);
    }
  } finally {
    rmSync(content, { recursive: true, force: true });
  }
});

// docs/specs/lab.md, slice C3: a theme two levels above default prints what each level sets: the grid of 10 mm of base,
// 16 cells in a column of 162 mm, the body font of school, whose file default's fonts/ holds, and default's math font.
it("a theme that extends another prints with the tokens and fonts of the whole chain", async () => {
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-extends-"));
  try {
    const plot = path.join("documents", "maths", "plot");
    cpSync(path.join(root, plot), path.join(content, plot), {
      recursive: true,
    });
    for (const [file, source] of [
      [
        "sheetsmith.config.yaml",
        readFileSync(path.join(root, "sheetsmith.config.yaml"), "utf8").replace(
          "theme: default",
          "theme: ./themes/school",
        ),
      ],
      [
        "themes/school/tokens.json",
        '{ "extends": "../base", "font": { "body": "Source Code Pro" } }',
      ],
      [
        "themes/base/tokens.json",
        '{ "extends": "default", "field": { "grid": "10mm" } }',
      ],
    ] as const) {
      mkdirSync(path.dirname(path.join(content, file)), { recursive: true });
      writeFileSync(path.join(content, file), source);
    }
    const built = await buildContent({
      cwd: content,
      variants: ["solution", "write"],
      png: false,
    });
    expect(built.diagnostics).toMatchObject([]);
    const write = built.outputs.find(({ variant }) => variant === "write");
    const [start, end] = (write?.layout.grids ?? []).filter(
      ({ part }) => part === "values",
    );
    expect(((end?.x ?? 0) - (start?.x ?? 0)) / MM).toBeCloseTo(160, 1);
    const fonts = embeddedFonts(write?.pdf ?? "");
    expect(fonts).toContain("SourceCodePro-Regular");
    expect(fonts).toContain("LibertinusMath-Regular");
  } finally {
    rmSync(content, { recursive: true, force: true });
  }
});

// docs/specs/lab.md, slice C1a _Acceptance_: what each variant prints of a code field, after its prompt.
it.each([
  ["write", /ein\. 1 def y\(x\): 2 3 4 5 6 f\)/],
  ["compact", /ein\. def y\(x\): f\)/],
  ["solution", /ein\. In die Funktion/],
] as const)("plot, %s: the starter of a code field", async (variant, shown) => {
  const output = report.outputs.find(
    (candidate) => candidate.slug === "plot" && candidate.variant === variant,
  );
  const text = words(await bodyText(output?.pdf ?? "", margin)).join(" ");
  expect(text).toMatch(shown);
  expect(text.split("def y(x):")).toHaveLength(variant === "solution" ? 1 : 2);
});

// docs/specs/plots.md: the numbers of a plot measure its grid. In write of slopes, x runs from -4 to 6 and y from -3 to
// 5, so the numbers show the minus sign, stand one square cell apart and leave the plot's labels inside the figure.
it("slopes, write: the numbers at the axes stand one square cell apart", async () => {
  const output = report.outputs.find(
    ({ slug, variant }) => slug === "slopes" && variant === "write",
  );
  const all = await textRuns(output?.pdf ?? "");
  // What is read between the text above the figure and its caption.
  const start = all.findIndex(({ str }) => str.includes("Koordinatensystem"));
  const end = all.findIndex(
    ({ str }, index) => index > start && str.startsWith("Abbildung"),
  );
  const runs = all
    .slice(start, end)
    .filter(({ str }) => /^\u2212?\d$/.test(str));
  // Below the grid, all on the lowest baseline of the numbers; the others stand left of it.
  const lowest = Math.min(...runs.map(({ y }) => y));
  const across = runs.filter(({ y }) => y === lowest);
  const up = runs.filter(({ y }) => y !== lowest);
  expect(across.map(({ str }) => str).join(" ")).toBe(
    "−4 −3 −2 −1 0 1 2 3 4 5 6",
  );
  expect(up.map(({ str }) => str).join(" ")).toBe("−3 −2 −1 0 1 2 3 4 5");
  const steps = (places: number[]) =>
    places.slice(1).map((place, index) => place - (places[index] ?? NaN));
  const [cell = NaN] = steps(up.map(({ y }) => y));
  for (const step of [
    ...steps(across.map(({ x, width }) => x + width / 2)),
    ...steps(up.map(({ y }) => y)),
  ]) {
    expect(step).toBeCloseTo(cell, 1);
  }
});

// docs/specs/plots.md, P-12 and P-13: a name beside the wrong line gives a wrong answer. Four lines through the origin
// lie close together; at every width each name stands clearly nearer to its own line than to another. So it does where
// b, written from its far end, shares only a stretch with a. The distances are taken from the letters and the numbers
// at the axes in the PDF. In the last figure two lines on each other all the way are not refused, and a tall axis
// label, a fraction, stands below the long number that it would otherwise cover.
it("plots at five widths: a line's name is nearest to its line, a tall axis label covers no number", async () => {
  const content = mkdtempSync(path.join(tmpdir(), "sheetsmith-names-"));
  type Corners = [number, number][];
  const straight = (slope: number): Corners => [
    [-5 / Math.max(slope, 1), -5 * Math.min(slope, 1)],
    [5 / Math.max(slope, 1), 5 * Math.min(slope, 1)],
  ];
  const [a, b, c, d] = [2, 1.5, 1, 0.5].map(straight) as [
    Corners,
    Corners,
    Corners,
    Corners,
  ];
  const bundles: { width: number; lines: Record<string, Corners> }[] = [
    ...[0.35, 0.4, 0.5, 0.6, 1].map((width) => ({
      width,
      lines: { a, b, c, d },
    })),
    {
      width: 0.5,
      lines: {
        a: straight(1),
        b: [
          [5, 4],
          [-3, -3],
          [-5, -5],
        ],
        c: [
          [-5, -5],
          [-3, -4],
          [5, 3],
        ],
      },
    },
  ];
  const axis = "{ from: -5, to: 5, step: 1 }";
  const fans = bundles.map(({ width, lines }) => {
    // Two points draw a line from edge to edge, as every pair here ends at the edges.
    const written = Object.entries(lines).map(
      ([label, corners]) =>
        `{ ${corners.length === 2 ? "through" : "connect"}: ${JSON.stringify(corners)}, label: ${label} }`,
    );
    return `- figure: { alt: Lines., width: ${width}, plot: { x: ${axis}, y: ${axis}, lines: [${written.join(", ")}] } }\n`;
  });
  try {
    cpSync(
      path.join(root, "sheetsmith.config.yaml"),
      path.join(content, "sheetsmith.config.yaml"),
    );
    const folder = path.join(content, "documents", "maths", "names");
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      path.join(folder, "document.yaml"),
      `schema: 1
kind: worksheet
title: Lines
subject: maths
level: { from: 9 }
topic: Linear functions
items:
${fans.join("")}- figure:
    alt: Two lines on each other.
    width: 0.8
    plot:
      x: { from: 0, to: 1000000, step: 100000, label: '$\\frac{F}{s}$' }
      y: { from: 0, to: 1, step: 1 }
      lines:
        - { through: [[0, 0], [1000000, 1]], label: a }
        - { connect: [[1000000, 1], [500000, 0.5], [0, 0]], label: b }
`,
    );
    const built = await buildContent({
      cwd: content,
      variants: ["write"],
      png: false,
    });
    expect(built.diagnostics).toEqual([]);
    const runs = await textRuns(built.outputs[0]?.pdf ?? "");
    // The runs of each figure end with its "Figure n".
    const ends = runs.flatMap(({ str }, index) =>
      str.startsWith("Figure") ? [index] : [],
    );
    const figures = ends.map((end, index) =>
      runs.slice(index === 0 ? 0 : ends[index - 1], end),
    );
    expect(figures).toHaveLength(bundles.length + 1);
    const centre = (run: TextRun | undefined) =>
      (run?.x ?? NaN) + (run?.width ?? NaN) / 2;
    bundles.forEach(({ width, lines }, index) => {
      // Each number is printed on both axes: the lower one, below the grid, is the x axis's.
      const at = (number: string) =>
        (figures[index] ?? [])
          .filter(({ str }) => str === number)
          .sort((one, other) => one.y - other.y);
      const [across, up] = at("0");
      const cell = (centre(across) - centre(at("\u22124")[0])) / 4;
      for (const [name, own] of Object.entries(lines)) {
        const [label] = at(name);
        const x = (centre(label) - centre(across)) / cell;
        const y = ((label?.y ?? NaN) - (up?.y ?? NaN)) / cell;
        // From the name to the nearest place on a line, in cells.
        const distance = (corners: Corners) =>
          Math.min(
            ...corners.slice(1).map(([bx, by], nth) => {
              const [ax, ay] = corners[nth] ?? [NaN, NaN];
              const [dx, dy] = [bx - ax, by - ay];
              const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
              const on = Math.min(1, Math.max(0, t));
              return Math.hypot(x - ax - on * dx, y - ay - on * dy);
            }),
          );
        const others = Object.values(lines).filter((line) => line !== own);
        expect(
          Math.min(...others.map(distance)),
          `${name} in figure ${index + 1}, width ${width}`,
        ).toBeGreaterThan(1.25 * distance(own));
      }
    });
    const last = figures.at(-1) ?? [];
    const baseline = (text: string) =>
      last.find(({ str }) => str === text)?.y ?? NaN;
    expect(baseline("\u{1d439}")).toBeLessThan(baseline("1000000"));
  } finally {
    rmSync(content, { recursive: true, force: true });
  }
});

// Spec, slice B6 _Acceptance_: one fixture passes PDF/UA-1. Reference example 1 is built in both languages with no
// standard named, so with Typst enforcing the default, PDF/UA-1, which fails the build on what it can check, such as an
// equation or an image without alt text; the PDF declares the standard in its metadata. Every other fixture is built
// the same way by the rows above. The full check is veraPDF's, run by hand.
it.each(["example-1", "example-1-de"])(
  "%s builds in every variant as PDF/UA-1 by default",
  async (slug) => {
    const built = await buildContent({
      cwd: root,
      slug,
      variants,
      png: false,
    });
    expect(built.diagnostics).toEqual([]);
    expect(built.outputs.map(({ variant }) => variant)).toEqual(variants);
    for (const { pdf } of built.outputs) {
      expect(pdfBytes(pdf)).toMatch(/<pdfuaid:part>1<\/pdfuaid:part>/);
    }
  },
);
