/**
 * Finds the style declarations of an SVG file that the sentinel rules read (spec: _Figures_): colours and font
 * families, wherever SVG lets a file set them - as a presentation attribute (`fill="#ff00f1"`), in a `style` attribute
 * (`style="fill: #ff00f1"`) and in a `<style>` element (`.axis { stroke: #ff00f4 }`); and the resources it refers to
 * (`href`, `url(…)`), which a figure must not take from another file (`references.ts`).
 *
 * It reads the file as text and keeps every offset, so a finding points at its character in the file, and a
 * replacement (`sentinels.ts`) changes nothing but the value it replaces: the renderer reads the SVG as text, replaces
 * the sentinels and passes the bytes to Typst (spec: _Figures_). It is no XML parser: comments, processing
 * instructions, the doctype and CDATA outside a `<style>` element are skipped, start tags are read attribute by
 * attribute, and nothing else of the file matters to these rules. Hand-written figures and the SVG that plotting
 * libraries write are both of this shape.
 */

/** The properties whose value is a colour (SVG 1.1 and 2: painting, gradients, filters). */
export const PAINT_PROPERTIES: ReadonlySet<string> = new Set([
  "fill",
  "stroke",
  "stop-color",
  "flood-color",
  "lighting-color",
  "color",
]);

/** The properties whose value names font families: `font-family`, and the shorthand `font`, which ends with them. */
export const FONT_PROPERTIES: ReadonlySet<string> = new Set([
  "font-family",
  "font",
]);

const TRACKED = new Set([...PAINT_PROPERTIES, ...FONT_PROPERTIES]);

/** One declaration of a tracked property. */
export interface Declaration {
  /** The property, in lower case: `fill`, `font-family`, … */
  readonly property: string;
  /** The value as written, untrimmed. */
  readonly value: string;
  /** The offset of the value's first character in the file. */
  readonly offset: number;
  /**
   * The quote that delimits the attribute the declaration stands in (a presentation attribute, or a `style`
   * attribute), or none in a `<style>` element. A replacement must not use it inside the value.
   */
  readonly delimiter: '"' | "'" | undefined;
}

/** A reference: an `href`, or a `url(…)` in an attribute or a style sheet. */
export interface Reference {
  /**
   * Where it stands: a whole `href`, that of a link (`<a>`), which loads nothing, or a `url(…)`, whose target is read
   * up to its first space or `&`.
   */
  readonly kind: "href" | "link" | "url";
  /** What it refers to, as written: `#grad`, `data:image/png;base64,…`, `photo.png`. */
  readonly target: string;
  /** The offset of the target's first character in the file. */
  readonly offset: number;
}

/**
 * A start tag: its local name, where its name ends (where an attribute can be added), its declarations and the
 * resources it refers to.
 */
export interface Element {
  readonly name: string;
  readonly nameEnd: number;
  readonly declarations: readonly Declaration[];
  readonly references: readonly Reference[];
}

/** Every start tag of `svg` in file order, with the tracked declarations it holds or, for `<style>`, its rules hold. */
export function elementsOf(svg: string): Element[] {
  const elements: Element[] = [];
  let at = svg.indexOf("<");
  while (at !== -1) {
    const skipped = skip(svg, at);
    if (skipped !== undefined) {
      at = svg.indexOf("<", skipped);
      continue;
    }
    const tag = startTag(svg, at);
    if (tag === undefined) {
      at = svg.indexOf("<", at + 1);
      continue;
    }
    let { end } = tag;
    const declarations = [...tag.declarations];
    const references = [...tag.references];
    if (tag.name === "style" && !tag.selfClosing) {
      const contentEnd = styleEnd(svg, end);
      declarations.push(...styleSheet(svg, end, contentEnd));
      references.push(...urls(svg.slice(end, contentEnd), end));
      end = contentEnd;
    }
    elements.push({
      name: tag.name,
      nameEnd: tag.nameEnd,
      declarations,
      references,
    });
    at = svg.indexOf("<", end);
  }
  return elements;
}

/** Every tracked declaration of `svg`, in file order. */
export const declarationsOf = (svg: string): Declaration[] =>
  elementsOf(svg).flatMap((element) => element.declarations);

/** Where the content of a `<style>` element ends: at the first end tag outside comments and CDATA. */
function styleEnd(svg: string, from: number): number {
  let at = svg.indexOf("<", from);
  while (at !== -1 && !svg.startsWith("</", at)) {
    at = svg.indexOf("<", skip(svg, at) ?? at + 1);
  }
  return at === -1 ? svg.length : at;
}

/** The end of a comment, processing instruction, doctype, CDATA section or end tag at `at`; nothing for a start tag. */
function skip(svg: string, at: number): number | undefined {
  const until = (marker: string, from: number): number => {
    const found = svg.indexOf(marker, from);
    return found === -1 ? svg.length : found + marker.length;
  };
  if (svg.startsWith("<!--", at)) return until("-->", at + 4);
  if (svg.startsWith("<![CDATA[", at)) return until("]]>", at + 9);
  if (svg.startsWith("<?", at)) return until("?>", at + 2);
  if (/^<!DOCTYPE\b/i.test(svg.slice(at, at + 10))) {
    // An internal subset in brackets may hold `>`: the doctype ends at the first `>` after it.
    const bracket = svg.indexOf("[", at);
    const close = svg.indexOf(">", at);
    if (bracket !== -1 && (close === -1 || bracket < close)) {
      return until(">", until("]", bracket));
    }
  }
  if (svg.startsWith("<!", at) || svg.startsWith("</", at)) {
    return until(">", at + 2);
  }
  return undefined;
}

// A name ends at a delimiter, since XML allows most characters beyond ASCII in it. XML's whitespace is these four
// characters; `\s` also matches some that a name may hold.
const NAME = /[A-Za-z_:\u0080-\uffff][^ \t\r\n/>=<"']*/y;
const ATTRIBUTE =
  /[ \t\r\n]+([^ \t\r\n=/>]+)[ \t\r\n]*=[ \t\r\n]*(?:"([^"]*)"|'([^']*)')/y;
const TAG_END = /\s*(\/?)>/y;

/** The start tag at `at` with its tracked attributes, or nothing when none begins there. */
function startTag(
  svg: string,
  at: number,
):
  | {
      name: string;
      nameEnd: number;
      end: number;
      selfClosing: boolean;
      declarations: Declaration[];
      references: Reference[];
    }
  | undefined {
  NAME.lastIndex = at + 1;
  const name = NAME.exec(svg);
  if (name === null) return undefined;
  const element = localName(name[0]);
  const declarations: Declaration[] = [];
  const references: Reference[] = [];
  let index = NAME.lastIndex;
  for (;;) {
    ATTRIBUTE.lastIndex = index;
    const attribute = ATTRIBUTE.exec(svg);
    if (attribute === null) break;
    index = ATTRIBUTE.lastIndex;
    const [whole, key = "", doubled, single] = attribute;
    const value = doubled ?? single ?? "";
    const delimiter = doubled === undefined ? "'" : '"';
    // The value ends one character before the attribute does: its closing quote.
    const offset = attribute.index + whole.length - 1 - value.length;
    const property = localName(key);
    if (property === "href") {
      const kind = element === "a" ? "link" : "href";
      references.push({ kind, target: value, offset });
    } else {
      references.push(...urls(value, offset));
    }
    if (property === "style") {
      declarations.push(...declarationList(value, offset, delimiter));
    } else if (TRACKED.has(property)) {
      declarations.push({ property, value, offset, delimiter });
    }
  }
  TAG_END.lastIndex = index;
  const end = TAG_END.exec(svg);
  return {
    name: element,
    nameEnd: NAME.lastIndex,
    end: end === null ? index : TAG_END.lastIndex,
    selfClosing: end?.[1] === "/",
    declarations,
    references,
  };
}

/** The targets of the `url(…)` in `text`, which starts at `offset` in the file; quotes around a target are left out. */
function urls(text: string, offset: number): Reference[] {
  return [...text.matchAll(URL_TARGET)].map((match) => {
    const target = match[1] ?? "";
    return {
      kind: "url",
      target,
      offset: offset + match.index + match[0].length - target.length,
    };
  });
}

/** A name without its namespace prefix, in lower case: `svg:style` is `style`. */
const localName = (name: string): string =>
  (name.split(":").at(-1) ?? name).toLowerCase();

/**
 * The declarations of the rules of a `<style>` element whose content lies between `start` and `end`: the content of
 * each innermost `{ … }`, so selectors and at-rules are never read as declarations. A CDATA section's markers and CSS
 * comments are blanked first, which keeps every offset.
 */
function styleSheet(svg: string, start: number, end: number): Declaration[] {
  const css = blankComments(
    svg
      .slice(start, end)
      .replace(/<!\[CDATA\[|\]\]>/g, (marker) => " ".repeat(marker.length)),
  );
  return [...css.matchAll(/\{([^{}]*)\}/g)].flatMap((rule) =>
    declarationList(rule[1] ?? "", start + rule.index + 1, undefined),
  );
}

/** `/* … *\/` replaced by spaces of the same length. */
const blankComments = (css: string): string =>
  css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (comment) =>
    " ".repeat(comment.length),
  );

/**
 * The tracked declarations of a CSS declaration list (`fill: #ff00f1; stroke: none`) that starts at `offset` in the
 * file. A `;` inside quotes or of a reference (`&quot;`) does not end a declaration.
 */
function declarationList(
  list: string,
  offset: number,
  delimiter: Declaration["delimiter"],
): Declaration[] {
  const text = blankComments(list);
  const found: Declaration[] = [];
  let start = 0;
  for (const end of [...separators(text, ";"), text.length]) {
    const entry = text.slice(start, end);
    const colon = entry.indexOf(":");
    if (colon !== -1) {
      const property = entry.slice(0, colon).trim().toLowerCase();
      if (TRACKED.has(property)) {
        found.push({
          property,
          value: entry.slice(colon + 1),
          offset: offset + start + colon + 1,
          delimiter,
        });
      }
    }
    start = end + 1;
  }
  return found;
}

/**
 * The quotes of CSS as an XML attribute or text may write them: as they are, or as a character reference - an XML
 * serialiser writes `&quot;` for a double quote inside a double-quoted attribute.
 */
const QUOTES: Readonly<Record<string, '"' | "'">> = {
  '"': '"',
  "'": "'",
  "&quot;": '"',
  "&#34;": '"',
  "&#x22;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&#x27;": "'",
};

/** A quote of `QUOTES` at the start or the end of a string, as a regular expression source. */
export const QUOTE_PATTERN = Object.keys(QUOTES).join("|");

/** A `url(…)` and its target, after an optional quote. */
const URL_TARGET = new RegExp(
  `url\\(\\s*(?:${QUOTE_PATTERN})?([^'")&\\s]*)`,
  "gi",
);

/** An entity or character reference, which is one token: its `;` ends no declaration. */
const REFERENCE = /&(?:#\d+|#x[0-9a-f]+|[a-z_][\w.-]*);/iy;

/**
 * The indices of `separator` in `text` outside single and double quotes, either written as they are or as references.
 */
export function separators(text: string, separator: string): number[] {
  const found: number[] = [];
  let quote: string | undefined;
  for (let index = 0; index < text.length;) {
    REFERENCE.lastIndex = index;
    const reference = text[index] === "&" ? REFERENCE.exec(text) : null;
    const token = reference?.[0] ?? text[index] ?? "";
    const quoteChar = QUOTES[token.toLowerCase()];
    if (quoteChar !== undefined) {
      if (quote === undefined) quote = quoteChar;
      else if (quote === quoteChar) quote = undefined;
    } else if (quote === undefined && token === separator) found.push(index);
    index += token.length;
  }
  return found;
}
