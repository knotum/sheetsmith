/**
 * The probe behind the formula lint's allowlist (`../support.ts`): which commands and environments of KaTeX the print
 * renderer sets. `just math-support` runs it and writes `support.json`. `just math-support-check`, part of `just
 * verify`, only compares the versions recorded there with the ones in use, so an update of KaTeX, mitex, Typst or the
 * default theme's math font needs a new probe.
 *
 * Every name KaTeX defines is probed with arguments that fit it (`formulas.ts`) and has to pass, in this order:
 *
 * 1. KaTeX strict, as the lint calls it. A refusal that other arguments might avoid stops the probe, so no name is
 *    unsupported only because the probe called it wrongly.
 * 2. mitex and the pinned Typst, as in a build (`pages.ts`): with the default theme's math font and PDF/UA-1, without
 *    an error, a warning or a glyph the font lacks.
 * 3. The characters of KaTeX's own rendering, in the same style (`compare.ts`), or a difference that was looked at by
 *    hand.
 * 4. An effect: if KaTeX renders the formula differently without the command, so does the print (`\hline` does not).
 * 5. A longer argument: it prints too, and a brace or an arrow that spans it in KaTeX gets longer in print.
 * 6. A drawing of its own: two commands that KaTeX tells apart and that print alike stop the probe until they were
 *    looked at (`ALIKE`, `MISPRINTS`), since lines are no characters (`\xcancel` prints like `\cancel`).
 *
 * Delimiters are probed after every sizing command, `\left`, `\middle` and `\right`, and have to grow there.
 *
 * That leaves out where things are on the page, spacing, and arguments and combinations other than the probed ones.
 * The argument shapes that are known to fail are rules in `../mitex.ts`; `SHAPES` holds them to the renderer.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import katex from "katex";

import { toolDir, toolPaths } from "../../paths.ts";
import { MITEX, vendoredDir } from "../../render/packages.ts";
import { readToolchain } from "../../render/toolchain.ts";
import { fontFaces } from "../../theme/fonts.ts";
import type { Tokens } from "../../theme/schema.ts";
import { GAP_MACROS } from "../latex.ts";
import { DEFINITIONS, katexMarkup } from "../lint.ts";
import {
  CLOSING,
  PRINTS,
  PRINTS_BEFORE,
  PRINTS_CLOSED,
  PRINTS_PLAIN,
  isPrinted,
  SUPPORT,
  type Support,
} from "../support.ts";
import {
  ALIKE,
  characters,
  mathmlCharacters,
  MISPRINTS,
  REVIEWED,
  REVIEWED_STYLES,
  styleProblem,
} from "./compare.ts";
import {
  delimiterSamples,
  leftSample,
  samples,
  type DelimiterSample,
  type Sample,
} from "./formulas.ts";
import { Printer, type Formula, type Page } from "./pages.ts";

/** Commands that are not probed, with their result. */
const NOT_PROBED: ReadonlyMap<string, string> = new Map([
  ...[...DEFINITIONS].map((name): [string, string] => [
    `\\${name}`,
    "not probed: defines a macro",
  ]),
  ...Object.values(GAP_MACROS).map((body): [string, string] => [
    /^\\[a-z]+/.exec(body)?.[0] ?? "",
    "not probed: carries a gap",
  ]),
  ...["\\show", "\\message", "\\errmessage"].map((name): [string, string] => [
    name,
    "not probed: writes to the console",
  ]),
]);

/**
 * Formulas on both sides of the argument rules in `../mitex.ts`: whether each prints, and for an argument that is
 * left out in silence the formula it then prints like.
 */
const SHAPES: readonly {
  readonly tex: string;
  readonly prints: boolean;
  readonly without?: string;
}[] = [
  ...[
    ...["pt", "mm", "cm", "in", "em"].map((unit) => `a\\hspace{-.5${unit}}b`),
    String.raw`\operatorname*{arg\,max}_x`,
    String.raw`\mathscr{A B}`,
    String.raw`\mathscr F`,
    String.raw`\begin{array}{ r r }x&y\\\end{array}`,
  ].map((tex) => ({ tex, prints: true })),
  ...[
    String.raw`a\hspace{2ex}b`,
    String.raw`a\hspace{2.mm}b`,
    String.raw`a\hspace*{1em}b`,
    String.raw`\mathscr{\alpha}`,
    String.raw`\mathscr{A_1}`,
    String.raw`\begin{array}{|}x\end{array}`,
  ].map((tex) => ({ tex, prints: false })),
  ...["|", ":"].map((line) => ({
    tex: `\\begin{array}{c${line}c}x&y\\end{array}`,
    prints: false,
    without: String.raw`\begin{array}{cc}x&y\end{array}`,
  })),
  // Aligned like its first column, which does take effect.
  ...[
    { columns: "lr", prints: false },
    { columns: "rr", prints: true },
  ].map(({ columns, prints }) => ({
    tex: `\\begin{array}{${columns}}x&y\\\\xxx&yyy\\end{array}`,
    prints,
    without: String.raw`\begin{array}{ll}x&y\\xxx&yyy\end{array}`,
  })),
];

/** KaTeX's reasons to refuse a command whatever its arguments are: it is no math, or strict mode forbids it. */
const FINAL_REFUSAL =
  /^(?:Undefined control sequence|Can't use function|LaTeX's (?:accent )?\S+ works only in text mode|HTML extension is disabled|No character metrics)/;

/** A formula as KaTeX renders it: the MathML and the HTML of its markup. */
interface Shown extends Formula {
  readonly mathml: string;
  readonly html: string;
}

/** What KaTeX strict makes of `tex`, inline if it allows that, or why it refuses the formula. */
function katexResult(tex: string): Shown | { readonly refusal: string } {
  let refusal: string | undefined;
  for (const display of [false, true]) {
    try {
      const markup = katexMarkup(tex, display);
      const mathml = /<math[^]*<\/math>/.exec(markup)?.[0] ?? "";
      return {
        tex,
        display,
        mathml: mathml.replace(/<annotation[^]*<\/annotation>/, ""),
        html: markup.replace(mathml, ""),
      };
    } catch (error) {
      if (!(error instanceof katex.ParseError)) throw error;
      refusal ??= error.rawMessage.replace(/^LaTeX-incompatible.*?: /, "");
    }
  }
  return { refusal: refusal ?? "" };
}

/** Formulas as KaTeX shows them and as they print. A formula is printed once, whichever names it belongs to. */
class Results {
  readonly shown = new Map<string, Shown>();
  readonly failures = new Map<string, string>();
  readonly pages = new Map<string, Page>();
  readonly #printer: Printer;

  constructor(printer: Printer) {
    this.#printer = printer;
  }

  /** Takes in a formula to print. @returns why KaTeX refuses it, if it does */
  add(tex: string | undefined): string | undefined {
    if (tex === undefined || this.shown.has(tex)) return undefined;
    const result = katexResult(tex);
    if ("refusal" in result) return result.refusal;
    this.shown.set(tex, result);
    return undefined;
  }

  /** Finds the failures among the formulas added since the last call. */
  async findFailures(): Promise<void> {
    const added = [...this.shown.values()].filter(
      ({ tex }) => !this.#tried.has(tex),
    );
    for (const { tex } of added) this.#tried.add(tex);
    for (const [tex, message] of await this.#printer.failures(added)) {
      this.failures.set(tex, message);
    }
  }
  readonly #tried = new Set<string>();

  /** Prints every formula that does not fail. */
  async print(): Promise<void> {
    const printing = [...this.shown.values()].filter(
      ({ tex }) => !this.failures.has(tex),
    );
    for (const [tex, page] of await this.#printer.pages(printing)) {
      this.pages.set(tex, page);
    }
  }

  /**
   * Why the formula `tex` with `name` in it does not print as KaTeX shows it, if it does not. `parts` is set where a
   * tall delimiter may be put together from several glyphs of one character.
   */
  problemOf(name: string, tex: string, parts = false): string | undefined {
    const failure = this.failures.get(tex);
    if (failure !== undefined) return `does not print: ${failure}`;
    const { mathml = "", html = "" } = this.shown.get(tex) ?? {};
    const text = this.pages.get(tex)?.text ?? "";
    const compared = (of: string) =>
      parts ? [...new Set(Array.from(of))].join("") : of;
    const printed = compared(characters(text));
    const shown = compared(mathmlCharacters(mathml));
    const reviewed = REVIEWED.get(name);
    if (reviewed !== undefined && printed === characters(`ab${reviewed}`)) {
      return undefined;
    }
    if (printed !== shown) {
      return `prints other characters: ${printed}, not ${shown}`;
    }
    const style = REVIEWED_STYLES.has(name)
      ? undefined
      : styleProblem(html, text);
    return style === undefined ? undefined : `misprints: ${style}`;
  }

  /** Whether `tex` is drawn as `without`, by what `of` says about a page, although KaTeX tells the two apart. */
  isIgnored(
    tex: string,
    without: string,
    of: "drawing" | "shapes" = "drawing",
  ): boolean {
    const plain = this.pages.get(without);
    return (
      plain !== undefined &&
      this.shown.get(without)?.mathml !== this.shown.get(tex)?.mathml &&
      plain[of] === this.pages.get(tex)?.[of]
    );
  }
}

/** Probes every name. `problems` are gaps in the probe itself, which must not end up in the list as results. */
async function probe(
  printer: Printer,
): Promise<{ support: Support; problems: string[] }> {
  const problems: string[] = [];
  const found = {
    commands: new Map<string, string>(),
    environments: new Map<string, string>(),
  };
  const results = new Results(printer);

  const accepted: Sample[] = [];
  for (const sample of await samples()) {
    const { name, kind, formula } = sample;
    const refusal = NOT_PROBED.get(name) ?? results.add(formula);
    if (refusal === undefined) {
      accepted.push(sample);
      continue;
    }
    found[kind].set(
      name,
      NOT_PROBED.has(name) ? refusal : `KaTeX refuses it: ${refusal}`,
    );
    if (!NOT_PROBED.has(name) && !FINAL_REFUSAL.test(refusal)) {
      problems.push(
        `KaTeX refuses ${formula} (${refusal}): give ${name} a formula in src/math/probe/formulas.ts`,
      );
    }
  }
  const delimiters = await delimiterSamples();
  await results.findFailures();
  // Typst names one delimiter it finds unclosed in each run, so these are printed apart from the rest.
  for (const { formulas } of delimiters) results.add(formulas[0]?.formula);
  await results.findFailures();

  const closed = closedDelimiters(delimiters, results);
  for (const { formula } of closed) results.add(formula);
  await results.findFailures();

  // The further formulas of what prints so far. KaTeX may refuse one; then no author can write it.
  for (const sample of accepted) {
    if (results.failures.has(sample.formula)) continue;
    const { without, optional, last, wide } = sample;
    for (const tex of [without, optional, last, wide]) results.add(tex);
  }
  for (const { tex, without } of SHAPES) {
    const refusal = results.add(tex) ?? results.add(without);
    if (refusal !== undefined) {
      problems.push(`KaTeX refuses the shape ${tex}: ${refusal}`);
    }
  }
  for (const { formula, without } of [
    ...delimiters
      .filter(({ formulas: [first] }) => !hasFailed(results, first?.formula))
      .flatMap(({ formulas }) => formulas),
    ...closed,
  ]) {
    const refusal = results.add(formula) ?? results.add(without);
    if (refusal !== undefined) {
      problems.push(`KaTeX refuses the delimiter in ${formula}: ${refusal}`);
    }
  }
  await results.findFailures();
  await results.print();

  for (const { name, kind, formula, without, ...further } of accepted) {
    const { optional, last, wide } = further;
    const misprint = MISPRINTS.get(name);
    const problem =
      results.problemOf(name, formula) ??
      (misprint === undefined ? undefined : `misprints: ${misprint}`) ??
      (results.isIgnored(formula, without)
        ? "is ignored: the formula prints the same without it"
        : undefined) ??
      (wide === undefined ? undefined : wideProblem(results, formula, wide));
    // An extra formula that KaTeX refuses cannot be written, so it need not print.
    const isWritable = (tex: string | undefined): tex is string =>
      tex !== undefined && results.shown.has(tex);
    found[kind].set(
      name,
      problem ??
        (isWritable(last) && results.failures.has(last)
          ? PRINTS_BEFORE
          : isWritable(optional) &&
              results.problemOf(name, optional) !== undefined
            ? PRINTS_PLAIN
            : PRINTS),
    );
  }

  for (const { tex, prints, without } of SHAPES) {
    const printed =
      !results.failures.has(tex) &&
      !(without !== undefined && results.isIgnored(tex, without));
    if (printed !== prints) {
      problems.push(
        `${tex} ${printed ? "prints" : "does not print"}: its rule in src/math/mitex.ts no longer holds`,
      );
    }
  }
  for (const { formula, closing } of closed) {
    if (results.failures.has(formula) === CLOSING.has(closing)) {
      problems.push(
        `${formula} ${CLOSING.has(closing) ? "does not print" : "prints"}: CLOSING in src/math/support.ts no longer holds`,
      );
    }
  }
  problems.push(
    ...alikeProblems(
      results,
      accepted.filter(({ name, kind }) => isPrinted(found[kind].get(name))),
    ),
  );
  const sorted = (of: Iterable<readonly [string, string]>) =>
    Object.fromEntries([...of].sort(([a], [b]) => (a < b ? -1 : 1)));
  const delimitersAfter = (use: DelimiterSample["use"]) =>
    sorted(
      delimiters
        .filter((sample) => sample.use === use)
        .map((sample) => [
          sample.name,
          delimiterResult(results, sample, closed),
        ]),
    );
  return {
    support: {
      versions: versionsInUse(versionFiles()),
      commands: sorted(found.commands),
      environments: sorted(found.environments),
      delimiters: {
        sized: delimitersAfter("sized"),
        left: delimitersAfter("left"),
        middle: delimitersAfter("middle"),
        right: delimitersAfter("right"),
      },
    },
    problems,
  };
}

const hasFailed = (results: Results, tex: string | undefined): boolean =>
  tex !== undefined && results.failures.has(tex);

/** In MathML, a sign that is stretched over or under what is written before it; an arrow with a label comes first. */
const SPANNING = /(?<!<m(?:over|under|underover)>)<mo stretchy="true"/;

/**
 * Why `formula` does not print with a longer argument, `wide`, if it does not: Typst has a message about it, or a sign
 * that spans the argument in KaTeX keeps its length in print. Whether an arrow is as long as its label is not asked.
 */
function wideProblem(
  results: Results,
  formula: string,
  wide: string,
): string | undefined {
  const failure = results.failures.get(wide);
  if (failure !== undefined) {
    return `does not print with a longer argument: ${failure}`;
  }
  const page = results.pages.get(wide);
  return page !== undefined &&
    SPANNING.test(results.shown.get(formula)?.mathml ?? "") &&
    page.shapes === results.pages.get(formula)?.shapes
    ? "misprints: does not span its argument"
    : undefined;
}

/**
 * The delimiters that Typst wants closed after `\left`, each with every `CLOSING` after `\right`. The
 * first one also with every other delimiter that prints there, to see that those do not close it.
 */
function closedDelimiters(
  delimiters: readonly DelimiterSample[],
  results: Results,
): { formula: string; without: string; name: string; closing: string }[] {
  const after = (use: DelimiterSample["use"], failure: string | undefined) =>
    delimiters
      .filter(
        ({ use: its, formulas: [first] }) =>
          its === use && results.failures.get(first?.formula ?? "") === failure,
      )
      .map(({ name }) => name);
  const others = after("right", undefined).filter((name) => !CLOSING.has(name));
  return after("left", "unclosed delimiter").flatMap((name, index) =>
    [...CLOSING, ...(index === 0 ? others : [])].map((closing) => ({
      ...leftSample(name, closing),
      name,
      closing,
    })),
  );
}

/** The result of one delimiter in one use: the first problem of its formulas, if there is one. */
function delimiterResult(
  results: Results,
  { name, use, formulas }: DelimiterSample,
  closed: ReturnType<typeof closedDelimiters>,
): string {
  const problemIn = (of: DelimiterSample["formulas"]) =>
    of
      .map(
        ({ formula, without }) =>
          results.problemOf(name, formula, true) ??
          (results.isIgnored(formula, without, "shapes")
            ? "does not grow"
            : undefined),
      )
      .find((problem) => problem !== undefined);
  const [first] = formulas;
  if (!hasFailed(results, first?.formula)) return problemIn(formulas) ?? PRINTS;
  const pairs = closed.filter(
    (pair) => pair.name === name && CLOSING.has(pair.closing),
  );
  return use === "left" && pairs.length > 0 && problemIn(pairs) === undefined
    ? PRINTS_CLOSED
    : (problemIn(formulas.slice(0, 1)) ?? PRINTS);
}

/** One line for each pair of commands that prints alike, is told apart by KaTeX and is not in `ALIKE`. */
function alikeProblems(results: Results, printed: readonly Sample[]): string[] {
  const byDrawing = new Map<string, Sample[]>();
  for (const sample of printed) {
    const drawing = results.pages.get(sample.formula)?.drawing ?? "";
    byDrawing.set(drawing, [...(byDrawing.get(drawing) ?? []), sample]);
  }
  const mathml = ({ formula }: Sample) => results.shown.get(formula)?.mathml;
  return [...byDrawing.values()].flatMap((group) =>
    group.flatMap((one, index) =>
      group
        .slice(index + 1)
        .filter(
          (other) =>
            mathml(one) !== mathml(other) &&
            !ALIKE.some(
              (names) => names.includes(one.name) && names.includes(other.name),
            ),
        )
        .map(
          (other) =>
            `${one.name} and ${other.name} print alike, but not in KaTeX: look at both and add them to ALIKE or one to MISPRINTS in src/math/probe/compare.ts`,
        ),
    ),
  );
}

/** The files that say which versions are in use: KaTeX's, mitex's and Typst's, and the default theme's math font. */
export type VersionFiles = Record<
  "katex" | "mitex" | "typst" | "mathFont",
  string
>;

/** The installed KaTeX, the vendored mitex, the pinned Typst and the bundled math font. */
export function versionFiles(): VersionFiles {
  const theme = path.join(toolPaths.themes, "default");
  const { font } = JSON.parse(
    readFileSync(path.join(theme, "tokens.json"), "utf8"),
  ) as Tokens;
  const face = fontFaces(path.join(theme, "fonts")).find(
    ({ families, math }) => math && families.includes(font.math),
  );
  if (face === undefined) throw new Error("the default theme has no math font");
  return {
    katex: fileURLToPath(
      new URL("../package.json", import.meta.resolve("katex")),
    ),
    mitex: path.join(vendoredDir(MITEX), "typst.toml"),
    typst: toolPaths.toolchain,
    mathFont: face.file,
  };
}

/** The versions `files` name; the font by its SHA-256, since any other file may hold other symbols. */
function versionsInUse(files: VersionFiles): Record<string, string> {
  const katexPackage = JSON.parse(readFileSync(files.katex, "utf8")) as {
    version: string;
  };
  const manifest = readFileSync(files.mitex, "utf8");
  return {
    katex: katexPackage.version,
    mitex: /^version = "(.+)"$/m.exec(manifest)?.[1] ?? "unknown",
    typst: readToolchain(files.typst).version,
    mathFont: `sha256 ${createHash("sha256").update(readFileSync(files.mathFont)).digest("hex")}`,
  };
}

/** One line for each version in `files` that `support.json` was not probed with. */
export function versionDrift(files: VersionFiles = versionFiles()): string[] {
  return Object.entries(versionsInUse(files))
    .filter(([name, version]) => SUPPORT.versions[name] !== version)
    .map(
      ([name, version]) =>
        `${name} is ${version}, but src/math/support.json was probed with ${SUPPORT.versions[name] ?? "none"}`,
    );
}

/** Fails when the versions in `support.json` are not the ones in use. @returns the process exit code */
function check(): number {
  const drift = versionDrift();
  if (drift.length === 0) return 0;
  process.stderr.write(
    `${drift.join("\n")}\nRun \`just math-support\`, review the changed results and commit them.\n`,
  );
  return 1;
}

/** Writes `support.json`, unless the probe has gaps. @returns the process exit code */
async function write(): Promise<number> {
  const root = mkdtempSync(path.join(tmpdir(), "sheetsmith-math-"));
  try {
    const started = Date.now();
    const printer = new Printer(root);
    const { support, problems } = await probe(printer);
    if (problems.length > 0) {
      process.stderr.write(`${problems.join("\n")}\n`);
      return 1;
    }
    writeFileSync(
      path.join(toolDir, "src", "math", "support.json"),
      `${JSON.stringify(support, null, 2)}\n`,
    );
    const counts = new Map<string, number>();
    for (const results of [support.commands, support.environments]) {
      for (const result of Object.values(results)) {
        const kind = result.replace(/:.*/s, "");
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
      }
    }
    process.stdout.write(
      [
        ...[...counts].map(
          ([kind, count]) => `${String(count).padStart(5)} ${kind}`,
        ),
        `Typst ran ${printer.runs} times, ${Math.round((Date.now() - started) / 1000)} s in all.`,
        "",
      ].join("\n"),
    );
    return 0;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = process.argv.includes("--check") ? check() : await write();
}
