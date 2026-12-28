/**
 * `sheetsmith inspect <file.pdf> [--format text|json]`: prints what a local PDF holds besides its look, so that someone
 * can read their own handout before sharing it (`docs/public/handout.md`).
 *
 * It reports and never judges: exit code 0 means the report was printed, 1 that the file could not be read, 2 a command
 * line it cannot use. It reads the one file named, writes no file, and prints errors to standard error only.
 */
import { statSync } from "node:fs";
import path from "node:path";

import { SheetsmithError } from "../errors.ts";
import { isInstalled, REPAIR_COPY } from "../installed.ts";
import { RunnerError } from "../render/toolchain.ts";
import { count, escaped, jsonText, parseFormat, visible } from "./report.ts";
import { parseCommandLine, UsageError } from "./usage.ts";

/** @returns the process exit code */
export async function inspect(
  args: readonly string[],
  cwd: string = process.cwd(),
): Promise<number> {
  const { file, format } = parseInspectArgs(args);
  const report = await readReport(file, path.resolve(cwd, file));
  process.stdout.write(
    format === "json" ? jsonText(report) : formatReport(report),
  );
  return 0;
}

type Report = Awaited<ReturnType<typeof createReport>>;

/** The report on the PDF at `location`, which the user named `file`. @throws {SheetsmithError} `inspect/unreadable` */
async function readReport(file: string, location: string): Promise<Report> {
  // Only here, as pdf.js takes a while to load. Outside the `try`, as a broken installation is no fault of the file.
  const pdf = await import("../pdf.ts").catch((error: unknown) => {
    if (!isInstalled) throw error;
    throw new RunnerError(
      "runner/checksum",
      `cannot load the PDF reader of this copy: ${(error as Error).message}`,
      REPAIR_COPY,
    );
  });
  // pdf.js warns about a damaged PDF on standard error and can quote it.
  const { warn } = console;
  console.warn = (...parts: unknown[]) => {
    process.stderr.write(`${visible(parts.map(String).join(" "))}\n`);
  };
  try {
    const info = statSync(location, { throwIfNoEntry: false });
    if (info === undefined) throw new Error("it does not exist");
    if (!info.isFile()) throw new Error("it is not a file");
    return await createReport(pdf, file, location);
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    // Node's message holds the absolute path, so its code only; pdf.js numbers its codes and has a message.
    const reason = typeof code === "string" ? code : message;
    throw new SheetsmithError(
      "inspect/unreadable",
      `cannot read ${oneLine(file)}: ${oneLine(reason)}`,
      "Check that the path names a readable, complete PDF without a password.",
    );
  } finally {
    console.warn = warn;
  }
}

async function createReport(
  {
    documentParts,
    fullPages,
    pdfBytes,
    pdfStrings,
    taggedPages,
  }: typeof import("../pdf.ts"),
  file: string,
  location: string,
) {
  const { hasXmp, encrypted, ...parts } = await documentParts(location);
  const bytes = pdfBytes(location);
  // The packets as they stand: pdf.js skips properties written as attributes and lowercases the names.
  const xmp = [...bytes.matchAll(/<rdf:RDF[\s\S]*?<\/rdf:RDF>/g)].map(
    ([packet]) => Buffer.from(packet, "latin1").toString("utf8"),
  );
  const texts = await fullPages(location);
  const tagged = await taggedPages(location);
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

/** `text` as `visible` gives it, with line breaks written out too: a file name can hold one. */
const oneLine = (text: string): string =>
  visible(text).replaceAll("\n", escaped);

/** A list entry of `text` in quotes, with every space but the ordinary one written out: it can be all there is. */
const quoted = (text: string): string =>
  `- "${text.replace(/(?! )\p{Z}/gu, escaped)}"`;

/** The report as text: headings at the left edge, everything from the PDF indented below them. */
function formatReport(report: Report): string {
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
    `PDF: ${oneLine(report.file)} (${count(report.pages.length, "page")})\n`,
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

function parseInspectArgs(args: readonly string[]) {
  const { positionals, values } = parseCommandLine(args, {
    format: { type: "string", default: "text" },
  });
  const [file, extra] = positionals;
  if (file === undefined || file === "" || extra !== undefined) {
    throw new UsageError("name exactly one PDF file");
  }
  if (/^[a-z][a-z\d+.-]+:\/\//i.test(file)) {
    throw new UsageError("only a local file can be read, not a URL");
  }
  return { file, format: parseFormat(values.format) };
}
