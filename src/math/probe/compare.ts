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
  ["⏠", "\u0311"],
  ["⏡", "\u032E"],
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

/**
 * Whether `printed` sets as math what KaTeX's MathML sets as text, as mitex does with the text of `\fbox`: Typst writes
 * an italic letter of math as a character of its own (𝑝).
 */
export function printsTextAsMath(mathml: string, printed: string): boolean {
  const texts = mathml.matchAll(
    /<mtext(?! mathvariant="italic")[^>]*>([a-z]+)<\/mtext>/g,
  );
  return Array.from(texts, ([, text = ""]) =>
    text.replace(/./g, (letter) =>
      String.fromCodePoint(0x1d44e + letter.charCodeAt(0) - 0x61),
    ),
  ).some((italic) => printed.includes(italic));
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

/** Commands that print the characters KaTeX shows and still not what was written, found by looking at the page. */
export const MISPRINTS: ReadonlyMap<string, string> = new Map([
  ["\\atop", "sets its two parts side by side"],
]);
