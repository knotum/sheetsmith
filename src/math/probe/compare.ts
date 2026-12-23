/**
 * How the probe (`run.ts`) tells that a formula prints what was written: the characters on its page are those KaTeX
 * shows for it, in any order. Two renderers that share no code rarely make the same mistake.
 */

/** Characters that KaTeX and mitex write differently for one symbol, and the common form both are compared in. */
const SAME: ReadonlyMap<string, string> = new Map([
  // Bars, the bullet, the dot, the prime.
  ["∣", "|"],
  ["∥", "‖"],
  ["∙", "•"],
  ["⋅", "·"],
  ["′", "'"],
  // Greek capitals, which KaTeX writes as the Latin letters they look like.
  ...Array.from("ΑΒΕΖΗΙΚΜΝΟΡΤΧ", (greek, index): [string, string] => [
    greek,
    "ABEZHIKMNOPTX".charAt(index),
  ]),
  // Accents, which Typst writes as combining characters.
  ["ˊ", "\u0301"],
  ["ˋ", "\u0300"],
  ["ˉ", "\u0304"],
  ["ˇ", "\u030C"],
  ["^", "\u0302"],
  ["~", "\u0303"],
  ["→", "\u20D7"],
  ["←", "\u20D6"],
  ["↔", "\u20E1"],
  ["↼", "\u20D0"],
  ["⇀", "\u20D1"],
  ["\u20DB", "..."],
  ["\u20DC", "...."],
  // The overline, which Typst draws as a line.
  ["\u0305", ""],
  // Composed colons.
  ["∷", "::"],
  ["≔", ":="],
  ["≕", "=:"],
]);

/** Space, invisible operators and variation selectors. */
const NOT_COMPARED = /[\s\u200B-\u200F\u2060-\u2064]|\p{Variation_Selector}/gu;

/** The characters of `text` that are compared, sorted. */
export const characters = (text: string): string =>
  Array.from(text.normalize("NFKD").replace(NOT_COMPARED, ""))
    .flatMap((character) => Array.from(SAME.get(character) ?? character))
    .sort()
    .join("");

/** The characters KaTeX's MathML shows: the content of a phantom is not shown, and a root sign is an element. */
export const mathmlCharacters = (mathml: string): string =>
  characters(
    mathml
      .replace(/<mphantom>[^]*?<\/mphantom>/g, "")
      .replace(/<(?:msqrt|mroot)>/g, "√")
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&amp;/g, "&"),
  );

/** The alphabets of Unicode's mathematical letters, in their order from U+1D400, 52 letters each. */
const ALPHABETS = [
  "bold",
  "italic",
  "bold italic",
  "script",
  "bold script",
  "fraktur",
  "double-struck",
  "bold fraktur",
  "sans-serif",
  "bold sans-serif",
  "italic sans-serif",
  "bold italic sans-serif",
  "monospace",
];

/** The style KaTeX's HTML gives a letter by its class; a letter without one of these is upright. */
const HTML_STYLES: readonly (readonly [RegExp, string])[] = [
  [/\b(?:mathnormal|mathit|textit)\b/, "italic"],
  [/\b(?:mathbf|textbf)\b/, "bold"],
  [/\bboldsymbol\b/, "bold italic"],
  [/\b(?:mathsf|textsf)\b/, "sans-serif"],
  [/\b(?:mathtt|texttt)\b/, "monospace"],
  [/\b(?:mathcal|mathscr)\b/, "script"],
  [/\bmathfrak\b/, "fraktur"],
  [/\b(?:mathbb|amsrm)\b/, "double-struck"],
];

/**
 * Why the letters of `printed` have another style than in KaTeX's HTML, if they do: Typst writes a styled letter as a
 * character of its own (𝑝). Symbols that look like letters (ℓ, ℝ) have no style, nor do Greek capitals, which KaTeX
 * writes as Latin ones.
 */
export function styleProblem(
  html: string,
  printed: string,
): string | undefined {
  const letter = (of: string, style: string) => `${of} (${style})`;
  const shown = Array.from(
    html.matchAll(/<span([^>]*)>([^<]+)/g),
    ([, attributes = "", text = ""]) => {
      const style =
        HTML_STYLES.find(([pattern]) => pattern.test(attributes))?.[1] ??
        "upright";
      return Array.from(text.replace(/&[^;]+;/g, ""))
        .filter((character) => /[A-Za-z]/.test(character))
        .map((character) => letter(character, style));
    },
  ).flat();
  const set = Array.from(printed).flatMap((character) => {
    const plain = character.normalize("NFKD");
    const at = (character.codePointAt(0) ?? 0) - 0x1d400;
    const style =
      character === plain ? "upright" : ALPHABETS[Math.floor(at / 52)];
    return /^[A-Za-z]$/.test(plain) && style !== undefined
      ? [letter(plain, style)]
      : [];
  });
  const wrong = set.find((one) => !shown.includes(one));
  const missing = shown.find((one) => !set.includes(one));
  return wrong === undefined || missing === undefined
    ? undefined
    : `sets ${wrong}, not ${missing}`;
}

/**
 * Commands that print another character than KaTeX, looked at by hand: it is the same symbol in another drawing. Each
 * holds for the character given here only, so a mitex that changes it needs another look.
 */
export const REVIEWED: ReadonlyMap<string, string> = new Map([
  ["\\Diamond", "◇"],
  ["\\amalg", "∐"],
  ["\\blacksquare", "∎"],
  ["\\diamonds", "◇"],
  ["\\diamondsuit", "◇"],
  ["\\lhd", "◁"],
  ["\\models", "⊧"],
  ["\\ncong", "≇"],
  // Struck through with a line, which is no character.
  ["\\ngeqq", "≧"],
  ["\\nleqq", "≦"],
  ["\\nleqslant", "⩽"],
  ["\\perp", "⟂"],
  ["\\preccurlyeq", "⪯"],
  ["\\rhd", "▷"],
  ["\\succcurlyeq", "⪰"],
  ["\\triangledown", "▿"],
  ["\\vartriangle", "▵"],
  // The logos in capitals of one size.
  ["\\KaTeX", "KATEX"],
  ["\\LaTeX", "LATEX"],
  ["\\TeX", "TEX"],
]);

/** Commands whose letters have another style than KaTeX's, looked at by hand: `\pmb` is bold by a shadow there. */
export const REVIEWED_STYLES: ReadonlySet<string> = new Set(["\\pmb"]);

/**
 * Commands that print alike although KaTeX tells them apart, looked at by hand: the difference is spacing, a size or
 * the drawing of one symbol, not what a reader understands. The probe stops at any other pair, since one of the two
 * has lost something no character shows (`\xcancel` its second stroke).
 */
export const ALIKE: readonly (readonly string[])[] = [
  // One symbol, which KaTeX spaces or draws in several ways.
  ["\\preceq", "\\preccurlyeq"],
  ["\\succeq", "\\succcurlyeq"],
  ["\\cdotp", "\\cdot", "\\sdot"],
  ["\\&", "\\And"],
  ["\\Diamond", "\\diamonds", "\\diamondsuit"],
  ["\\dag", "\\dagger"],
  ["\\ddag", "\\ddagger", "\\Dagger"],
  ["\\amalg", "\\coprod"],
  ["\\Longleftarrow", "\\impliedby"],
  ["\\Longrightarrow", "\\implies"],
  ["\\Longleftrightarrow", "\\iff"],
  ["\\prime", "\\rq"],
  ["\\triangle", "\\bigtriangleup"],
  ["\\colon", "\\vcentcolon", "\\ratio"],
  ["\\cdots", "\\dotsb", "\\dotsm", "\\dotsi"],
  ["\\ ", "\\;", "\\thickspace"],
  ["\\stackrel", "\\overset"],
  ["\\pmb", "\\boldsymbol", "\\bm"],
  ...["big", "Big", "bigg", "Bigg"].map((size) =>
    ["", "l", "m", "r"].map((side) => `\\${size}${side}`),
  ),
  // The print stretches both, and over one letter KaTeX's differ little.
  ["\\check", "\\widecheck"],
  ["\\hat", "\\widehat"],
  ["\\tilde", "\\widetilde"],
  ["\\vec", "\\overrightarrow"],
  // Of one size in a line of text; smallmatrix is meant for that, and in display math it prints as large as matrix.
  ["\\tfrac", "\\over"],
  ["\\tbinom", "\\choose"],
  ["matrix", "smallmatrix"],
];

/**
 * What prints wrongly in a way only a look at the page tells, or a pair that prints alike (`ALIKE`), of which this one
 * is wrong.
 */
export const MISPRINTS: ReadonlyMap<string, string> = new Map([
  ["\\atop", "sets its two parts side by side"],
  ["\\mathclap", "breaks its argument into lines and does not centre it"],
  ["\\xcancel", "draws one stroke, like \\cancel"],
  ["align", "leaves out the numbers, like align*"],
  ["equation", "leaves out the number, like equation*"],
  ["gather", "leaves out the numbers, like gather*"],
]);
