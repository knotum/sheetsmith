/**
 * Theme-neutral figures (E-11, spec: _Figures_). A figure's SVG names no colour and no font of its own: it writes
 * sentinel colours and font names, and the renderer puts the theme's tokens in their place when it stages the figure,
 * so swapping the theme restyles every figure without touching a file. This module holds the sentinel table, the
 * lint that holds a figure to it (`lint/sentinel`), and the substitution.
 *
 * - **Lint.** In a figure with `styled: true` (the default), every colour is a sentinel, `none` or `#ffffff` (also
 *   `inherit`, and a reference to a gradient or pattern, `url(#…)`, whose stops are linted themselves), and every
 *   font family is a sentinel. Sentinels match case-insensitively. A figure with `styled: false` keeps its own colours
 *   and fonts, unlinted.
 * - **Substitution.** In every figure, styled or not, each sentinel is replaced by its token's value; a font family is
 *   written as a quoted CSS string: unquoted, "Source Sans 3" is no family to CSS, and Typst would set the text in the
 *   font around the image instead, without a warning (verified with Typst 0.15.1).
 * - **Default family.** Text without any family is set in the font around the image as well: inside the package the
 *   body font, outside any `text` font not at all (verified with Typst 0.15.1). So that a staged figure names its font
 *   itself instead of depending on where Typst places it, the substitution gives the root `<svg>` element the theme's
 *   body family when the file has text and the root names none; any family written in the file still applies where it
 *   stands.
 * - **Default paint.** A shape or text without a fill is painted black by SVG, in every theme. The lint reads only
 *   what is written, so it cannot see such paint; instead the substitution gives the root `<svg>` element of a styled
 *   figure the theme's text colour as its fill when the root names none, which every unpainted shape and text
 *   inherits. A figure with `styled: false` keeps SVG's default. A gradient stop without a `stop-color` (black, not
 *   inherited) is not covered.
 *
 * What the renderer then checks against the theme's fonts is in `src/render/figures.ts`.
 */
import type { Finding } from "../errors.ts";
import type { Tokens } from "../theme/schema.ts";
import {
  declarationsOf,
  elementsOf,
  FONT_PROPERTIES,
  PAINT_PROPERTIES,
  QUOTE_PATTERN,
  separators,
  type Declaration,
} from "./scan.ts";

/** The colour sentinels and the tokens they stand for (spec: _Figures_), in lower case. */
export const COLOUR_SENTINELS: Readonly<
  Record<string, (tokens: Tokens) => string | undefined>
> = {
  "#ff00f1": (tokens) => tokens.color.text,
  "#ff00f2": (tokens) => tokens.color["figure-series"][0],
  "#ff00f3": (tokens) => tokens.color["figure-series"][1],
  "#ff00f5": (tokens) => tokens.color["figure-series"][2],
  "#ff00f4": (tokens) => tokens.figure.grid,
};

/** The font family sentinels and the tokens they stand for, in lower case. */
export const FONT_SENTINELS: Readonly<
  Record<string, (tokens: Tokens) => string>
> = {
  "ss-body": (tokens) => tokens.font.body,
  "ss-math": (tokens) => tokens.font.math,
};

/** Values every styled figure may use besides the sentinels: no paint, white, the parent's value. */
const ALLOWED_PAINT = new Set(["none", "#ffffff", "inherit"]);

const SENTINEL_HINT =
  "A figure takes its colours and fonts from the theme: write the sentinels instead - #ff00f1 for text, #ff00f2, #ff00f3 and #ff00f5 for series 1 to 3, #ff00f4 for the grid, none or #ffffff, and the font families SS-Body and SS-Math. A photo or a figure that must keep its own colours gets styled: false in the document.";

/**
 * The `lint/sentinel` findings of the SVG text `svg`, at their offsets in it. An entity a doctype declares is one too:
 * its replacement text can hold any markup (`<rect fill="red"/>`), which the lint does not read.
 */
export function sentinelFindings(svg: string): Finding[] {
  return [
    ...[...svg.matchAll(/<!ENTITY\b/g)].map(({ index }): Finding => ({
      code: "lint/sentinel",
      offset: index,
      message: "a styled figure declares an entity",
      hint: "An entity's text is markup the sentinel lint cannot check: write its content where it is used, and remove the doctype's declarations.",
    })),
    ...declarationsOf(svg).flatMap((declaration) =>
      PAINT_PROPERTIES.has(declaration.property)
        ? paintFinding(declaration)
        : familyFindings(declaration),
    ),
  ];
}

function paintFinding(declaration: Declaration): Finding[] {
  const { text, offset } = trimmed(declaration);
  const value = text.replace(/\s*!important$/i, "");
  // A paint server reference may name a fallback colour after it, which is held to the same rule.
  const fallback = /^url\([^)]*\)\s*(.*)$/is.exec(value);
  const colour = fallback === null ? value : (fallback[1] ?? "");
  const key = colour.toLowerCase();
  if (
    colour === "" ||
    ALLOWED_PAINT.has(key) ||
    Object.hasOwn(COLOUR_SENTINELS, key)
  ) {
    return [];
  }
  return [
    {
      code: "lint/sentinel",
      offset: offset + (value.length - colour.length),
      message: `the colour "${colour}" of ${declaration.property} is no sentinel`,
      hint: SENTINEL_HINT,
    },
  ];
}

function familyFindings(declaration: Declaration): Finding[] {
  return familiesOf(declaration).flatMap(({ name, offset }) =>
    Object.hasOwn(FONT_SENTINELS, name.toLowerCase())
      ? []
      : [
          {
            code: "lint/sentinel" as const,
            offset,
            message: `the font family "${name}" is no sentinel`,
            hint: SENTINEL_HINT,
          },
        ],
  );
}

/** A family of a declaration: its name without quotes, and the offset of its first character (its quote) in the file. */
export interface Family {
  readonly name: string;
  readonly offset: number;
}

/** The size in a `font` shorthand, a length or a keyword, with a line height after a slash and the space after it. */
const FONT_SIZE =
  /(?:^|\s)(?:\d*\.?\d+(?:[a-z]+|%)|(?:xx?-|xxx-)?(?:small|large)|medium|larger|smaller)(?:\/[^\s'"]+)?\s+/i;

/**
 * The font families a `font-family` or `font` declaration names, in order; none for `inherit`. In the shorthand
 * `font: 600 9px/1.2 'SS-Body'` or `font: italic large SS-Body`, the families follow the size, a length or a keyword
 * (and a line height after a slash).
 */
export function familiesOf(declaration: Declaration): Family[] {
  if (!FONT_PROPERTIES.has(declaration.property)) return [];
  const { text, offset } = trimmed(declaration);
  let list = text.replace(/\s*!important$/i, "");
  let start = 0;
  if (declaration.property === "font") {
    // Without a size, the value is read as families, which no sentinel matches: a strict reading of an odd value.
    const size = FONT_SIZE.exec(list);
    if (size !== null) {
      start = size.index + size[0].length;
      list = list.slice(start);
    }
  }
  if (list.trim().toLowerCase() === "inherit") return [];
  const families: Family[] = [];
  let from = 0;
  for (const end of [...separators(list, ","), list.length]) {
    const entry = list.slice(from, end);
    const lead = entry.length - entry.trimStart().length;
    const name = unquote(entry.trim());
    if (name !== "") {
      families.push({ name, offset: offset + start + from + lead });
    }
    from = end + 1;
  }
  return families;
}

const LEADING_QUOTE = new RegExp(`^(?:${QUOTE_PATTERN})`, "i");
const TRAILING_QUOTE = new RegExp(`(?:${QUOTE_PATTERN})$`, "i");

/** A family name without its quotes (CSS quotes, or the references of an XML attribute). */
const unquote = (entry: string): string =>
  entry.replace(LEADING_QUOTE, "").replace(TRAILING_QUOTE, "").trim();

/** A declaration's value without the whitespace around it, and the offset of its first character. */
function trimmed(declaration: Declaration): { text: string; offset: number } {
  const lead = declaration.value.length - declaration.value.trimStart().length;
  return {
    text: declaration.value.trim(),
    offset: declaration.offset + lead,
  };
}

/** The values a theme gives the sentinels. */
export interface SentinelValues {
  /** By colour sentinel, in lower case. */
  readonly colours: ReadonlyMap<string, string>;
  /** By font sentinel, in lower case. */
  readonly families: ReadonlyMap<string, string>;
}

/**
 * The values of the sentinels in the theme `tokens`.
 *
 * @throws {Error} for a token the schema should have required: a bug
 */
export function sentinelValues(tokens: Tokens): SentinelValues {
  const resolve = <T extends string | undefined>(
    table: Readonly<Record<string, (tokens: Tokens) => T>>,
  ) =>
    new Map(
      Object.entries(table).map(([sentinel, token]) => {
        const value = token(tokens);
        if (value === undefined) throw new Error(`no token for ${sentinel}`);
        return [sentinel, value];
      }),
    );
  return {
    colours: resolve(COLOUR_SENTINELS),
    families: resolve(FONT_SENTINELS),
  };
}

const COLOUR_SENTINEL = /#ff00f[1-5](?![0-9a-f])/gi;
const FONT_SENTINEL = /(?<![\w-])ss-(?:body|math)(?![\w-])/gi;

/**
 * `svg` with every sentinel in a declaration replaced by its value, and the root's defaults: the theme's body family
 * when the file has text and its root names no family, and, in a `styled` figure, the theme's text colour as the fill
 * when its root names none. Everything else is left byte for byte.
 */
export function substituteSentinels(
  svg: string,
  values: SentinelValues,
  styled: boolean,
): string {
  const edits: { start: number; end: number; text: string }[] = [];
  const elements = elementsOf(svg);
  for (const declaration of elements.flatMap(
    (element) => element.declarations,
  )) {
    const { value, offset, delimiter } = declaration;
    const font = FONT_PROPERTIES.has(declaration.property);
    if (!font && !PAINT_PROPERTIES.has(declaration.property)) continue;
    for (const match of value.matchAll(
      font ? FONT_SENTINEL : COLOUR_SENTINEL,
    )) {
      const sentinel = match[0].toLowerCase();
      const start = offset + match.index;
      const replacement = font
        ? familyText(
            values.families.get(sentinel) ?? match[0],
            isQuoted(value, match.index, match[0].length),
            delimiter,
          )
        : (values.colours.get(sentinel) ?? match[0]);
      edits.push({ start, end: start + match[0].length, text: replacement });
    }
  }
  const root = elements.find((element) => element.name === "svg");
  if (root !== undefined) {
    const names = (properties: (property: string) => boolean) =>
      root.declarations.some(({ property }) => properties(property));
    const body = values.families.get("ss-body");
    const text = values.colours.get("#ff00f1");
    const defaults = [
      body !== undefined &&
      !names((property) => FONT_PROPERTIES.has(property)) &&
      /<(?:\w+:)?text\b/i.test(svg)
        ? ` font-family="${familyText(body, false, '"')}"`
        : "",
      styled && text !== undefined && !names((property) => property === "fill")
        ? ` fill="${text}"`
        : "",
    ].join("");
    if (defaults !== "") {
      edits.push({ start: root.nameEnd, end: root.nameEnd, text: defaults });
    }
  }
  return edits
    .sort((a, b) => b.start - a.start)
    .reduce(
      (text, { start, end, text: replacement }) =>
        text.slice(0, start) + replacement + text.slice(end),
      svg,
    );
}

/** Whether the match at `index` of `length` in `value` stands between quotes already. */
function isQuoted(value: string, index: number, length: number): boolean {
  const before = value.slice(0, index);
  const after = value.slice(index + length);
  return TRAILING_QUOTE.test(before) && LEADING_QUOTE.test(after);
}

/**
 * A family name as it replaces a sentinel: as written between the quotes that are there already, else as a quoted
 * CSS string in the quote the attribute does not use. Characters XML would read are escaped.
 */
function familyText(
  name: string,
  quoted: boolean,
  delimiter: Declaration["delimiter"],
): string {
  const quote = delimiter === "'" ? '"' : "'";
  const css = quoted
    ? name
    : `${quote}${name.replaceAll("\\", "\\\\").replaceAll(quote, `\\${quote}`)}${quote}`;
  const xml = css.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  if (delimiter === '"') return xml.replaceAll('"', "&quot;");
  if (delimiter === "'") return xml.replaceAll("'", "&apos;");
  return xml;
}
