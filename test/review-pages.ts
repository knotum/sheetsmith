/** Private C4 review. Every run owns its content roots. No fixture or previous review is overwritten. */
import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { isMap, parseDocument } from "yaml";

import { normaliseContent } from "../src/check.ts";
import { formatDiagnostic, formatNote } from "../src/cli/report.ts";
import { CONFIG_FILE } from "../src/config/load.ts";
import { toolDir } from "../src/paths.ts";
import { buildContent, type BuildOutput } from "../src/render/build.ts";
import { variants } from "../src/schema/shared.ts";

const paper = process.argv[2] ?? "a4";
if ((paper !== "a4" && paper !== "letter") || process.argv.length > 3) {
  throw new Error("Usage: just review-pages [a4|letter]");
}
const source = path.join(toolDir, "fixtures/content");
const parent = path.join(toolDir, "build");
mkdirSync(parent, { recursive: true });
const folder = mkdtempSync(path.join(parent, `review-${paper}-`));
const themes = ["default", "_test"] as const;

// Freeze both inputs before rendering. Never rewrite a link to a source worksheet.
const snapshot = path.join(folder, "default");
cpSync(path.join(source, "documents"), path.join(snapshot, "documents"), {
  recursive: true,
  filter(file) {
    if (path.basename(file).startsWith(".")) return false;
    if (lstatSync(file).isSymbolicLink()) {
      throw new Error(
        `Unexpected link in review fixtures: ${path.relative(source, file)}`,
      );
    }
    return true;
  },
});
const config = readFileSync(path.join(source, CONFIG_FILE), "utf8");
writeFileSync(path.join(snapshot, CONFIG_FILE), config);
const fixtures = normaliseContent({ cwd: snapshot });
for (const error of fixtures.diagnostics) {
  process.stderr.write(formatDiagnostic(error, toolDir));
}
if (fixtures.diagnostics.length || !fixtures.documents.length) {
  throw new Error("Expected valid worksheets in fixtures/content.");
}

// Only replace the budget value. Re-serialising a whole worksheet can change literal blocks.
// The private index compares the resulting page counts with the validated original budgets.
for (const { file, slug } of fixtures.documents) {
  if (!fixtures.budgets.has(slug)) continue;
  const yaml = readFileSync(file, "utf8");
  const budget = parseDocument(yaml).get("max_pages", true);
  const range = isMap(budget) ? budget.range : undefined;
  if (!range) throw new Error(`Cannot locate max_pages for ${slug}`);
  writeFileSync(file, yaml.slice(0, range[0]) + "{}\n" + yaml.slice(range[1]));
}
cpSync(snapshot, path.join(folder, "_test"), { recursive: true });

const outputs = new Map<string, BuildOutput>();
let pages = 0;
for (const theme of themes) {
  console.log(`Rendering ${theme} on ${paper}…`);
  const root = path.join(folder, theme);
  const themed = parseDocument(config);
  themed.set("theme", theme);
  writeFileSync(path.join(root, CONFIG_FILE), themed.toString());
  const report = await buildContent({ cwd: root, variants, paper, png: true });
  for (const note of report.notes)
    process.stderr.write(formatNote(note, toolDir));
  for (const error of report.diagnostics)
    process.stderr.write(formatDiagnostic(error, toolDir));
  if (report.diagnostics.length) throw new Error(`Could not render ${theme}.`);
  for (const output of report.outputs) {
    if (!output.pngs.length || output.pngs.length !== output.layout.pages) {
      throw new Error(
        `Missing pages for ${theme} ${output.slug} ${output.variant}`,
      );
    }
    outputs.set(`${theme}/${output.slug}/${output.variant}`, output);
    pages += output.pngs.length;
  }
  rmSync(path.join(root, "documents"), { recursive: true });
}

const link = (file: string) =>
  path.relative(folder, file).split(path.sep).map(encodeURIComponent).join("/");
const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const rows: string[] = [];
const sections: string[] = [];
const overruns: string[] = [];
for (const { slug, subject } of fixtures.documents) {
  const name = escape(slug);
  const cells = variants.map((variant) => {
    const id = `sheet-${sections.length}`;
    const max = fixtures.budgets.get(slug)?.[variant];
    const counts: number[] = [];
    const columns = themes.map((theme) => {
      const output = outputs.get(`${theme}/${slug}/${variant}`);
      if (!output) throw new Error(`Missing ${theme} ${slug} ${variant}`);
      const count = output.pngs.length;
      counts.push(count);
      const over = max !== undefined && count > max;
      if (over) {
        console.warn(
          `${theme} ${slug} ${variant}: ${count} pages, budget ${max}`,
        );
        overruns.push(
          `<a href="#${id}">${name} · ${variant} · ${theme} (${count}/${max})</a>`,
        );
      }
      const images = output.pngs.map(
        (png, i) =>
          `<a href="${link(png)}"><img loading="lazy" src="${link(png)}" alt="${theme} page ${i + 1}"></a>`,
      );
      return `<div><h3><a href="${link(output.pdf)}">${theme} · PDF (${count})</a>
        ${over ? `<mark>Over budget of ${max}</mark>` : ""}</h3>${images.join("")}</div>`;
    });
    sections.push(`<section id="${id}"><h2><a href="#index">↑ Index</a> ${name} / ${variant}</h2>
      <article>${columns.join("")}</article></section>`);
    const label = `${variant} · ${counts.join(" / ")}`;
    const over = counts.some((count) => max !== undefined && count > max);
    return `<td><a href="#${id}">${over ? `<mark>${label}</mark>` : label}</a></td>`;
  });
  rows.push(
    `<tr><th scope="row">${escape(subject)} / ${name}</th>${cells.join("")}</tr>`,
  );
}
const summary = `${rows.length} worksheets · ${outputs.size} PDFs · ${pages} pages · ${overruns.length} over budget`;
writeFileSync(
  path.join(folder, "index.html"),
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reference pages · ${paper}</title>
<style>
body{font:16px/1.5 system-ui;color:#172d39;background:#edf1f3;margin:2vw}
a{color:#005d72;text-underline-offset:3px}h2{position:sticky;top:0;background:#173645;color:white;padding:.5em;margin-bottom:0}
h2 a{color:white;margin-right:2em;font-size:16px}article{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2vw}
table{width:100%;border-collapse:collapse;text-align:left;background:white}td,th{padding:.5em;border-bottom:1px solid #ccd7dd}
img{width:100%;height:auto;aspect-ratio:auto ${paper === "a4" ? "210/297" : "17/22"};margin-bottom:1em}mark{background:#ffdf92;padding:.1em .3em}
@media(max-width:720px){article{display:block}h2{font-size:1em}nav{overflow:auto}}
</style>
<body id="index"><h1>Reference pages · ${paper.toUpperCase()}</h1>
<p><strong>Private review · Includes answers.</strong> ${summary}</p>
<p>Page counts show default / _test. Select a variant to compare both themes. Open a page for full size.</p>
${overruns.length ? `<p>Preview only · These builds exceed their original limits (pages / budget)<br>${overruns.join("<br>")}</p>` : ""}
<nav><table><tbody>${rows.join("")}</tbody></table></nav>${sections.join("")}</body></html>`,
);
console.log(summary, path.relative(toolDir, path.join(folder, "index.html")));
