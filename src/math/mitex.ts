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
 * - `math/unsupported`: a command, an environment or a delimiter that the probe did not find to print. The allowlist
 *   is generated (`support.ts`, `just math-support`), so it holds for the KaTeX, mitex, Typst and math font in use,
 *   and it also says which commands need something after them or take no optional argument. The shapes of other
 *   arguments are rules here, since a list of names cannot hold them: a length in a unit Typst does not read
 *   (`LENGTH`), a `\mathscr` of more than letters (`SCRIPT_LETTERS`), the columns of an `array` (`ARRAY_COLUMNS`). The
 *   probe checks an example on each side of these rules, so it fails when one no longer holds.
 * - `math/style`: a command that sets a colour or a font size (`STYLE_COMMANDS`). Content never sets style (spec:
 *   _Rules of the arc_); KaTeX strict accepts these and mitex prints them, white text included.
 *
 * Commands that only exist in text mode need no rule: `math/text` refuses every command there.
 */
import type { SourceText } from "../text/source.ts";
import { fail } from "../text/syntax.ts";
import { commands, textArguments } from "./latex.ts";
import {
  CLOSING,
  isPrinted,
  PRINTS,
  PRINTS_BEFORE,
  PRINTS_CLOSED,
  PRINTS_PLAIN,
  SUPPORT,
  type Support,
} from "./support.ts";

/** A character the argument of a text-mode command may hold: plain text that Typst markup reads as itself. */
const TEXT_CHARACTER = /[\p{L}\p{M}\p{N} .,;:!?()'/+=-]/u;

/**
 * A markup marker at the start of a text argument, followed by a space or nothing: a heading (`= `, `== `),
 * a list item (`- `) or a numbered item (`+ `, `1. `). Elsewhere these characters are text (`\text{-1}` prints "−1", verified).
 */
const TEXT_MARKER = /^(?<lead> *)(?<marker>[-+]|=+|\d+\.)(?: |$)/;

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
  ["Join", String.raw`Use \bowtie for a bow tie symbol.`],
  ["vDash", String.raw`For semantic entailment, write \models.`],
  [
    "nvDash",
    String.raw`Write the negation in words, as in A \text{ does not entail } B.`,
  ],
  ["dashleftarrow", String.raw`For a solid arrow, write \leftarrow.`],
  ["dashrightarrow", String.raw`For a solid arrow, write \rightarrow.`],
  ...["argmax", "argmin"].map((name): [string, string] => [
    name,
    String.raw`Write \operatorname*{arg\,max} or \operatorname*{arg\,min}.`,
  ]),
  ["atop", String.raw`Write \substack{a \\ b}.`],
  ["Box", String.raw`Write \square.`],
  ["bold", String.raw`Write \mathbf{…}, or \boldsymbol{…} for bold italic.`],
  ["cr", String.raw`End the row with \\.`],
  ["emph", String.raw`Write \textit{…}.`],
  ["frak", String.raw`Write \mathfrak{…}.`],
  ["gtrapprox", String.raw`The theme's math font lacks it. Write \gtrsim.`],
  ["lessapprox", String.raw`The theme's math font lacks it. Write \lesssim.`],
  ...["mathsf", "sf"].map((name): [string, string] => [
    name,
    String.raw`Write letters and words with \textsf{…}.`,
  ]),
  ...["mathstrut", "vphantom"].map((name): [string, string] => [
    name,
    String.raw`Set the size of brackets with \bigl( … \bigr), \Bigl( … \Bigr) and so on.`,
  ]),
  ["mathclap", String.raw`Write its content without \mathclap.`],
  ["overgroup", String.raw`Write \widehat{…} or \overbrace{…}.`],
  ["undergroup", String.raw`Write \underbrace{…} or \underline{…}.`],
  ["underbar", String.raw`Write \underline{…}.`],
  ["xcancel", String.raw`Write \cancel{…}, which draws one stroke.`],
  ...["fbox", "hbox", "raisebox"].map((name): [string, string] => [
    name,
    String.raw`Write words with \text{…}, and a frame around math with \boxed{…}.`,
  ]),
  ...["xhookleftarrow", "xhookrightarrow"].map((name): [string, string] => [
    name,
    `Write \\overset{…}{\\${name.slice(1)}}.`,
  ]),
  [
    "hline",
    String.raw`Leave the line out: the print shows no lines in an array. For written addition, underline the row above: \underline{+\;45}.`,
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
const LENGTH = /^\s*-?(?:\d+(?:\.\d+)?|\.\d+)\s*(?:pt|mm|cm|in|em)\s*$/;

/**
 * The argument of `\mathscr`, which mitex splits into characters: letters and spaces in braces, or one letter. A
 * command, a script or nothing there (`\mathscr{\alpha}`, `\mathscr{A_1}`, `\mathscr{}`) failed inside mitex
 * (verified).
 */
const SCRIPT_LETTERS = /^\s*(?:\{(?=[^{}]*[A-Za-z])[A-Za-z ]*\}|[A-Za-z])/;

/**
 * The columns of an `array`, all with one letter: mitex aligns every column by the first one and fails without any. It
 * leaves out the lines that `|` and `:` ask for between them (verified).
 */
const ARRAY_COLUMNS = /^\s*(?<column>[lcr])(?:\s*\k<column>)*\s*$/;

/** The commands before a delimiter, by the part of the support list that holds for it. */
const DELIMITER_USES: ReadonlyMap<string, keyof Support["delimiters"]> =
  new Map([
    ...["left", "middle", "right"].map(
      (name) => [name, name] as [string, "left" | "middle" | "right"],
    ),
    ...["big", "Big", "bigg", "Bigg"].flatMap((size) =>
      ["", "l", "m", "r"].map((side): [string, "sized"] => [
        size + side,
        "sized",
      ]),
    ),
  ]);

/** The delimiter after its command, as KaTeX reads it: after a sizing command also in braces, as in `\Big{(}`. */
const DELIMITER = /^[\s{]*(?<delimiter>\\(?:[A-Za-z]+|[^])|[^])/u;

/** What to write instead of the refused `delimiter` after `\command`. */
function delimiterHint(command: string, delimiter: string): string {
  if (delimiter === ".") return `Leave \\${command}. out: it shows nothing.`;
  if (/^\\[lr]vert$/.test(delimiter)) {
    return String.raw`Write \left|x\right|, or \middle| for a bar in between.`;
  }
  if (/^(?:<|⟨|\\lt)$/.test(delimiter)) return `Write \\${command}\\langle.`;
  if (/^(?:>|\\gt)$/.test(delimiter)) return `Write \\${command}\\rangle.`;
  if (/^(?:\/|\\backslash)$/.test(delimiter)) {
    return `The sign does not grow here. Write \\Big${delimiter} or \\middle${delimiter}, which do.`;
  }
  if (/arr(?:ow)?$/i.test(delimiter)) {
    return `Arrows print in one size only. Write ${delimiter} without \\${command}.`;
  }
  return String.raw`Write \left and \right with brackets that belong together, such as \left\lfloor … \right\rfloor or \left\lceil … \right\rceil. Of the other delimiters ( [ \{ \langle | and \| with their closing forms print in every size.`;
}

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

const GLYPH_HINT = String.raw`The theme's math font lacks this symbol. Write the formula with a similar one, or name the relation in words with \text{…}.`;

/** What the probe records when the font lacks a symbol. */
const NO_GLYPH = "could not be displayed with font";

/**
 * Fails at the first command, environment, delimiter or argument of `tex` that is not known to print
 * (`math/unsupported`) or that sets style (`math/style`).
 */
export function lintMitex(tex: SourceText): void {
  const all = commands(tex.text);
  for (const [at, { name, index }] of all.entries()) {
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
        HINTS.get(name) ??
          (result?.includes(NO_GLYPH) === true ? GLYPH_HINT : UNSUPPORTED_HINT),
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
        name.startsWith("x")
          ? `Write what goes below with \\underset: \\underset{…}{\\${name}{…}}.`
          : "Leave the argument in brackets out.",
      );
    }
    const use = DELIMITER_USES.get(name);
    if (use !== undefined) lintDelimiter(tex, all.slice(at), use);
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

/**
 * Fails unless the delimiter after the first of `from`, the commands from there on, prints in its `use`. An opening
 * bracket that Typst wants closed prints only between `\left` and a `\right` that closes it.
 */
function lintDelimiter(
  tex: SourceText,
  from: ReturnType<typeof commands>,
  use: keyof Support["delimiters"],
): void {
  const delimiterOf = ({ name, index }: (typeof from)[number]) =>
    DELIMITER.exec(tex.text.slice(index + 1 + name.length))?.groups
      ?.delimiter ?? "";
  const [command] = from;
  if (command === undefined) return;
  const delimiter = delimiterOf(command);
  const result = SUPPORT.delimiters[use][delimiter];
  if (result === PRINTS) return;
  if (result === PRINTS_CLOSED) {
    let depth = 0;
    const right = from.find(({ name }) => {
      if (name === "left") depth++;
      return name === "right" && --depth === 0;
    });
    if (right !== undefined && CLOSING.has(delimiterOf(right))) return;
  }
  fail(
    "math/unsupported",
    tex.origin(command.index),
    `\\${command.name}${delimiter} is not supported by the print renderer${result === PRINTS_CLOSED ? String.raw` without a bracket after \right that closes it` : ""}`,
    delimiterHint(command.name, delimiter),
  );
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
      environment === "Vmatrix"
        ? String.raw`For double bars, write \left\|\begin{matrix} a & b \\ c & d \end{matrix}\right\|.`
        : isPrinted(SUPPORT.environments[`${environment ?? ""}*`])
          ? `Write ${environment ?? ""}*: the print has no equation numbers.`
          : String.raw`Use matrix, pmatrix, bmatrix, Bmatrix, vmatrix, cases, rcases, array, aligned or gathered.`,
    );
  }
  if (environment === "array" && !ARRAY_COLUMNS.test(columns ?? "")) {
    fail(
      "math/unsupported",
      tex.origin(index),
      "an array is supported by the print renderer only with the same column letter throughout and no lines",
      /[|:]/.test(columns ?? "")
        ? String.raw`Write {cc} without the line, or set the line between two arrays: \left(\begin{array}{cc}1 & 2\\\end{array}\middle|\begin{array}{c}3\end{array}\right).`
        : String.raw`Write l, c or r once for each column, as in {cc}. For columns aligned differently, set an equation system with \begin{aligned}2x&+&3y&=&5\\…\end{aligned}, and other columns as arrays next to each other: \begin{array}{l}…\end{array}\quad\begin{array}{r}…\end{array}.`,
    );
  }
  if (environment === "array" && needsRowBreak(tex.text.slice(after))) {
    fail(
      "math/unsupported",
      tex.origin(index),
      "the print renderer would stack the cells of this single array row",
      String.raw`End the row with \\ before \end{array}, as in \begin{array}{cc}1 & 2\\\end{array}.`,
    );
  }
}

/** mitex stacks a single row of cells unless it has a row break. Ignore separators in groups and nested arrays. */
function needsRowBreak(body: string): boolean {
  let depth = 0;
  let cells = false;
  for (const [token] of body.matchAll(/\\(?:[A-Za-z@]+|[^])|[{}&]/gu)) {
    if (token === "\\end" && depth === 0) return cells;
    if (token === "{" || token === "\\begin") depth++;
    else if (token === "}" || token === "\\end") depth--;
    else if (depth === 0 && token === "\\\\") return false;
    else if (depth === 0 && token === "&") cells = true;
  }
  return false;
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
        : String.raw`"${length.trim()}" in \hspace: expected a number followed by pt, mm, cm, in or em`,
      String.raw`Use a digit after a decimal point or omit the point, as in \hspace{2.5mm} or \hspace{2mm}.`,
    );
  }
}
