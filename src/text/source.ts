/**
 * A piece of a text value that remembers where each of its characters came from. The text grammar hands a formula's
 * LaTeX on as such a piece, so that what is done to it afterwards - folding its line breaks, trimming it, replacing
 * `µ` by `\mu ` or resolving `\num{…}` (`src/math/`) - keeps every error in the formula at its character in the
 * value, which `src/schema/validate.ts` (`locateInValue`) maps to the author's file. A KaTeX error at position 7 of
 * a normalised formula is thus reported at the line and column the author typed it.
 */
export class SourceText {
  /** The text itself. */
  readonly text: string;
  /** The offset in the value of each character of `text`. */
  private readonly origins: readonly number[];
  /** The offset in the value just after the piece: where an error "at the end" lies. */
  private readonly end: number;

  private constructor(text: string, origins: readonly number[], end: number) {
    this.text = text;
    this.origins = origins;
    this.end = end;
  }

  /** `value.slice(start, end)`, each character at its own offset. */
  static of(value: string, start: number, end: number): SourceText {
    return new SourceText(
      value.slice(start, end),
      Array.from({ length: end - start }, (_, index) => start + index),
      end,
    );
  }

  /** The offset in the value of the character at `index` of `text`; from the end of `text` on, the piece's end. */
  origin(index: number): number {
    return this.origins[index] ?? this.end;
  }

  /**
   * Replaces every match of the global `pattern` by what `replace` returns for it. The characters of a replacement
   * come from where its match starts; the rest keep their origins.
   */
  replace(
    pattern: RegExp,
    replace: (match: RegExpExecArray) => string,
  ): SourceText {
    if (!pattern.global)
      throw new Error("SourceText.replace needs a /g pattern");
    let text = "";
    const origins: number[] = [];
    let last = 0;
    for (const match of this.text.matchAll(pattern)) {
      text += this.text.slice(last, match.index);
      origins.push(...this.origins.slice(last, match.index));
      const replacement = replace(match);
      const origin = this.origin(match.index);
      text += replacement;
      // One origin per UTF-16 code unit, as `text` is indexed.
      origins.push(...Array.from({ length: replacement.length }, () => origin));
      last = match.index + match[0].length;
    }
    text += this.text.slice(last);
    origins.push(...this.origins.slice(last));
    return new SourceText(text, origins, this.end);
  }

  /** Without leading and trailing whitespace; the end moves to just after the last character kept. */
  trim(): SourceText {
    const start = this.text.length - this.text.trimStart().length;
    const length = this.text.trim().length;
    const origins = this.origins.slice(start, start + length);
    const last = origins.at(-1);
    return new SourceText(
      this.text.slice(start, start + length),
      origins,
      last === undefined ? this.origin(start) : last + 1,
    );
  }
}
