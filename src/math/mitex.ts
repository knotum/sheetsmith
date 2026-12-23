/**
 * What the print renderer cannot set although KaTeX strict accepts it (spec: _Math_, E-05, E-06). Formulas print
 * through mitex 0.2.8, which turns LaTeX into Typst; a formula that passes the KaTeX lint (`lint.ts`) can still fail
 * there, print something else, or reach Typst as markup. Each of these fails here, at its character in the author's
 * file, instead of as a Typst error inside Sheetsmith's package:
 *
 * - `math/text`: the argument of a text-mode command (`\text{…}`, `TEXT_COMMANDS`) is plain text. mitex hands it to
 *   Typst as markup (`#textmath[…]`), so `= x` there printed a heading, `- x` and `+ x` list items, `<x>` a label,
 *   and its escapes printed their names (`\&` "amp", `\,` "thin", `\ldots` "dots.h"). E-05 allows no raw Typst, so
 *   the argument may hold letters, digits, spaces and the punctuation in `TEXT_CHARACTER`, and must not start with a
 *   markup marker (`TEXT_MARKER`).
 * - `math/unsupported`: a command or an environment that is not verified to print. The allowlist is generated
 *   (`support.ts`, `just math-support`), so it holds for the KaTeX, mitex and Typst in use, and it also says which
 *   commands need something after them or take no optional argument. The shapes of other arguments are rules here,
 *   since a list of names cannot hold them: a length in a unit Typst does not read (`LENGTH`), a `\mathscr` of more
 *   than letters (`SCRIPT_LETTERS`), the columns of an `array` (`ARRAY_COLUMNS`). The probe checks an example on
 *   each side of these rules, so it fails when one no longer holds.
 * - `math/style`: a command that sets a colour or a font size (`STYLE_COMMANDS`). Content never sets style (spec:
 *   _Rules of the arc_); KaTeX strict accepts these and mitex prints them, white text included.
 *
 * Commands that only exist in text mode need no rule: `math/text` refuses every command there.
 */
import type { SourceText } from "../text/source.ts";
import { fail } from "../text/syntax.ts";
import { commands, textArguments } from "./latex.ts";
import { isPrinted, PRINTS_BEFORE, PRINTS_PLAIN, SUPPORT } from "./support.ts";

/** A character the argument of a text-mode command may hold: plain text that Typst markup reads as itself. */
const TEXT_CHARACTER = /[\p{L}\p{M}\p{N} .,;:!?()'/+=-]/u;

/**
 * A markup marker at the start of a text argument, followed by a space or nothing: a heading (`= `), a list item
 * (`- `), a numbered item (`+ `). Elsewhere these characters are text (`\text{-1}` prints "−1", verified).
 */
const TEXT_MARKER = /^(?<lead> *)(?<marker>[-+=])(?: |$)/;

/** µ and μ: letters, but KaTeX strict rejects them in text, and in math they become `\mu` (`normalise.ts`). */
const MICRO = /[µμ]/;

const TEXT_HINT = String.raw`Text in a formula is printed as it is written, so \text{…} holds plain words only: letters, digits, spaces and . , ; : ! ? ( ) ' / + - =, and no command, brace, < or >. Write the math outside it, as in \text{if } x > 0 or 5\unit{µm}, and start the text with a word.`;

/** Fails with `math/text` when the argument of a text-mode command in `tex` holds more than plain text. */
export function lintTextArguments(tex: SourceText): void {
  for (const { command, index, range } of textArguments(tex.text)) {
    if (range === undefined) {
      fail(
        "math/text",
        tex.origin(index),
        `\\${command} without its text in braces`,
        TEXT_HINT,
      );
    }
    const text = tex.text.slice(range.start, range.end);
    const { lead, marker } = TEXT_MARKER.exec(text)?.groups ?? {};
    if (lead !== undefined && marker !== undefined) {
      fail(
        "math/text",
        tex.origin(range.start + lead.length),
        `\\${command}{…} starts with "${marker}", which the print renderer would read as a heading or a list item`,
        TEXT_HINT,
      );
    }
    let at = 0;
    for (const char of text) {
      const micro = MICRO.test(char);
      if (micro || !TEXT_CHARACTER.test(char)) {
        const what =
          char === "\\"
            ? `the command ${commandAt(text, at)}`
            : `"${char}"${micro ? " (micro)" : ""}`;
        fail(
          "math/text",
          tex.origin(range.start + at),
          `${what} inside \\${command}{…}: text in a formula is printed as written`,
          micro
            ? String.raw`Write a unit with µ in math, as 5\unit{µm}: in a formula, µ is the math letter \mu.`
            : TEXT_HINT,
        );
      }
      at += char.length;
    }
  }
}

/** The command that starts at `at` of `text`: `\num`, or a control symbol such as `\&`. */
function commandAt(text: string, at: number): string {
  return /^\\(?:[A-Za-z]+|.)/s.exec(text.slice(at))?.[0] ?? "\\";
}

/** Hints for refused commands where LaTeX has another way that prints. */
const HINTS: ReadonlyMap<string, string> = new Map([
  [
    "not",
    String.raw`Write the negated symbol itself: \neq, \notin, \nleq, \ngeq, \nparallel.`,
  ],
  ...["kern", "mkern", "hskip", "mskip"].map((name): [string, string] => [
    name,
    String.raw`Space with \, \: \; \quad \qquad or \hspace{…} in pt, mm, cm, in or em.`,
  ]),
  ...["Join", "vDash", "nvDash", "dashleftarrow", "dashrightarrow"].map(
    (name): [string, string] => [
      name,
      String.raw`Use a neighbouring symbol, such as \bowtie, \models or \dashv.`,
    ],
  ),
  ...["argmax", "argmin"].map((name): [string, string] => [
    name,
    String.raw`Write \operatorname*{arg\,max} or \operatorname*{arg\,min}.`,
  ]),
  ["atop", String.raw`Write \substack{a \\ b}.`],
  ["Box", String.raw`Write \square.`],
  ...["fbox", "hbox", "raisebox"].map((name): [string, string] => [
    name,
    String.raw`Write words with \text{…}, and a frame around math with \boxed{…}.`,
  ]),
  [
    "hline",
    String.raw`Leave the line out: the print shows no lines in an array.`,
  ],
]);

/** The end of a group, a cell or a row, which leaves a switch or a fraction before it with nothing to act on. */
const GROUP_END = /^\s*(?:$|\}|&|\\\\|\\end(?![A-Za-z])|\\right(?![A-Za-z]))/;

/**
 * A command and the bracket that opens its optional argument. KaTeX skips spaces after a control word only, so in
 * `x \\ [a, b]` the bracket is text.
 */
const OPTIONAL_ARGUMENT = /^\\(?:[A-Za-z]+\s*|[^A-Za-z])\[/;

/** The length of `\hspace`, as mitex passes it on to Typst: a decimal number and pt, mm, cm, in or em (not ex, bp, mu, …). */
const LENGTH = /^\s*-?(?:\d+(?:\.\d*)?|\.\d+)\s*(?:pt|mm|cm|in|em)\s*$/;

/**
 * The argument of `\mathscr`, which mitex splits into characters: letters and spaces in braces, or one letter. A
 * command, a script or nothing there (`\mathscr{\alpha}`, `\mathscr{A_1}`, `\mathscr{}`) failed inside mitex
 * (verified).
 */
const SCRIPT_LETTERS = /^\s*(?:\{(?=[^{}]*[A-Za-z])[A-Za-z ]*\}|[A-Za-z])/;

/**
 * The columns of an `array`: mitex aligns by the first one and fails without any. It leaves out the lines that `|` and
 * `:` ask for between them (verified).
 */
const ARRAY_COLUMNS = /^[\slcr]*[lcr][\slcr]*$/;

/** KaTeX's colour macros (`\blue{…}`, `\redA{…}`, …), in all their shades. */
const KATEX_COLOURS = [
  ...[
    "blue",
    "gold",
    "gray",
    "green",
    "maroon",
    "mint",
    "purple",
    "red",
    "teal",
  ].flatMap((colour) =>
    [
      "",
      "A",
      "B",
      "C",
      "D",
      "E",
      ...(colour === "gray" ? ["F", "G", "H", "I"] : []),
    ].map((shade) => colour + shade),
  ),
  "kaBlue",
  "kaGreen",
  "orange",
  "pink",
];

/**
 * Commands that set a colour or a font size, by what they set. KaTeX strict accepts them all; mitex prints `\color`,
 * `\textcolor` and `\colorbox` in their colour (white text included, verified), does not know `\fcolorbox` or the
 * colour macros, and drops a size switch. The theme sets colours and sizes, so every sheet prints alike.
 */
const STYLE_COMMANDS: ReadonlyMap<string, string> = new Map([
  ...["color", "textcolor", "colorbox", "fcolorbox", ...KATEX_COLOURS].map(
    (name): [string, string] => [name, "a colour"],
  ),
  ...[
    "tiny",
    "scriptsize",
    "footnotesize",
    "small",
    "normalsize",
    "large",
    "Large",
    "LARGE",
    "huge",
    "Huge",
  ].map((name): [string, string] => [name, "a font size"]),
]);

const UNSUPPORTED_HINT = String.raw`Formulas are printed with mitex and the theme's math font, which set most of LaTeX but not this. Write the formula with other commands; the reference examples show what prints.`;

/**
 * Fails at the first command, environment or argument of `tex` that is not verified to print (`math/unsupported`) or
 * that sets style (`math/style`).
 */
export function lintMitex(tex: SourceText): void {
  for (const { name, index } of commands(tex.text)) {
    const after = index + 1 + name.length;
    const style = STYLE_COMMANDS.get(name);
    if (style !== undefined) {
      fail(
        "math/style",
        tex.origin(index),
        `\\${name} sets ${style} in a formula, which only the theme sets`,
        "Leave the command out: colours and font sizes come from the theme, so every sheet prints alike and no text is hidden in white.",
      );
    }
    const result = SUPPORT.commands[`\\${name}`];
    // A gap is no LaTeX: gaps.ts resolves it before the print.
    if (!isPrinted(result) && name !== "gap") {
      fail(
        "math/unsupported",
        tex.origin(index),
        `\\${name} is not supported by the print renderer`,
        HINTS.get(name) ?? UNSUPPORTED_HINT,
      );
    }
    if (name === "begin") lintEnvironment(tex, index, after);
    if (result === PRINTS_BEFORE && GROUP_END.test(tex.text.slice(after))) {
      fail(
        "math/unsupported",
        tex.origin(index),
        `\\${name} with nothing after it in its group: the print renderer cannot set it`,
        String.raw`Put what the command applies to after it, as in {\bf x} or {a \over b}, or leave the command out.`,
      );
    }
    if (
      result === PRINTS_PLAIN &&
      OPTIONAL_ARGUMENT.test(tex.text.slice(index))
    ) {
      fail(
        "math/unsupported",
        tex.origin(index),
        `\\${name} with an argument in [ ]: the print renderer would print the brackets`,
        "Leave the argument in brackets out.",
      );
    }
    if (name === "hspace") lintLength(tex, index, after);
    if (name === "mathscr" && !SCRIPT_LETTERS.test(tex.text.slice(after))) {
      fail(
        "math/unsupported",
        tex.origin(index),
        String.raw`\mathscr is supported only with letters, as \mathscr{F}`,
        String.raw`Write the script letters alone in braces, and anything else after them: \mathscr{F}_1.`,
      );
    }
  }
}

/** Fails unless the environment that `\begin` at `index` opens is one mitex sets, with columns if it is an array. */
function lintEnvironment(tex: SourceText, index: number, after: number): void {
  const { environment, columns } =
    /^\s*\{(?<environment>[^{}]*)\}(?:\s*\{(?<columns>[^{}]*)\})?/.exec(
      tex.text.slice(after),
    )?.groups ?? {};
  if (!isPrinted(SUPPORT.environments[environment ?? ""])) {
    fail(
      "math/unsupported",
      tex.origin(index),
      `the environment ${environment ?? ""} is not supported by the print renderer`,
      String.raw`Use matrix, pmatrix, bmatrix, Bmatrix, vmatrix, cases, rcases, array, aligned or gathered.`,
    );
  }
  if (environment === "array" && !ARRAY_COLUMNS.test(columns ?? "")) {
    fail(
      "math/unsupported",
      tex.origin(index),
      "an array with other columns than l, c and r is not supported by the print renderer",
      String.raw`Name the array's columns with l, c and r, as \begin{array}{cc}. The print shows no lines between them.`,
    );
  }
}

/** Fails unless the `\hspace` at `index` is followed by a braced length that Typst reads. */
function lintLength(tex: SourceText, index: number, after: number): void {
  const argument = /^\s*(?<star>\*?)\s*\{(?<length>[^{}]*)\}/.exec(
    tex.text.slice(after),
  );
  const { star, length } = argument?.groups ?? {};
  if (length === undefined || star !== "" || !LENGTH.test(length)) {
    fail(
      "math/unsupported",
      tex.origin(index),
      length === undefined || star !== ""
        ? String.raw`\hspace is supported only with its length in braces, as \hspace{2mm}`
        : String.raw`"${length.trim()}" in \hspace: the print renderer reads lengths in pt, mm, cm, in or em only`,
      String.raw`Write the length as a number with pt, mm, cm, in or em, such as \hspace{1em}.`,
    );
  }
}
