/**
 * `pnpm inspect:pdf <file.pdf> [--format text|json]`: prints what a local PDF holds besides its look, so that someone
 * can read their own handout before sharing it (`docs/public/handout.md`). A script of the source checkout, not part of
 * the `sheetsmith` command: it uses the test readers and `unpdf`, a dev dependency.
 *
 * It reports and never judges: exit code 0 means the report was printed, 1 that the file could not be read, 2 invalid
 * usage. It reads the one file named and writes only to standard output and standard error.
 */
import { readFileSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import { getDocumentProxy } from "unpdf";

import { count, parseFormat } from "../src/cli/report.ts";
import { UsageError } from "../src/cli/usage.ts";
import { fullPages, pdfBytes, pdfStrings, taggedPages } from "./pdf.ts";

const USAGE = "Usage: pnpm inspect:pdf <file.pdf> [--format text|json]";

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
async function documentParts(file: string) {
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

async function inspect(file: string) {
  const { hasXmp, encrypted, ...parts } = await documentParts(file);
  const bytes = pdfBytes(file);
  // The packets as they stand: pdf.js skips properties written as attributes and lowercases the names.
  const xmp = [...bytes.matchAll(/<rdf:RDF[\s\S]*?<\/rdf:RDF>/g)].map(
    ([packet]) => Buffer.from(packet, "latin1").toString("utf8"),
  );
  const texts = await fullPages(file);
  const tagged = await taggedPages(file);
  const hasTags = tagged.some((text) => text.trim() !== "");
  const limits = [
    "This report detects nothing and approves nothing. Compare it and the pages with the answers yourself.",
    "Text inside images or drawn as shapes is not read. Attachments are named, not opened.",
  ];
  if (hasTags) {
    limits.push(
      "The reading order comes from the tags, not from a screen reader, which can read it differently. Actual texts are listed, not put in their place.",
    );
  } else {
    limits.push(
      "No tagged content found: there is no reading order to show, and alt texts may be missing from the file.",
    );
  }
  if (texts.some((text) => text.trim() === "")) {
    limits.push("At least one page has no text layer. Look at that page.");
  }
  if (hasXmp && xmp.length === 0) {
    limits.push("The file has XMP metadata that this report could not read.");
  }
  if (encrypted) {
    limits.push(
      "The file is encrypted: XMP, alt texts and actual texts may be missing or unreadable here.",
    );
  }
  return {
    file,
    ...parts,
    xmp,
    pages: texts.map((text, index) => ({
      page: index + 1,
      text,
      readingOrder: hasTags ? (tagged[index] ?? "") : null,
    })),
    altTexts: pdfStrings(bytes, "Alt"),
    actualTexts: pdfStrings(bytes, "ActualText"),
    limits,
  };
}

const escaped = (char: string): string =>
  `\\u{${(char.codePointAt(0) ?? 0).toString(16)}}`;

/** `text` with control and invisible characters written out, so a terminal shows them instead of obeying them. */
const visible = (text: string): string => text.replace(/[^\P{C}\n]/gu, escaped);

/** A list entry of `text` in quotes, with every space but the ordinary one written out: it can be all there is. */
const quoted = (text: string): string =>
  `- "${text.replace(/(?! )\p{Z}/gu, escaped)}"`;

/** The report as text: headings at the left edge, everything from the PDF indented below them. */
function formatReport(report: Awaited<ReturnType<typeof inspect>>): string {
  const section = (heading: string, entries: readonly string[]) => {
    const lines = entries.flatMap((entry) =>
      visible(entry.trimEnd()).split("\n"),
    );
    return `\n${heading}\n${(lines.length === 0 ? ["(none)"] : lines)
      .map((line) => `  ${line}`.trimEnd())
      .join("\n")}\n`;
  };
  const show = (value: unknown) =>
    typeof value === "string" ? value : JSON.stringify(value);
  const pairs = (values: Readonly<Record<string, unknown>>) =>
    Object.entries(values).map(([key, value]) => `${key}: ${show(value)}`);
  return [
    `PDF: ${visible(report.file)} (${count(report.pages.length, "page")})\n`,
    section("Document properties", pairs(report.properties)),
    section("Custom properties", pairs(report.customProperties)),
    section(
      "XMP metadata",
      report.xmp.map((packet) => packet.replace(/>\s*</g, ">\n<")),
    ),
    section("Bookmarks", report.bookmarks),
    ...report.pages.flatMap(({ page, text, readingOrder }) => [
      section(`Page ${page}: text with header and footer`, [text]),
      ...(readingOrder === null
        ? []
        : [
            section(`Page ${page}: tagged reading order, [alt text]`, [
              readingOrder,
            ]),
          ]),
    ]),
    section("Alt texts", report.altTexts.map(quoted)),
    section("Actual texts", report.actualTexts.map(quoted)),
    section(
      "Links and annotations",
      report.annotations.map(({ page, type, ...rest }) =>
        [
          `- page ${page}, ${type}`,
          ...pairs(
            Object.fromEntries(
              Object.entries(rest).filter(
                ([, value]) => value !== null && value !== "",
              ),
            ),
          ),
        ].join(", "),
      ),
    ),
    section("Attachments", report.attachments),
    section(
      "Limits",
      report.limits.map((limit) => `- ${limit}`),
    ),
  ].join("");
}

/** The file and format of the command line. @throws {UsageError} */
function parseCommand(args: string[]) {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: { format: { type: "string", default: "text" } },
    });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
  const [file, ...others] = parsed.positionals;
  if (file === undefined || others.length > 0) {
    throw new UsageError("name exactly one PDF file");
  }
  if (/^[a-z][a-z\d+.-]+:\/\//i.test(file)) {
    throw new UsageError("only a local file can be read, not a URL");
  }
  return { file, format: parseFormat(parsed.values.format) };
}

try {
  const { file, format } = parseCommand(process.argv.slice(2));
  if (!statSync(file).isFile()) throw new Error("not a file; name one PDF");
  const report = await inspect(file);
  process.stdout.write(
    format === "json"
      ? `${JSON.stringify(report, null, 2)}\n`
      : formatReport(report),
  );
} catch (error) {
  const usage = error instanceof UsageError;
  process.stderr.write(
    `inspect:pdf: ${visible((error as Error).message)}\n${usage ? `${USAGE}\n` : "No report. Check that the path names a readable, complete PDF without a password.\n"}`,
  );
  process.exitCode = usage ? 2 : 1;
}
