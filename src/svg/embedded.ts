/**
 * The images an SVG embeds as `data:` URIs, without the private metadata of the JPEGs among them
 * (docs/specs/photos.md). Typst 0.15.1 writes such a JPEG into the PDF byte for byte in more cases than the URI admits
 * (verified): without a MIME type, percent-encoded instead of in base64, inside an SVG that is itself embedded, also a
 * compressed one, and through an entity. So an image is recognised by its bytes. A JPEG that can be read is replaced
 * by its cleaned form; where one could hide from this reading, the file is refused.
 *
 * Only an `href` is read: Typst draws no image of a `url(data:…)` (verified). A PNG is left alone, since Typst decodes
 * it and writes the pixels (verified).
 *
 * The scan (`scan.ts`) is no XML parser, so it is not trusted to find every image: a plain text search looks for each
 * `href="data:…"` as well, and one that the scan has not read refuses the file, even in a comment.
 */
import { isUtf8 } from "node:buffer";

import type { Finding } from "../errors.ts";
import { cleanJpeg, isJpeg } from "../image/jpeg.ts";
import { elementsOf, type Reference } from "./scan.ts";

/** An `href` whose image is replaced: its place in the file and the new URI. */
interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** The `lint/figure-file` findings of the SVG text `svg`: one per embedded image that cannot be cleaned. */
export const embeddedFindings = (svg: string): Finding[] => read(svg).findings;

/**
 * `svg` with every embedded JPEG cleaned; the rest is left byte for byte.
 *
 * @throws {Error} for an SVG with findings, which the check has refused: a bug
 */
export function cleanEmbedded(svg: string): string {
  const { edits, findings } = read(svg);
  if (findings[0] !== undefined) throw new Error(findings[0].message);
  let cleaned = "";
  let from = 0;
  for (const { start, end, text } of edits) {
    cleaned += svg.slice(from, start) + text;
    from = end;
  }
  return cleaned + svg.slice(from);
}

const EXPORT_HINT =
  "Export the photo again as a JPEG without metadata, or as a PNG, and embed that as a base64 data: URI.";

/** An entity of plain text, such as the namespaces some editors declare: it holds neither markup nor a reference. */
const PLAIN_ENTITY = /^<!ENTITY\s+[\w:.-]+\s+(?:"[^"<&%]*"|'[^'<&%]*')\s*>/;

/** How many SVGs may lie inside each other below the figure itself. */
const DEEPEST = 4;

/** Reads `svg`, which lies inside `depth` other SVGs. */
function read(svg: string, depth = 0): { edits: Edit[]; findings: Finding[] } {
  const edits: Edit[] = [];
  const findings: Finding[] = [];
  const refuse = (offset: number, message: string, hint: string) =>
    findings.push({ code: "lint/figure-file", offset, message, hint });

  for (const { index } of svg.matchAll(/<!ENTITY\b/g)) {
    if (PLAIN_ENTITY.test(svg.slice(index, index + 1000))) continue;
    refuse(
      index,
      "the figure declares an entity that could hide a photo's private metadata",
      "Write the entity's content where it is used, and remove the declaration.",
    );
  }
  const hrefs = elementsOf(svg)
    .flatMap((element) => element.references)
    .filter(({ kind }) => kind !== "url");
  for (const { kind, target, offset } of hrefs) {
    const uri = unescaped(target);
    if (kind === "link" || !mayBeData(uri)) continue;
    const [, type = "", data] = /^[^:]*:([^,]*),(.*)$/s.exec(uri) ?? [];
    const base64 = /;\s*base64\s*$/i.test(type);
    const bytes =
      data === undefined || uri.includes(UNKNOWN)
        ? undefined
        : decoded(data, base64);
    if (bytes === undefined) {
      refuse(
        offset,
        "the figure embeds an image whose data: URI cannot be read, so it cannot be checked for private metadata",
        EXPORT_HINT,
      );
    } else if (isJpeg(bytes)) {
      const cleaned = cleanJpeg(bytes);
      if (!cleaned.ok) {
        refuse(
          offset,
          `the figure embeds a JPEG that ${cleaned.reason}, so its private metadata cannot be removed`,
          EXPORT_HINT,
        );
      } else if (!cleaned.bytes.equals(bytes)) {
        const media = escaped(type) + (base64 ? "" : ";base64");
        edits.push({
          start: offset,
          end: offset + target.length,
          text: `data:${media},${cleaned.bytes.toString("base64")}`,
        });
      }
    } else if (hidesPhoto(bytes, depth + 1)) {
      refuse(
        offset,
        "the figure embeds an SVG that is compressed, nested too deeply or may hold a photo with private metadata",
        "Put the photo into the outer SVG instead of an SVG inside it, or use it as a figure of its own.",
      );
    }
  }
  for (const offset of missed(svg, hrefs)) {
    refuse(
      offset,
      "the figure holds a data: URI in a place that cannot be checked for private metadata",
      "Delete it if it is in a comment or another unused part. Otherwise save the figure again as a plain SVG.",
    );
  }
  return { edits, findings };
}

/** Where `svg` has the text of an `href` that may be a `data:` URI and is not among `hrefs`, which are in file order. */
function missed(svg: string, hrefs: readonly Reference[]): number[] {
  const found: number[] = [];
  let next = 0;
  for (const match of svg.matchAll(/href[ \t\r\n]*=[ \t\r\n]*(["'])/g)) {
    const start = match.index + match[0].length;
    let href = hrefs[next];
    while (href !== undefined && href.offset + href.target.length < start) {
      href = hrefs[++next];
    }
    // Read already: this `href`, or text inside its value, where XML allows no `<`.
    const known =
      href !== undefined &&
      href.offset <= start &&
      !svg.slice(href.offset, start).includes("<");
    if (known) continue;
    const end = svg.indexOf(match[1] ?? "", start);
    const value = svg.slice(start, end === -1 ? svg.length : end);
    if (mayBeData(unescaped(value))) found.push(start);
  }
  return found;
}

/**
 * Whether `bytes`, no JPEG, are compressed, or an SVG that would be changed or refused: a nested file is not edited.
 * Bytes that are not UTF-8, such as a PNG's, are no SVG to Typst either (verified).
 */
function hidesPhoto(bytes: Buffer, depth: number): boolean {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return true;
  if (!isUtf8(bytes)) return false;
  if (depth > DEEPEST) return true;
  const { edits, findings } = read(bytes.toString("utf8"), depth);
  return edits.length > 0 || findings.length > 0;
}

const ENTITIES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
]);

/** Stands for a reference that is not XML's own; no XML file may hold this character. */
const UNKNOWN = "\uffff";

/**
 * The address in the attribute value `text`. XML reads a line break or tab as a space, unless it is written as a
 * reference; a URL then ignores it, also within `data:` and `base64`.
 */
function unescaped(text: string): string {
  return text
    .replace(/[\t\r\n]/g, " ")
    .replace(/&([^;&]*);?/g, (_, name: string) => {
      const code = /^#(?:x[0-9a-f]+|\d+)$/i.test(name)
        ? Number(name.slice(1).replace(/^x/i, "0x"))
        : NaN;
      return code <= 0x10ffff
        ? String.fromCodePoint(code)
        : (ENTITIES.get(name) ?? UNKNOWN);
    })
    .replace(/[\t\r\n]/g, "");
}

/** Whether the address `uri` is a `data:` URI, or could be one, depending on an unknown reference. */
function mayBeData(uri: string): boolean {
  const [known = ""] = uri.split(UNKNOWN, 1);
  // A URL ignores spaces and control characters at its start.
  const start = known
    .replace(/^[^!-\uffff]+/, "")
    .slice(0, 5)
    .toLowerCase();
  return start === "data:" || (known !== uri && "data:".startsWith(start));
}

const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** The bytes of a URI's data, which is percent-encoded and, if the URI says so, base64; nothing if that is broken. */
function decoded(data: string, base64: boolean): Buffer | undefined {
  const bytes = Buffer.concat(
    data
      .split(/((?:%[0-9a-f]{2})+)/i)
      .map((part, index) =>
        index % 2 === 1
          ? Buffer.from(part.replaceAll("%", ""), "hex")
          : Buffer.from(part, "utf8"),
      ),
  );
  if (!base64) return bytes;
  const text = bytes.toString("latin1").replace(/\s/g, "");
  return /^[A-Za-z0-9+/]*={0,2}$/.test(text)
    ? Buffer.from(text, "base64")
    : undefined;
}
