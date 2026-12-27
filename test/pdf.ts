/**
 * What only the tests read from a PDF: the text of a horizontal band of each page by the baseline of each text run,
 * positions, drawn lines and images, fonts, and the forms a text takes in the bytes. The body lies between the top and
 * the bottom margin, so the running header and the footer stay out of a comparison with the document's text; the footer
 * lies below the bottom margin. The readers that `sheetsmith inspect` shares are in `src/pdf.ts`.
 */
import { readFileSync } from "node:fs";
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";

import { fullPages, pageTexts, pdfBytes, type TextItem } from "../src/pdf.ts";

export { fullPages, pdfBytes, taggedPages } from "../src/pdf.ts";

/** Millimetres in PDF points. */
const MM = 72 / 25.4;

/** A page's margins in millimetres, as the theme's tokens give them. */
export interface Margin {
  readonly top: number;
  readonly bottom: number;
}

/** The body text of each page of the PDF `file`, in order: between the top and the bottom margin. */
export const bodyPages = (file: string, margin: Margin): Promise<string[]> =>
  pageTexts(
    file,
    (baseline, bottom, top) =>
      baseline > bottom + margin.bottom * MM &&
      baseline < top - margin.top * MM,
  );

/** The body text of the PDF `file`, its pages in order. */
export const bodyText = async (file: string, margin: Margin): Promise<string> =>
  (await bodyPages(file, margin)).join("\n");

/** The whole text layer of the PDF `file`: every page, header and footer included. */
export const pdfText = async (file: string): Promise<string> =>
  (await fullPages(file)).join("\n");

/** The footer text of each page of the PDF `file`: below the bottom margin. */
export const footerTexts = (file: string, margin: Margin): Promise<string[]> =>
  pageTexts(file, (baseline, bottom) => baseline < bottom + margin.bottom * MM);

/** The width and height of every page of the PDF `file`, in whole points. */
export async function pageSizes(file: string): Promise<[number, number][]> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const sizes: [number, number][] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const { view } = await pdf.getPage(number);
      const [left, bottom, right, top] = view as [
        number,
        number,
        number,
        number,
      ];
      sizes.push([Math.round(right - left), Math.round(top - bottom)]);
    }
    return sizes;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** A run of text as pdf.js reads it: its page (from 1), its start and baseline in points, its width. */
export interface TextRun {
  readonly page: number;
  readonly str: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

/**
 * Every run of the PDF `file` that holds more than whitespace, page by page in reading order. Typst writes the text
 * of each box as runs of its own, so the parts of a decimal cell (before and from the separator) are two runs.
 */
export async function textRuns(file: string): Promise<TextRun[]> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const runs: TextRun[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const { items } = await (
        await pdf.getPage(number)
      ).getTextContent({ disableNormalization: true });
      for (const { str, transform, width } of items as (TextItem & {
        width: number;
      })[]) {
        if (str.trim() === "") continue;
        const [, , , , x = 0, y = 0] = transform;
        runs.push({ page: number, str, x, y, width });
      }
    }
    return runs;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/**
 * Every horizontal line the PDF `file` draws as a path of its own (a rule, not a box or a grid), as `textRuns` gives
 * text: its page, its left end, its height on the page and its length. Typst strokes a line and an underline as a
 * path without height, and fills one side of a block's border as a rectangle as high as the stroke.
 */
export async function horizontalRules(
  file: string,
): Promise<Omit<TextRun, "str">[]> {
  const { OPS, Util } = await getResolvedPDFJS();
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const rules: Omit<TextRun, "str">[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { fnArray, argsArray } = await page.getOperatorList();
      let matrix = [1, 0, 0, 1, 0, 0];
      const saved: number[][] = [];
      for (const [index, fn] of fnArray.entries()) {
        const args = argsArray[index] as unknown[];
        if (fn === OPS.save) saved.push(matrix);
        else if (fn === OPS.restore) matrix = saved.pop() ?? matrix;
        else if (fn === OPS.transform) {
          matrix = Util.transform(matrix, args) as number[];
        } else if (fn === OPS.constructPath && args[2] !== null) {
          const [left = 0, top = 0, right = 0, bottom = 0] =
            args[2] as Float32Array;
          const [a = 1, , , d = 1, x = 0, y = 0] = matrix;
          const width = (right - left) * a;
          if (Math.abs(bottom - top) > 1 || width <= 1) continue;
          rules.push({ page: number, x: x + left * a, y: y + top * d, width });
        }
      }
    }
    return rules;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** An image the PDF draws: its decoded pixels, and the matrix that places its unit square (origin bottom left). */
export interface DrawnImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
  readonly matrix: readonly number[];
}

/** Every image drawn on page 1 of the PDF `file`, in drawing order, as pdf.js decodes and places it. */
export async function drawnImages(file: string): Promise<DrawnImage[]> {
  const { OPS } = await getResolvedPDFJS();
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  try {
    const page = await pdf.getPage(1);
    const { fnArray, argsArray } = await page.getOperatorList();
    const images: DrawnImage[] = [];
    const saved: number[][] = [];
    let matrix = [1, 0, 0, 1, 0, 0];
    const apply = (by: ArrayLike<number>) => {
      const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = matrix;
      const [g = 1, h = 0, i = 0, j = 1, k = 0, l = 0] = Array.from(by);
      matrix = [
        ...[a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j],
        ...[a * k + c * l + e, b * k + d * l + f],
      ];
    };
    for (const [index, operator] of fnArray.entries()) {
      const args = argsArray[index] as unknown[] | null;
      if (operator === OPS.save) saved.push(matrix);
      else if (operator === OPS.restore) matrix = saved.pop() ?? matrix;
      else if (operator === OPS.transform) apply(args as number[]);
      else if (operator === OPS.paintFormXObjectBegin) {
        saved.push(matrix);
        if (args?.[0]) apply(args[0] as number[]);
      } else if (operator === OPS.paintFormXObjectEnd) {
        matrix = saved.pop() ?? matrix;
      } else if (operator === OPS.paintImageXObject) {
        const id = args?.[0] as string;
        const objects = id.startsWith("g_") ? page.commonObjs : page.objs;
        const image = await new Promise<Omit<DrawnImage, "matrix">>(
          (resolve) => {
            objects.get(id, resolve);
          },
        );
        images.push({ ...image, matrix });
      }
    }
    return images;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** A text as its words: every run of whitespace is one break, so line ends and spaces compare alike. */
export const words = (text: string): string[] =>
  text.split(/\s+/).filter((word) => word !== "");

/** The forms of `text` that `bytes` (from `pdfBytes`) contains: as ASCII, as UTF-16BE, and either in hex. */
export function foundForms(bytes: string, text: string): string[] {
  const ascii = Buffer.from(text, "latin1");
  const utf16 = Buffer.from(text, "utf16le").swap16();
  const lower = bytes.toLowerCase();
  return [
    { form: "ASCII", found: bytes.includes(ascii.toString("latin1")) },
    { form: "UTF-16BE", found: bytes.includes(utf16.toString("latin1")) },
    { form: "ASCII in hex", found: lower.includes(ascii.toString("hex")) },
    { form: "UTF-16BE in hex", found: lower.includes(utf16.toString("hex")) },
  ].flatMap(({ form, found }) => (found ? [form] : []));
}

/**
 * The fonts the PDF `file` embeds, by the name of each font program (`/FontName` of its descriptor) without the
 * subset prefix (`ABCDEF+`): the names the spec's font test reads with `pdffonts`, here without poppler. A composite
 * font's own `/BaseFont` adds its encoding (`-Identity-H`); its descriptor names the font program alone.
 */
export function embeddedFonts(file: string): string[] {
  const names = pdfBytes(file).matchAll(
    /\/FontName\s*\/(?:[A-Z]{6}\+)?([^\s/[\]<>()]+)/g,
  );
  return [...new Set([...names].map(([, name = ""]) => name))].sort();
}
