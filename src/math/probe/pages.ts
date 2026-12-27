/**
 * How the probe (`run.ts`) prints formulas: many at once, one per page, with the pinned Typst and the package a build
 * stages (`typst/src/math.typ`), so they go the way a document's formulas go.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";

import { toolPaths } from "../../paths.ts";
import { defaultPdfStandard } from "../../render/build.ts";
import { packagesDir, stageShared } from "../../render/stage.ts";
import { runTypst } from "../../render/typst.ts";
import { loadTheme } from "../../theme/load.ts";
import { toolVersion } from "../../version.ts";

/** A formula and whether it is set on a line of its own. */
export interface Formula {
  readonly tex: string;
  readonly display: boolean;
}

/** One printed formula: the text of its page, and what is drawn there. */
export interface Page {
  readonly text: string;
  readonly drawing: string;
  /** The glyphs and lines of the drawing with their sizes, wherever they are on the page. */
  readonly shapes: string;
}

/** The start of the Typst file; each formula follows on a line of its own. */
const HEAD = [
  '#import "/src/math.typ": formula',
  '#let theme = json("/theme.json")',
  '#set document(title: "Math support")',
  "#set page(width: 100mm, height: 40mm, margin: 10mm)",
  '#set text(font: theme.font.body, lang: "en")',
  "#show math.equation: set text(font: theme.font.math)",
];

export class Printer {
  /** How often Typst ran. */
  runs = 0;
  readonly #dir: string;
  readonly #fontDirs: readonly string[];

  /** Stages the package and the default theme below `root`, a directory for this printer alone. */
  constructor(root: string) {
    mkdirSync(path.join(root, "build"));
    const theme = loadTheme("default", root, {
      file: root,
      line: 1,
      column: 1,
    });
    if (!theme.ok || theme.value.fontDirs.length === 0) {
      throw new Error("the default theme does not load or has no fonts");
    }
    stageShared(root, theme.value);
    // Typst's root is the package itself, so its math.typ can be imported alone.
    this.#dir = path.join(
      packagesDir(root),
      "local",
      "sheetsmith",
      toolVersion,
    );
    this.#fontDirs = theme.value.fontDirs;
    writeFileSync(
      path.join(this.#dir, "theme.json"),
      JSON.stringify(theme.value.tokens),
    );
  }

  /**
   * Why formulas do not print, by formula: the first error or warning Typst has about each. Typst goes on after an
   * error inside `context`, so one run finds most of them. Where a message names no formula (a warning, a glyph the
   * font lacks), the formulas are halved until one is left.
   */
  async failures(
    formulas: readonly Formula[],
  ): Promise<ReadonlyMap<string, string>> {
    const [first] = formulas;
    if (first === undefined) return new Map();
    const found = await this.#compile(formulas);
    if (found.length === 0) return new Map();
    const failed = new Map<string, string>();
    for (const { formula, message } of found) {
      if (formula !== undefined && !failed.has(formula.tex)) {
        failed.set(formula.tex, message);
      }
    }
    if (failed.size === 0 && formulas.length === 1) {
      return new Map([
        [first.tex, found.map(({ message }) => message).join("; ")],
      ]);
    }
    const rest = formulas.filter(({ tex }) => !failed.has(tex));
    const middle = failed.size > 0 ? rest.length : Math.ceil(rest.length / 2);
    return new Map([
      ...failed,
      ...(await this.failures(rest.slice(0, middle))),
      ...(await this.failures(rest.slice(middle))),
    ]);
  }

  /** The pages of `formulas`, all of which print without a message, by formula. */
  async pages(
    formulas: readonly Formula[],
  ): Promise<ReadonlyMap<string, Page>> {
    const [problem] = await this.#compile(formulas);
    if (problem !== undefined) throw new Error(`Typst: ${problem.message}`);
    // Tags say what a formula is, not how it looks.
    const { OPS } = await getResolvedPDFJS();
    const tags = new Set<number>([
      OPS.beginMarkedContent,
      OPS.beginMarkedContentProps,
      OPS.endMarkedContent,
    ]);
    const pdf = await getDocumentProxy(
      new Uint8Array(readFileSync(path.join(this.#dir, "probe.pdf"))),
    );
    try {
      const pages = new Map<string, Page>();
      for (const [index, { tex }] of formulas.entries()) {
        const page = await pdf.getPage(index + 1);
        const { items } = await page.getTextContent({
          disableNormalization: true,
        });
        const { fnArray, argsArray } = await page.getOperatorList();
        const operators = fnArray.flatMap((operator, at) =>
          tags.has(operator)
            ? []
            : [{ operator, args: argsArray[at] as unknown }],
        );
        // Typst places and scales each shape with a transformation of its own.
        const shapes = new Set<string>();
        let scale: unknown;
        let size: unknown;
        for (const { operator, args } of operators) {
          if (operator === OPS.transform) {
            scale = (args as unknown[]).slice(0, 4);
          } else if (operator === OPS.setFont) size = args;
          else if (operator === OPS.showText) {
            shapes.add(JSON.stringify([scale, size, args]));
          } else if (operator === OPS.constructPath) {
            shapes.add(JSON.stringify([scale, args]));
          }
        }
        pages.set(tex, {
          text: items.map((item) => ("str" in item ? item.str : "")).join(""),
          drawing: JSON.stringify(operators),
          shapes: [...shapes].sort().join(),
        });
      }
      return pages;
    } finally {
      await pdf.loadingTask.destroy();
    }
  }

  /** Prints `formulas` into `probe.pdf`. @returns what Typst said, with the formula each message leads back to */
  async #compile(
    formulas: readonly Formula[],
  ): Promise<{ message: string; formula: Formula | undefined }[]> {
    this.runs++;
    writeFileSync(
      path.join(this.#dir, "probe.typ"),
      [
        ...HEAD,
        ...formulas.map(
          ({ tex, display }) =>
            `#page(context formula((tex: ${JSON.stringify(tex)}), theme, block: ${String(display)}))`,
        ),
      ].join("\n"),
    );
    const { exitCode, stderr } = await runTypst(
      [
        "compile",
        "--root",
        ".",
        "--package-cache-path",
        toolPaths.vendor,
        "--ignore-system-fonts",
        "--ignore-embedded-fonts",
        ...this.#fontDirs.flatMap((fonts) => ["--font-path", fonts]),
        "--creation-timestamp",
        "0",
        "--pdf-standard",
        defaultPdfStandard,
        "probe.typ",
        "probe.pdf",
      ],
      { cwd: this.#dir },
    );
    const messages = stderr
      .split(/^(?=(?:error|warning): )/m)
      .filter((message) => message.trim() !== "");
    if (exitCode !== 0 && messages.length === 0) {
      throw new Error(`Typst failed with exit code ${exitCode}`);
    }
    return messages.map((message) => {
      const line = /\bprobe\.typ:(\d+):/.exec(message)?.[1];
      return {
        message: message
          .slice(0, message.indexOf("\n"))
          .replace(/^error: (?:plugin errored with: error: )?/, ""),
        formula:
          line === undefined
            ? undefined
            : formulas[Number(line) - 1 - HEAD.length],
      };
    });
  }
}
