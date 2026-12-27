/**
 * Reads a PDF back with `unpdf` (pdf.js), for `sheetsmith inspect` (`cli/inspect.ts`) and the render tests
 * (`test/pdf.ts`), after the pattern of knotum Site's `packages/documents/src/pdf-reader.ts`. `unpdf` takes a while to
 * load, so a command imports this module only when it reads a PDF.
 *
 * The text is read as the PDF maps it, without pdf.js's Unicode normalisation (`disableNormalization`), which would
 * turn the micro sign µ into the Greek letter μ: the reader must see the characters the author typed.
 *
 * `pdfBytes` reads a PDF as bytes. Typst 0.15.1 writes the text of a page as glyph ids, which only the font's ToUnicode
 * map turns back into characters: that is what the text layer (pdf.js) reads, and no byte search can. Everything else
 * Typst writes as PDF strings - the outline (bookmarks of headings), the structure tree of the tagged PDF, alt text,
 * link targets, the document information - an ASCII string as a literal `(…)`, any other as UTF-16BE in hex `<FEFF…>`,
 * and the XMP metadata as UTF-8 (verified). Most of it lies in Flate-compressed streams, so the bytes are searched
 * after inflating every stream.
 */
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { getDocumentProxy } from "unpdf";

export interface TextItem {
  readonly str: string;
  readonly hasEOL: boolean;
  readonly transform: readonly number[];
}

/**
 * The text of every page of the PDF `file`, in order, keeping the runs whose baseline `keep` accepts; `keep` gets
 * the baseline and the page's bottom and top edge, in points.
 */
export async function pageTexts(
  file: string,
  keep: (baseline: number, bottom: number, top: number) => boolean,
): Promise<string[]> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const [, bottom, , top] = page.view as [number, number, number, number];
      const { items } = await page.getTextContent({
        disableNormalization: true,
      });
      pages.push(
        (items as TextItem[])
          .filter(({ transform }) => keep(transform[5] ?? 0, bottom, top))
          .map(({ str, hasEOL }) => (hasEOL ? `${str}\n` : str))
          .join(""),
      );
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** The whole text layer of each page of the PDF `file`, header and footer included. */
export const fullPages = (file: string): Promise<string[]> =>
  pageTexts(file, () => true);

/** A node of a page's structure tree as pdf.js reads it: an element, or the marked content that `id` names. */
interface StructNode {
  readonly id?: string;
  readonly alt?: string;
  readonly children?: readonly StructNode[];
}

/** The start or end of marked content, as pdf.js lists it between the texts; `id` is null without an MCID. */
interface MarkedContent {
  readonly type?: string;
  readonly id?: string | null;
  readonly tag?: string | null;
}

/**
 * The tagged content of each page of the PDF `file` in the order of its structure tree: the texts, and for an element
 * with alt text `[alt]`. Artifacts, such as headers and footers, are left out. A page without tags is "". It shows the
 * characters on the page, not a span's `ActualText`, and no roles, so a screen reader can say something else.
 */
export async function taggedPages(file: string): Promise<string[]> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { items } = await page.getTextContent({
        includeMarkedContent: true,
        disableNormalization: true,
      });
      const texts = new Map<string, string>();
      // The ids of the open marked content, innermost last; "" is content outside the structure tree.
      const open: string[] = [];
      for (const item of items as (Partial<TextItem> & MarkedContent)[]) {
        const current = open.at(-1) ?? "";
        if (item.str !== undefined) {
          texts.set(current, (texts.get(current) ?? "") + item.str);
        } else if (item.type === "endMarkedContent") open.pop();
        // A span without an id, such as one with ActualText, belongs to the content around it; an artifact does not.
        else open.push(item.id ?? (item.tag === "Artifact" ? "" : current));
      }
      const read = ({ id, alt, children = [] }: StructNode): string[] => {
        if (alt !== undefined) return [`[${alt}]`];
        return id === undefined
          ? children.flatMap(read)
          : [texts.get(id) ?? ""];
      };
      // pdf.js gives null for a page without a structure tree; its types leave that out.
      const tree = (await page.getStructTree()) as StructNode | null;
      pages.push(tree === null ? "" : read(tree).join(" "));
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** The bytes of the PDF `file` as Latin-1 text: the file itself, then every stream that inflates, inflated. */
export function pdfBytes(file: string): string {
  const pdf = readFileSync(file);
  const raw = pdf.toString("latin1");
  const parts = [raw];
  for (const match of raw.matchAll(/stream\r?\n/g)) {
    const start = match.index + match[0].length;
    const end = raw.indexOf("endstream", start);
    try {
      parts.push(inflateSync(pdf.subarray(start, end)).toString("latin1"));
    } catch {
      // Not Flate-compressed (or not a stream at all): its bytes are in the file as they are.
    }
  }
  return parts.join("\n");
}

/**
 * The text strings that `bytes` (from `pdfBytes`) holds under the dictionary key `key`, such as `Alt`, in file order.
 * pdf.js reads an element's `ActualText` only when it has no `Alt`, and drops deeply nested elements; this finds all.
 */
export function pdfStrings(bytes: string, key: string): string[] {
  const escapes: Record<string, string> = {
    ...{ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" },
    ...{ "\n": "", "\r": "", "\r\n": "" },
  };
  const texts: string[] = [];
  for (const match of bytes.matchAll(
    new RegExp(`/${key}\\s*(?:<([\\da-fA-F\\s]*)>|\\()`, "g"),
  )) {
    let raw = "";
    if (match[1] !== undefined) {
      raw = Buffer.from(match[1].replace(/\s/g, ""), "hex").toString("latin1");
    } else {
      // A literal string: balanced parentheses need no escape, so LaTeX such as f(g(x)) nests them.
      const token = /\\([0-7]{1,3}|\r\n|[^])|[^\\]/gy;
      token.lastIndex = match.index + match[0].length;
      let depth = 1;
      for (let part = token.exec(bytes); part; part = token.exec(bytes)) {
        const [char, escaped] = part;
        if (escaped !== undefined) {
          raw += /^[0-7]/.test(escaped)
            ? String.fromCharCode(parseInt(escaped, 8) & 0xff)
            : (escapes[escaped] ?? escaped);
          continue;
        }
        if (char === "(") depth++;
        else if (char === ")" && --depth === 0) break;
        raw += char;
      }
    }
    const content = Buffer.from(raw, "latin1");
    texts.push(
      raw.startsWith("\xfe\xff")
        ? new TextDecoder("utf-16be").decode(content)
        : raw.startsWith("\xef\xbb\xbf")
          ? new TextDecoder().decode(content)
          : raw,
    );
  }
  return texts;
}

/** The parts of pdf.js's untyped annotation data that the report names. */
interface AnnotationData {
  readonly subtype?: string;
  readonly url?: string;
  readonly unsafeUrl?: string;
  readonly action?: string;
  readonly dest?: unknown;
  readonly file?: { readonly filename?: string };
  readonly contentsObj?: { readonly str?: string };
  readonly fieldName?: string;
  readonly fieldValue?: unknown;
}
interface Bookmark {
  readonly title: string;
  readonly items: readonly Bookmark[];
}

/** What pdf.js reads of the document as a whole, and the annotations of every page. */
export async function documentParts(file: string) {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const { info, metadata } = await pdf.getMetadata();
    const { Custom, ...standard } = info as Record<string, unknown>;
    // pdf.js lists every flag and absent entry; only what the file sets is worth reading.
    const properties = Object.fromEntries(
      Object.entries(standard).filter(
        ([, value]) => value !== null && value !== false,
      ),
    );
    const customProperties = Object.fromEntries(
      (Custom as Map<string, unknown> | undefined) ?? [],
    );
    const titles = (items: readonly Bookmark[]): string[] =>
      items.flatMap(({ title, items }) => [title, ...titles(items)]);
    const outline = (await pdf.getOutline()) as Bookmark[] | null;
    const attachments = [...((await pdf.getAttachments())?.keys() ?? [])];
    const annotations = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      // "any" also lists annotations that are hidden on screen or in print.
      const found = (await (
        await pdf.getPage(page)
      ).getAnnotations({ intent: "any" })) as AnnotationData[];
      for (const item of found) {
        annotations.push({
          page,
          type: item.subtype ?? "unknown",
          target:
            item.unsafeUrl ??
            item.url ??
            item.action ??
            item.file?.filename ??
            (item.dest ? "a place in this document" : null),
          text: item.contentsObj?.str ?? "",
          field: item.fieldName ?? null,
          value: item.fieldValue ?? null,
        });
      }
    }
    return {
      properties,
      customProperties,
      hasXmp: (metadata as unknown) !== null,
      encrypted: "EncryptFilterName" in properties,
      bookmarks: titles(outline ?? []),
      annotations,
      attachments,
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
