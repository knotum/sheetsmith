/**
 * Reads a PDF back for the render tests, with `unpdf` (pdf.js; a dev dependency, test code only), after the pattern
 * of knotum Site's `packages/documents/src/pdf-reader.ts`: the text of a horizontal band of each page, by the
 * baseline of each text run. The body lies between the top and the bottom margin, so the running header and the
 * footer stay out of a comparison with the document's text; the footer lies below the bottom margin.
 */
import { readFileSync } from "node:fs";
import { getDocumentProxy } from "unpdf";

/** Millimetres in PDF points. */
const MM = 72 / 25.4;

interface TextItem {
  readonly str: string;
  readonly hasEOL: boolean;
  readonly transform: readonly number[];
}

/** A page's margins in millimetres, as the theme's tokens give them. */
export interface Margin {
  readonly top: number;
  readonly bottom: number;
}

/**
 * The text of every page of the PDF `file`, in order, keeping the runs whose baseline `keep` accepts; `keep` gets
 * the baseline and the page's bottom and top edge, in points.
 */
async function pageTexts(
  file: string,
  keep: (baseline: number, bottom: number, top: number) => boolean,
): Promise<string[]> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const [, bottom, , top] = page.view as [number, number, number, number];
      const { items } = await page.getTextContent();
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

/** The body text of every page of the PDF `file`, in order: between the top and the bottom margin. */
export async function bodyText(file: string, margin: Margin): Promise<string> {
  const pages = await pageTexts(
    file,
    (baseline, bottom, top) =>
      baseline > bottom + margin.bottom * MM &&
      baseline < top - margin.top * MM,
  );
  return pages.join("\n");
}

/** The footer text of each page of the PDF `file`: below the bottom margin. */
export const footerTexts = (file: string, margin: Margin): Promise<string[]> =>
  pageTexts(file, (baseline, bottom) => baseline < bottom + margin.bottom * MM);

/** A text as its words: every run of whitespace is one break, so line ends and spaces compare alike. */
export const words = (text: string): string[] =>
  text.split(/\s+/).filter((word) => word !== "");
