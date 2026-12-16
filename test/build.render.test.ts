/**
 * Contracts (docs/testing.md): "The PDF shows the document's text in order" (tree-equals-PDF, slice A5) and
 * "Nothing silently lost" (a refused document, a Typst warning, a missing font). The fixture content root is built once with the pinned Typst; every PDF's body text
 * (between the theme's top and bottom margin) must equal the text its IR gives for that variant, word by word. A
 * document with a node the renderer cannot draw yet must fail with `render/not-implemented` and leave no PDF, not
 * even one of an earlier build.
 *
 * The expected text is written here from the spec's tables (_Page layout_, _Output variants_), not taken from the
 * renderer: header fields in the student variants, the eyebrow (kind · subject · unit, or the variant's name), the
 * title, then - except in the key - the lead, the given values and each problem's header, given values and items.
 * The footer of every page holds the expanded credits template, the variant's name in solution and key only, the
 * revision stamp and the page counters.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, expect, it } from "vitest";

import type { Ir, IrItem } from "../src/ir/schema.ts";
import { toolPaths } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import { variants, type Variant } from "../src/schema/shared.ts";
import type { InlineNode, InlineRoot, TextRoot } from "../src/text/nodes.ts";
import { bodyText, footerTexts, words } from "./pdf.ts";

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
      throw new Error(`${node.type} is not rendered in slice A5`);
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
    throw new Error("display math is not rendered in slice A5");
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
const item = (entry: IrItem): string[] => {
  if (entry.type === "text") return text(entry.content);
  if (entry.type === "heading") return [inlineText(entry.content)];
  if (entry.type === "part") return [`${entry.label})`, ...text(entry.prompt)];
  return [];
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
  if (variant === "key") return lines.join("\n");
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
    lines.push(...problem.items.flatMap(item));
  }
  return lines.join("\n");
}

const rendered = ["pendulum", "spring"];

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

it("only the documents with math, gaps, references or figures fail, with render/not-implemented and no PDF", () => {
  expect(
    [...new Set(report.outputs.map((output) => output.slug))].sort(),
  ).toEqual(rendered);
  expect(new Set(report.diagnostics.map(({ code }) => code))).toEqual(
    new Set(["render/not-implemented"]),
  );
  const at = report.diagnostics.map(({ location }) =>
    location === undefined
      ? undefined
      : `${path.relative(root, location.file)}:${location.line}:${location.column}`,
  );
  // The first field of each: the lead's inline math in line, the figure item in slit.
  expect(at).toContain("documents/maths/line/document.yaml:12:7");
  expect(at).toContain("documents/physics/slit/document.yaml:23:11");
  expect(
    at.every((place) => /\/(line|slit)\/document\.yaml:/.test(place ?? "")),
  ).toBe(true);
  for (const slug of refused) {
    expect(readdirSync(path.join(root, "build", slug))).toEqual(["ir.json"]);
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
  expect(failed.diagnostics.map(({ message }) => message).join("\n")).toContain(
    "unknown font family: no such sans",
  );
  expect(
    readdirSync(path.join(fixture, "build", "pendulum")).filter((file) =>
      file.endsWith(".pdf"),
    ),
  ).toEqual([]);
});
