/**
 * The probe behind the formula lint's allowlist (`../support.ts`): which commands and environments of KaTeX the print
 * renderer sets. `just math-support` runs it and writes `support.json`. `just math-support-check`, part of `just
 * verify`, only compares the versions recorded there with the ones in use, so an update of KaTeX, mitex or Typst
 * needs a new probe.
 *
 * Every name KaTeX defines is probed with arguments that fit it (`formulas.ts`) and has to pass, in this order:
 *
 * 1. KaTeX strict, as the lint calls it. A refusal that other arguments might avoid stops the probe, so no name is
 *    unsupported only because the probe called it wrongly.
 * 2. mitex and the pinned Typst, as in a build (`pages.ts`): with the default theme's math font and PDF/UA-1, without
 *    an error, a warning or a glyph the font lacks.
 * 3. The characters of KaTeX's own rendering, text set as text (`compare.ts`), or a difference that was looked at by
 *    hand.
 * 4. An effect: if KaTeX renders the formula differently without the command, so does the print (`\hline` does not).
 *
 * That leaves out where things are on the page, the style of letters, and arguments and combinations other than the
 * probed ones. The argument shapes that are known to fail are rules in `../mitex.ts`; `SHAPES` holds them to the
 * renderer.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import katex from "katex";

import { toolDir, toolPaths } from "../../paths.ts";
import { MITEX, vendoredDir } from "../../render/packages.ts";
import { readToolchain } from "../../render/toolchain.ts";
import { GAP_MACROS } from "../latex.ts";
import { DEFINITIONS, katexMarkup } from "../lint.ts";
import {
  PRINTS,
  PRINTS_BEFORE,
  PRINTS_PLAIN,
  SUPPORT,
  type Support,
} from "../support.ts";
import {
  characters,
  mathmlCharacters,
  MISPRINTS,
  printsTextAsMath,
  REVIEWED,
} from "./compare.ts";
import { samples, type Sample } from "./formulas.ts";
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
    String.raw`\begin{array}{lcr}x&y&z\end{array}`,
  ].map((tex) => ({ tex, prints: true })),
  ...[
    String.raw`a\hspace{2ex}b`,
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
];

/** KaTeX's reasons to refuse a command whatever its arguments are: it is no math, or strict mode forbids it. */
const FINAL_REFUSAL =
  /^(?:Undefined control sequence|Can't use function|LaTeX's (?:accent )?\S+ works only in text mode|HTML extension is disabled|No character metrics)/;

/** What KaTeX strict makes of `tex`, inline if it allows that: its MathML, or why it refuses the formula. */
function katexResult(
  tex: string,
): (Formula & { readonly mathml: string }) | { readonly refusal: string } {
  let refusal: string | undefined;
  for (const display of [false, true]) {
    try {
      const mathml = /<math[^]*<\/math>/.exec(katexMarkup(tex, display))?.[0];
      return {
        tex,
        display,
        mathml: (mathml ?? "").replace(/<annotation[^]*<\/annotation>/, ""),
      };
    } catch (error) {
      if (!(error instanceof katex.ParseError)) throw error;
      refusal ??= error.rawMessage.replace(/^LaTeX-incompatible.*?: /, "");
    }
  }
  return { refusal: refusal ?? "" };
}

/** Probes every name. `problems` are gaps in the probe itself, which must not end up in the list as results. */
async function probe(
  printer: Printer,
): Promise<{ support: Support; problems: string[] }> {
  const problems: string[] = [];
  const results = {
    commands: new Map<string, string>(),
    environments: new Map<string, string>(),
  };
  const formulas = new Map<string, Formula & { readonly mathml: string }>();
  const accepts = (tex: string | undefined): string | undefined => {
    if (tex === undefined || formulas.has(tex)) return undefined;
    const result = katexResult(tex);
    if ("refusal" in result) return result.refusal;
    formulas.set(tex, result);
    return undefined;
  };

  const accepted: Sample[] = [];
  for (const sample of await samples()) {
    const { name, kind, formula } = sample;
    const refusal = NOT_PROBED.get(name) ?? accepts(formula);
    if (refusal === undefined) {
      accepted.push(sample);
      continue;
    }
    results[kind].set(
      name,
      NOT_PROBED.has(name) ? refusal : `KaTeX refuses it: ${refusal}`,
    );
    if (!NOT_PROBED.has(name) && !FINAL_REFUSAL.test(refusal)) {
      problems.push(
        `KaTeX refuses ${formula} (${refusal}): give ${name} a formula in src/math/probe/formulas.ts`,
      );
    }
  }
  const failures = new Map(await printer.failures([...formulas.values()]));
  // The further formulas of what prints so far. KaTeX may refuse one; then no author can write it.
  const first = new Set(formulas.keys());
  for (const sample of accepted) {
    if (failures.has(sample.formula)) continue;
    for (const tex of [sample.without, sample.optional, sample.last]) {
      accepts(tex);
    }
  }
  for (const { tex, without } of SHAPES) {
    const refusal = accepts(tex) ?? accepts(without);
    if (refusal !== undefined) {
      problems.push(`KaTeX refuses the shape ${tex}: ${refusal}`);
    }
  }
  const further = await printer.failures(
    [...formulas.values()].filter(({ tex }) => !first.has(tex)),
  );
  for (const [tex, message] of further) failures.set(tex, message);
  const pages = await printer.pages(
    [...formulas.values()].filter(({ tex }) => !failures.has(tex)),
  );

  /** Why the formula `tex` with the command `name` does not print as KaTeX shows it, if it does not. */
  const problemOf = (name: string, tex: string): string | undefined => {
    const failure = failures.get(tex);
    if (failure !== undefined) return `does not print: ${failure}`;
    const text = pages.get(tex)?.text ?? "";
    const mathml = formulas.get(tex)?.mathml ?? "";
    const printed = characters(text);
    const shown = mathmlCharacters(mathml);
    const reviewed = REVIEWED.get(name);
    if (reviewed !== undefined && printed === characters(`ab${reviewed}`)) {
      return undefined;
    }
    if (printed !== shown) {
      return `prints other characters: ${printed}, not ${shown}`;
    }
    return printsTextAsMath(mathml, text)
      ? "misprints: sets its text as math"
      : undefined;
  };
  for (const { name, kind, formula, without, optional, last } of accepted) {
    const misprint = MISPRINTS.get(name);
    const problem =
      problemOf(name, formula) ??
      (misprint === undefined ? undefined : `misprints: ${misprint}`) ??
      (isIgnored(formulas, pages, formula, without)
        ? "is ignored: the formula prints the same without it"
        : undefined);
    // An extra formula that KaTeX refuses cannot be written, so it need not print.
    const isWritable = (tex: string | undefined): tex is string =>
      tex !== undefined && formulas.has(tex);
    results[kind].set(
      name,
      problem ??
        (isWritable(last) && failures.has(last)
          ? PRINTS_BEFORE
          : isWritable(optional) && problemOf(name, optional) !== undefined
            ? PRINTS_PLAIN
            : PRINTS),
    );
  }

  for (const { tex, prints, without } of SHAPES) {
    const printed =
      !failures.has(tex) &&
      !(without !== undefined && isIgnored(formulas, pages, tex, without));
    if (printed !== prints) {
      problems.push(
        `${tex} ${printed ? "prints" : "does not print"}: its rule in src/math/mitex.ts no longer holds`,
      );
    }
  }
  const sorted = (of: ReadonlyMap<string, string>) =>
    Object.fromEntries([...of].sort(([a], [b]) => (a < b ? -1 : 1)));
  return {
    support: {
      versions: versionsInUse(),
      commands: sorted(results.commands),
      environments: sorted(results.environments),
    },
    problems,
  };
}

/** Whether `formula` is drawn as it is `without` its command, although KaTeX renders the two differently. */
function isIgnored(
  formulas: ReadonlyMap<string, { readonly mathml: string }>,
  pages: ReadonlyMap<string, Page>,
  formula: string,
  without: string,
): boolean {
  const plain = pages.get(without);
  return (
    plain !== undefined &&
    formulas.get(without)?.mathml !== formulas.get(formula)?.mathml &&
    plain.drawing === pages.get(formula)?.drawing
  );
}

/** The versions in use: the installed KaTeX, the vendored mitex as its manifest names it, and the pinned Typst. */
export function versionsInUse(): Record<string, string> {
  const manifest = readFileSync(
    path.join(vendoredDir(MITEX), "typst.toml"),
    "utf8",
  );
  return {
    katex: katex.version,
    mitex: /^version = "(.+)"$/m.exec(manifest)?.[1] ?? "unknown",
    typst: readToolchain(toolPaths.toolchain).version,
  };
}

/** One line for each version in use that the support list was not `recorded` with. */
export function versionDrift(
  recorded: Support["versions"],
  inUse: Readonly<Record<string, string>>,
): string[] {
  return Object.entries(inUse)
    .filter(([name, version]) => recorded[name] !== version)
    .map(
      ([name, version]) =>
        `${name} is ${version}, but src/math/support.json was probed with ${recorded[name] ?? "none"}`,
    );
}

/** Fails when the versions in `support.json` are not the ones in use. @returns the process exit code */
function check(): number {
  const drift = versionDrift(SUPPORT.versions, versionsInUse());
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
