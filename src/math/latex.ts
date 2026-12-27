/**
 * What Sheetsmith knows about the LaTeX of a formula (spec: _Math_, E-06): the one shared macro, and how to find a
 * command in a formula without being fooled by an escaped backslash.
 *
 * Formulas stay LaTeX in the IR, so print (mitex) and a later web view (KaTeX) read the same strings. Both renderers
 * and the lint therefore define the same macros, from `SHARED_MACROS`: the KaTeX lint passes them as its `macros`,
 * and the build stages them for the Typst package as `\newcommand` lines (`newcommands`).
 */

/**
 * The shared macros, in KaTeX's form (name → body, `#1` for the argument). `\unit{m/s}` keeps a number and its
 * unit together with a thin space and sets the unit upright; `\unit{\sqrt{m}}` works with this definition (spec,
 * verified).
 */
export const SHARED_MACROS: Readonly<Record<string, string>> = {
  "\\unit": "\\,\\mathrm{#1}",
};

/**
 * What the Typst package binds to a resolved gap's macros (spec: _Gaps_, "Resolution"). `\gapslot{n}` and
 * `\gapanswer{…}` are no LaTeX an author may write - KaTeX does not know them, so the lint refuses them as unknown
 * commands - and only the renderer defines them. mitex 0.2.8 cannot be given a command of its own: its command table
 * is compiled into its WebAssembly module, and it refuses an unknown command (verified). So each macro is defined
 * through a carrier, a command that mitex converts into a call of a Typst function by name, which the package binds
 * to its own drawing when it evaluates mitex's output (`typst/src/math.typ`):
 *
 * - `\gapslot{n}` is `\includegraphics{sheetsmith-gapslot-n}`, which mitex writes as `#image("sheetsmith-gapslot-n")`:
 *   a string argument, so the number arrives as written;
 * - `\gapanswer{…}` is `\tag{…}`, which mitex writes as `mitexlabel(…)`, its argument still math, so the answer keeps
 *   its size in an exponent or a fraction.
 *
 * Both carriers are refused to authors by the lint: the probe never lists them as printing (`probe/run.ts`), and
 * `\label`, the other command mitex writes as `mitexlabel`, is unknown to KaTeX. So only these macros reach the bound
 * functions. The bindings are staged beside the macros (`math.json`), from this one source.
 */
export const GAP_CARRIERS = {
  slot: { function: "image", prefix: "sheetsmith-gapslot-" },
  answer: { function: "mitexlabel" },
} as const;

/** The macros of a resolved formula's gaps, defined through their carriers (`GAP_CARRIERS`). */
export const GAP_MACROS: Readonly<Record<string, string>> = {
  "\\gapslot": `\\includegraphics{${GAP_CARRIERS.slot.prefix}#1}`,
  "\\gapanswer": "\\tag{#1}",
};

/** The macros the renderer defines before every formula: the shared ones and those of the gaps. */
export const RENDER_MACROS: Readonly<Record<string, string>> = {
  ...SHARED_MACROS,
  ...GAP_MACROS,
};

/** Macros as LaTeX definitions, as mitex reads them before a formula: by default those of `RENDER_MACROS`. */
export function newcommands(
  macros: Readonly<Record<string, string>> = RENDER_MACROS,
): string {
  return Object.entries(macros)
    .map(([name, body]) => {
      const args = Math.max(
        0,
        ...[...body.matchAll(/#(\d)/g)].map((match) => Number(match[1])),
      );
      return `\\newcommand{${name}}${args > 0 ? `[${args}]` : ""}{${body}}`;
    })
    .join("");
}

/**
 * A pattern for the control word `\name` in LaTeX, with `rest` (a regular expression source) after it. Its first
 * alternative consumes every control symbol (`\\`, `\{`, `\,`, …) as a whole, so the `\num` in `\\num` (a line
 * break, then the letters "num") is not matched; such a match has no `name` group and is to be left as it is.
 */
export function controlWord(name: string, rest = ""): RegExp {
  return new RegExp(
    String.raw`\\[^A-Za-z]|(?<name>\\${name}(?![A-Za-z]))${rest}`,
    "g",
  );
}

/**
 * Every command of a formula, by its name without the backslash, with its index: control words (`frac`), read as
 * KaTeX reads them, with `@` as a letter, and control symbols (`,` for `\,`; a space for a backslash before any
 * whitespace).
 */
export function commands(
  tex: string,
): { readonly name: string; readonly index: number }[] {
  return Array.from(tex.matchAll(/\\([A-Za-z@]+|[^])/gu), (match) => ({
    name: (match[1] ?? "").replace(/^\s$/, " "),
    index: match.index,
  }));
}

/**
 * The commands whose argument mitex sets as text, not math: it passes the argument to Typst as markup (`\text{…}`
 * becomes `#textmath[…]`, verified with mitex 0.2.8), so what an author writes there is read as Typst. `src/math/`
 * therefore leaves such an argument alone when it normalises and holds it to plain text (`mitex.ts`).
 */
export const TEXT_COMMANDS: ReadonlySet<string> = new Set([
  "text",
  "textrm",
  "textbf",
  "textit",
  "textsf",
  "texttt",
  "textup",
  "textnormal",
  "textmd",
  "emph",
]);

/** A text-mode command of a formula and its argument. */
export interface TextArgument {
  readonly command: string;
  /** Where the command's backslash is. */
  readonly index: number;
  /**
   * The argument between its braces, `[start, end)`; `end` is the closing brace, or the end of the formula when the
   * brace is not closed. Undefined when the command is not followed by a brace.
   */
  readonly range: { readonly start: number; readonly end: number } | undefined;
}

/** Every text-mode command of `tex` (`TEXT_COMMANDS`) with the range of its braced argument. */
export function textArguments(tex: string): TextArgument[] {
  return commands(tex).flatMap(({ name, index }): TextArgument[] => {
    if (!TEXT_COMMANDS.has(name)) return [];
    let open = index + 1 + name.length;
    while (/\s/.test(tex[open] ?? "")) open++;
    if (tex[open] !== "{") return [{ command: name, index, range: undefined }];
    let depth = 0;
    let at = open;
    for (; at < tex.length; at++) {
      const char = tex[at];
      if (char === "\\") at++;
      else if (char === "{") depth++;
      else if (char === "}" && --depth === 0) break;
    }
    return [{ command: name, index, range: { start: open + 1, end: at } }];
  });
}

/** Whether the index `at` of `tex` lies in the argument of a text-mode command. */
export function inTextArgument(
  args: readonly TextArgument[],
): (at: number) => boolean {
  return (at) =>
    args.some(
      ({ range }) => range !== undefined && at >= range.start && at < range.end,
    );
}
