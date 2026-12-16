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
 * - `math/unsupported`: a command or an environment mitex does not know or converts wrongly (`UNSUPPORTED`,
 *   `UNSUPPORTED_ENVIRONMENTS`), and an argument mitex reads as plain characters but finds another shape in: a
 *   length in a unit Typst does not read (`LENGTH`), a `\mathscr` of more than letters (`SCRIPT_LETTERS`), an
 *   `array` without a column `l`, `c` or `r` (`ARRAY_COLUMN`).
 * - `math/style`: a command that sets a colour or a font size (`STYLE_COMMANDS`). Content never sets style (spec:
 *   _Rules of the arc_); KaTeX strict accepts these and mitex prints them, white text included.
 *
 * The lists were found by rendering every command and environment KaTeX 0.19.1 defines through mitex 0.2.8 and
 * Typst 0.15.1 (verified): what passed KaTeX strict but made Typst fail or warn, or printed its arguments as letters,
 * is listed, and so is an argument shape that made a command fail in Typst. Commands that only exist in text mode
 * need no entry: `math/text` refuses every command there.
 */
import type { SourceText } from "../text/source.ts";
import { fail } from "../text/syntax.ts";
import { controlWords, textArguments } from "./latex.ts";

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

/**
 * Commands KaTeX strict accepts and mitex 0.2.8 does not set (verified): unknown to mitex, failing or warning in
 * Typst, or printing their argument as letters. A name maps to a hint where LaTeX has a supported alternative.
 */
const UNSUPPORTED: ReadonlyMap<string, string | undefined> = new Map([
  ...[
    "Bbbk",
    "DOTSB",
    "DOTSI",
    "DOTSX",
    "Overrightarrow",
    "TextOrMath",
    "above",
    "allowbreak",
    "angl",
    "angln",
    "char",
    "clap",
    "dblcolon",
    "dotsx",
    "enskip",
    "errmessage",
    "genfrac",
    "gvertneqq",
    "href",
    "includegraphics",
    "llap",
    "lmoustache",
    "lvertneqq",
    "mapsfrom",
    "mathchoice",
    "mathllap",
    "mathreflectbox",
    "mathrlap",
    "mathsfit",
    "message",
    "nshortmid",
    "nshortparallel",
    "ordinarycolon",
    "phase",
    "reflectbox",
    "rlap",
    "rule",
    "shortmid",
    "show",
    "sixptsize",
    "smallfrown",
    "tag",
    "underleftarrow",
    "underleftrightarrow",
    "underlinesegment",
    "underrightarrow",
    "url",
    "utilde",
    "varinjlim",
    "varliminf",
    "varlimsup",
    "varprojlim",
    "varvdots",
    "vcenter",
    "verb",
    "xleftequilibrium",
    "xrightequilibrium",
    "xrightleftarrows",
  ].map((name): [string, string | undefined] => [name, undefined]),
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
]);

/** Environments KaTeX strict accepts and mitex 0.2.8 does not set (verified). */
const UNSUPPORTED_ENVIRONMENTS: ReadonlySet<string> = new Set([
  "CD",
  "alignat",
  "alignat*",
  "darray",
  "dcases",
  "drcases",
  "Vmatrix",
  "matrix*",
  "pmatrix*",
  "bmatrix*",
  "Bmatrix*",
  "vmatrix*",
  "Vmatrix*",
]);

/**
 * Font and style switches and infix fractions, which mitex sets only with something after them in their group:
 * `x \bf`, `\frac{\displaystyle}{2}` and `{a \over}` fail in Typst (verified).
 */
const NEEDS_FOLLOWER: ReadonlySet<string> = new Set([
  "bf",
  "it",
  "rm",
  "sf",
  "tt",
  "cal",
  "displaystyle",
  "textstyle",
  "scriptstyle",
  "scriptscriptstyle",
  "over",
  "atop",
  "choose",
  "brace",
  "brack",
]);

/** The end of a group, a cell or a row, which leaves a switch or a fraction before it with nothing to act on. */
const GROUP_END = /^\s*(?:$|\}|&|\\\\|\\end(?![A-Za-z])|\\right(?![A-Za-z]))/;

/** Commands whose first argument is a length, which mitex hands to Typst to read. */
const LENGTH_COMMANDS: ReadonlySet<string> = new Set(["hspace", "raisebox"]);

/** A length Typst reads as mitex passes it on: a decimal number and pt, mm, cm, in or em (not ex, bp, mu, …). */
const LENGTH = /^\s*-?(?:\d+(?:\.\d*)?|\.\d+)\s*(?:pt|mm|cm|in|em)\s*$/;

/**
 * The argument of `\mathscr`, which mitex splits into characters: letters and spaces in braces, or one letter. A
 * command, a script or nothing there (`\mathscr{\alpha}`, `\mathscr{A_1}`, `\mathscr{}`) failed inside mitex
 * (verified).
 */
const SCRIPT_LETTERS = /^\s*(?:\{(?=[^{}]*[A-Za-z])[A-Za-z ]*\}|[A-Za-z])/;

/** A column of an `array` preamble; mitex aligns by the first one and fails without any (`{|}`, `{::}`, verified). */
const ARRAY_COLUMN = /[lcr]/;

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

const UNSUPPORTED_HINT = String.raw`Formulas are printed with mitex, which sets most of LaTeX but not this. Write the formula with other commands; the reference examples show what prints.`;

/**
 * Fails at the first command, environment or argument of `tex` that mitex cannot set (`math/unsupported`) or that
 * sets style (`math/style`).
 */
export function lintMitex(tex: SourceText): void {
  for (const { name, index } of controlWords(tex.text)) {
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
    if (UNSUPPORTED.has(name)) {
      fail(
        "math/unsupported",
        tex.origin(index),
        `\\${name} is not supported by the print renderer`,
        UNSUPPORTED.get(name) ?? UNSUPPORTED_HINT,
      );
    }
    if (name === "begin") lintEnvironment(tex, index, after);
    if (NEEDS_FOLLOWER.has(name) && GROUP_END.test(tex.text.slice(after))) {
      fail(
        "math/unsupported",
        tex.origin(index),
        `\\${name} with nothing after it in its group: the print renderer cannot set it`,
        String.raw`Put what the command applies to after it, as in {\bf x} or {a \over b}, or leave the command out.`,
      );
    }
    if (LENGTH_COMMANDS.has(name)) lintLength(tex, name, index, after);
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
  if (environment !== undefined && UNSUPPORTED_ENVIRONMENTS.has(environment)) {
    fail(
      "math/unsupported",
      tex.origin(index),
      `the environment ${environment} is not supported by the print renderer`,
      String.raw`Use matrix, pmatrix, bmatrix, Bmatrix, vmatrix, cases, rcases, array, aligned or gathered.`,
    );
  }
  if (environment === "array" && !ARRAY_COLUMN.test(columns ?? "")) {
    fail(
      "math/unsupported",
      tex.origin(index),
      "an array without a column l, c or r is not supported by the print renderer",
      String.raw`Name the array's columns with l, c and r, and lines between them with | or :, as \begin{array}{c|c}.`,
    );
  }
}

/** Fails unless the command `name` at `index` is followed by a braced length that Typst reads. */
function lintLength(
  tex: SourceText,
  name: string,
  index: number,
  after: number,
): void {
  const argument = /^\s*(?<star>\*?)\s*\{(?<length>[^{}]*)\}/.exec(
    tex.text.slice(after),
  );
  const { star, length } = argument?.groups ?? {};
  if (length === undefined || star !== "" || !LENGTH.test(length)) {
    fail(
      "math/unsupported",
      tex.origin(index),
      length === undefined || star !== ""
        ? `\\${name} is supported only with its length in braces, as \\${name}{2mm}`
        : `"${length.trim()}" in \\${name}: the print renderer reads lengths in pt, mm, cm, in or em only`,
      String.raw`Write the length as a number with pt, mm, cm, in or em, such as \hspace{1em} or \raisebox{0.5em}{…}.`,
    );
  }
}
