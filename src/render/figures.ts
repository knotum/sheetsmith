/**
 * Figure staging (spec: _Figures_, _Render pipeline_ step 2; slice B5). Typst reads nothing outside the content root,
 * and a package reads no file of the document it renders, so before a document is rendered every figure it shows is
 * written below `build/<slug>/figures/`, at its path from the content root, and the package reads it from there
 * through a function the staged `render.typ` gives it (`stage.ts`):
 *
 * - an SVG with the theme's values in place of its sentinels and, in a styled figure, the theme's text colour as the
 *   paint of what names none (`src/svg/sentinels.ts`), so a theme restyles every figure while the file in the
 *   document folder stays as it is;
 * - a PNG or JPEG byte for byte.
 *
 * Before that, `probeFigures` lets Typst read every figure file on its own: one Typst cannot parse or decode fails
 * with `render/figure-file` at the place Typst names in the SVG, or at the figure's `src`, instead of failing the
 * render inside the package, where the error would name no figure. The check already refuses what it can see without
 * Typst (`lint/figure-file`, `src/document/lint.ts`).
 *
 * Inside the package, Typst sets the text of an SVG whose font family is not among the fonts it may use - with
 * `--ignore-system-fonts`, the theme's `fonts/` - in the font around the image, the body font, without a warning
 * (verified with Typst 0.15.1). A figure would then silently show another font than it names, so every family list of
 * an SVG must name one the theme has, after the sentinels are replaced: `render/missing-font`, at the family in the SVG
 * file, otherwise. A styled figure names only sentinels (`lint/sentinel`), so this concerns a figure with
 * `styled: false`, or a theme that lacks its own body or math font.
 */
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import type { Diagnostic, SourceLocation } from "../errors.ts";
import type { Ir } from "../ir/schema.ts";
import { walkIr, type IrFigureFields } from "../ir/walk.ts";
import { buildDir } from "../ir/write.ts";
import { declarationsOf } from "../svg/scan.ts";
import {
  familiesOf,
  sentinelValues,
  substituteSentinels,
  type SentinelValues,
} from "../svg/sentinels.ts";
import { fontFaces } from "../theme/fonts.ts";
import type { Theme } from "../theme/load.ts";
import type { Path } from "../schema/validate.ts";
import { locator } from "../yaml/load.ts";
import { runTypst } from "./typst.ts";

/** The folder below `build/<slug>/` that holds the staged figures; `render.typ` reads them from there. */
export const FIGURES_DIR = "figures";

/**
 * Stages every figure of `ir`, read from the content root `root`, for a render with `theme`. Every figure the full IR
 * holds is staged, those of solutions too, so one staging serves every variant; a variant draws only what its IR holds.
 *
 * @returns `render/missing-font` for each family list of an SVG that names no family of the theme's fonts
 */
export function stageFigures(root: string, ir: Ir, theme: Theme): Diagnostic[] {
  const dir = path.join(buildDir(root, ir.slug), FIGURES_DIR);
  rmSync(dir, { recursive: true, force: true });
  const values = sentinelValues(theme.tokens);
  const available = new Set(
    (theme.fontDir === undefined ? [] : fontFaces(theme.fontDir)).flatMap(
      ({ families }) => families.map((family) => family.toLowerCase()),
    ),
  );
  const diagnostics: Diagnostic[] = [];
  for (const { figure, styled } of figuresOf(ir)) {
    const { src } = figure;
    const source = path.join(root, src);
    const target = path.join(dir, src);
    mkdirSync(path.dirname(target), { recursive: true });
    if (path.extname(src) !== ".svg") {
      copyFileSync(source, target);
      continue;
    }
    const svg = readFileSync(source, "utf8");
    diagnostics.push(...missingFamilies(svg, source, values, available));
    writeFileSync(target, substituteSentinels(svg, values, styled));
  }
  return diagnostics;
}

/**
 * `render/missing-font` for each family list of the SVG text `svg` (the file `file`) none of whose families, with the
 * sentinels resolved by `values`, is `available` (in lower case).
 */
function missingFamilies(
  svg: string,
  file: string,
  values: SentinelValues,
  available: ReadonlySet<string>,
): Diagnostic[] {
  const locate = locator(file, svg);
  return declarationsOf(svg).flatMap((declaration) => {
    const families = familiesOf(declaration);
    const resolved = families.map(
      ({ name }) => values.families.get(name.toLowerCase()) ?? name,
    );
    const [first] = families;
    if (
      first === undefined ||
      resolved.some((name) => available.has(name.toLowerCase()))
    ) {
      return [];
    }
    return [
      {
        code: "render/missing-font",
        message: `the font family ${resolved.map((name) => `"${name}"`).join(", ")} of this figure is not in the theme's fonts/, so Typst would set its text in the body font`,
        hint: "Typst sets the text of a figure only in a family of the theme's fonts/, and in the body font without a warning otherwise: write the sentinel SS-Body or SS-Math, or a family the theme has.",
        location: locate(first.offset),
      },
    ];
  });
}

/**
 * Every figure file of `ir` once, by its `src`: its first figure and that figure's path in the document file, and
 * whether any figure that shows it is styled. The lint has then held the file to the sentinels (src/document/lint.ts),
 * so it is staged as a styled figure wherever it is shown.
 */
function figuresOf(
  ir: Ir,
): { figure: IrFigureFields; path: Path; styled: boolean }[] {
  const found = new Map<
    string,
    { figure: IrFigureFields; path: Path; styled: boolean }
  >();
  for (const visit of walkIr(ir)) {
    if (visit.kind !== "figure") continue;
    const first = found.get(visit.figure.src);
    found.set(visit.figure.src, {
      figure: first?.figure ?? visit.figure,
      path: first?.path ?? visit.path,
      styled: (first?.styled ?? false) || visit.figure.styled,
    });
  }
  return [...found.values()];
}

/** The probe file and its output, in the document's build folder; neither is kept. */
const PROBE = "figures.probe";

/** An error Typst reports on a line of the probe file. */
const PROBE_ERROR = new RegExp(
  `${PROBE.replace(".", "\\.")}\\.typ:(\\d+):\\d+: error: (.*)$`,
);

/** A place Typst's SVG reader names at the end of its message: "(… at 3:1)". */
const SVG_PLACE = / at (\d+):(\d+)\)$/;

/**
 * Lets Typst read every figure file of `ir` from the content root `root`, each on its own line of a probe file, as the
 * package reads it: its bytes, in the format its extension names. Typst may stop at the first figure it cannot read,
 * so the probe runs again without the figures that failed until none fails.
 *
 * @param locate places a path of the document file
 * @returns `render/figure-file` for each figure Typst cannot read: in an SVG at the place Typst names, else at `src`
 */
export async function probeFigures(
  root: string,
  ir: Ir,
  locate: (at: Path) => SourceLocation,
): Promise<Diagnostic[]> {
  let remaining = figuresOf(ir);
  if (remaining.length === 0) return [];
  const dir = buildDir(root, ir.slug);
  const probe = path.join(dir, `${PROBE}.typ`);
  const output = path.join(dir, `${PROBE}.pdf`);
  mkdirSync(dir, { recursive: true });
  const diagnostics: Diagnostic[] = [];
  try {
    while (remaining.length > 0) {
      writeFileSync(
        probe,
        remaining
          .map(
            ({ figure }) =>
              `#image(read(${JSON.stringify(`/${figure.src}`)}, encoding: none), format: "${path.extname(figure.src).slice(1)}")\n`,
          )
          .join(""),
      );
      const result = await runTypst([
        "compile",
        "--root",
        root,
        "--ignore-system-fonts",
        "--ignore-embedded-fonts",
        "--diagnostic-format",
        "short",
        probe,
        output,
      ]);
      const failed = new Map<number, string>();
      for (const line of result.stderr.split("\n")) {
        const match = PROBE_ERROR.exec(line.trim());
        if (match !== null) failed.set(Number(match[1]) - 1, match[2] ?? "");
      }
      const unread = remaining.filter((_, index) => failed.has(index));
      // An error on no figure's line is the package's to report: the render that follows fails with it.
      if (unread.length === 0) break;
      for (const [index, message] of failed) {
        const entry = remaining[index];
        if (entry !== undefined) {
          diagnostics.push(unreadable(root, entry, message, locate));
        }
      }
      remaining = remaining.filter((_, index) => !failed.has(index));
    }
  } finally {
    rmSync(probe, { force: true });
    rmSync(output, { force: true });
  }
  return diagnostics;
}

/** `render/figure-file` for the figure `entry`, which Typst cannot read for the reason `message`. */
function unreadable(
  root: string,
  { figure, path: at }: { figure: IrFigureFields; path: Path },
  message: string,
  locate: (at: Path) => SourceLocation,
): Diagnostic {
  const place =
    path.extname(figure.src) === ".svg" ? SVG_PLACE.exec(message) : null;
  return {
    code: "render/figure-file",
    message: `Typst cannot read the figure "${figure.src}": ${message}`,
    hint:
      place === null
        ? "Typst cannot decode this file: export the figure again as a PNG, JPEG or SVG, with the extension its format names."
        : "The SVG is not well-formed XML here, or holds what Typst's SVG reader does not take: correct it, or export the figure again.",
    location:
      place === null
        ? locate([...at, "src"])
        : {
            file: path.join(root, figure.src),
            line: Number(place[1]),
            column: Number(place[2]),
          },
  };
}
