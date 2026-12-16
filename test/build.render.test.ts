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
 * part's label and prompt, then the labels of its work fields in write, its solution and result in solution. The key
 * has one line per part with a result after the title: "1 a)" (or "a)") and the result. Answers, hints and mistakes
 * are in no variant. The footer of every page holds the expanded credits template, the variant's name in solution
 * and key only, the revision stamp and the page counters.
 *
 * Formulas (slice B1): `fall`, the math fixture, builds with the vendored mitex and the default theme's math font, and
 * its PDFs show no LaTeX: no `\`, `$` or `{{` in the text layer.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, expect, it } from "vitest";

import type { SourceLocation } from "../src/errors.ts";
import type { Ir, IrItem, IrSolutionItem } from "../src/ir/schema.ts";
import { toolPaths } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import { variants, type Variant } from "../src/schema/shared.ts";
import type { InlineNode, InlineRoot, TextRoot } from "../src/text/nodes.ts";
import { bodyPages, bodyText, footerTexts, pdfText, words } from "./pdf.ts";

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

const refused = ["line", "slit"];

let report: BuildReport;
beforeAll(async () => {
  // The outputs of an earlier build that a refused document must not keep.
  for (const slug of refused) {
    mkdirSync(path.join(root, "build", slug), { recursive: true });
    writeFileSync(path.join(root, "build", slug, `${slug}.pdf`), "stale");
  }
  report = await buildContent({ cwd: root, variants, png: false });
});

const inline = (nodes: readonly InlineNode[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text" || node.type === "code") return node.value;
      if ("children" in node) return inline(node.children);
      throw new Error(`${node.type} is not rendered in slice A6`);
    })
    .join("");
const inlineText = (root: InlineRoot): string => inline(root.children);
const text = (root: TextRoot): string[] =>
  root.children.flatMap((block) => {
    if (block.type === "paragraph") return [inline(block.children)];
    if (block.type === "list") {
      return block.items.map(
        (item, index) =>
          `${block.ordered ? `${index + 1}.` : "•"} ${inline(item)}`,
      );
    }
    throw new Error("display math is not rendered in slice A6");
  });
const given = (entries: Ir["meta"]["given"], labels: Ir["labels"]) =>
  entries === undefined
    ? []
    : [
        labels.given ?? "",
        ...entries.map(
          ({ label, value }) => `${inlineText(label)}: ${inlineText(value)}`,
        ),
      ];
const block = (entry: IrItem | IrSolutionItem): string[] => {
  if (entry.type === "text") return text(entry.content);
  if (entry.type === "heading") return [inlineText(entry.content)];
  return [];
};
const item = (entry: IrItem, variant: Variant): string[] => {
  if (entry.type !== "part") return block(entry);
  const lines = [`${entry.label})`, ...text(entry.prompt)];
  if (variant === "write") {
    for (const { label } of entry.work) {
      if (label !== undefined) lines.push(inlineText(label));
    }
  }
  if (variant === "solution") {
    lines.push(...(entry.solution ?? []).flatMap(block));
    if (entry.result !== undefined) lines.push(inlineText(entry.result));
  }
  return lines;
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
  if (variant === "key") {
    for (const problem of ir.problems) {
      for (const entry of problem.items) {
        if (entry.type !== "part" || entry.result === undefined) continue;
        const number = meta.shorthand ? "" : `${problem.number} `;
        lines.push(`${number}${entry.label})`, inlineText(entry.result));
      }
    }
    return lines.join("\n");
  }
  lines.push(...(meta.lead === undefined ? [] : text(meta.lead)));
  lines.push(...given(meta.given, labels));
  for (const problem of ir.problems) {
    if (!meta.shorthand) {
      lines.push(
        `${labels.problem ?? ""} ${problem.number}`,
        ...(problem.title === undefined ? [] : [`· ${problem.title}`]),
        problem.source ?? "",
      );
    }
    lines.push(...given(problem.given, labels));
    lines.push(...problem.items.flatMap((entry) => item(entry, variant)));
  }
  return lines.join("\n");
}

const rendered = ["pendulum", "ramp", "spring"];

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

it("only the documents with gaps, references or figures fail, with render/not-implemented and no PDF", () => {
  expect(
    [...new Set(report.outputs.map((output) => output.slug))].sort(),
  ).toEqual([...rendered, "fall"].sort());
  expect(new Set(report.diagnostics.map(({ code }) => code))).toEqual(
    new Set(["render/not-implemented"]),
  );
  const at = report.diagnostics.map(({ location }) => place(location));
  // The first field of each: the text gap in line's first prompt, the figure item in slit.
  expect(at).toContain("documents/maths/line/document.yaml:38:19");
  expect(at).toContain("documents/physics/slit/document.yaml:23:11");
  expect(
    at.every((where) => /\/(line|slit)\/document\.yaml:/.test(where)),
  ).toBe(true);
  for (const slug of refused) {
    expect(readdirSync(path.join(root, "build", slug))).toEqual(["ir.json"]);
  }
});

// Spec, slice B1 _Tests_: no LaTeX reaches the page.
it("fall, every variant: the PDF text holds no \\, $ or {{", async () => {
  const outputs = report.outputs.filter((output) => output.slug === "fall");
  expect(outputs.map(({ variant }) => variant)).toEqual(variants);
  for (const { pdf } of outputs) {
    const text = await pdfText(pdf);
    expect(text).toMatch(/\S/);
    expect(text).not.toMatch(/\\|\$|\{\{/);
  }
});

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

// fixtures/render/refused/: oversize, whose part is taller than a page with its first field, fill, whose field of
// size fill comes with slice C2, and mathgap, whose formula holds a gap's answer until slice B2. None may leave a PDF
// of a failed variant; oversize's other variants have no field and build.
it("an oversize part fails with layout/oversize and its id, a fill field and a math gap with render/not-implemented", async () => {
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
    {
      code: "render/not-implemented",
      message: expect.stringContaining("a math gap") as string,
      at: "documents/physics/mathgap/document.yaml:12:15",
    },
    {
      code: "layout/oversize",
      message: expect.stringContaining(
        'part "series" does not fit in write',
      ) as string,
      at: "documents/physics/oversize/document.yaml:10:7",
    },
  ]);
  expect(
    built.outputs.map(({ slug, variant }) => `${slug}, ${variant}`),
  ).toEqual(["oversize, compact", "oversize, solution", "oversize, key"]);
  expect(
    readdirSync(path.join(fixture, "build", "oversize")).filter((file) =>
      file.endsWith(".pdf"),
    ),
  ).not.toContain("oversize.pdf");
});
