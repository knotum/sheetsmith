/**
 * docs/specs/photos.md, _Acceptance_: a photo's private metadata reaches no PDF, and the photo stays readable and the
 * right way up. A synthetic photo (`jpeg.ts`: a dark square left of a light one, stored lying, to be turned by the Exif
 * orientation 6) is built as a figure of its own, embedded in an SVG and as a canvas to draw on.
 *
 * The orientation is read from where the PDF places the two squares, their greys from the decoded image: a sample of
 * two values shows that the picture survived. No page is compared with another.
 *
 * Mutation probes: staging the source of a JPEG figure as it is, and skipping `cleanEmbedded`, both in `stageFigures`
 * (`src/render/figures.ts`), each make the three metadata rows fail; dropping the orientation in `cleanJpeg`
 * (`src/image/jpeg.ts`) makes the placement test fail.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

import { toolDir } from "../src/paths.ts";
import { buildContent, type BuildReport } from "../src/render/build.ts";
import type { Variant } from "../src/schema/shared.ts";
import { photo, PRIVATE } from "./jpeg.ts";
import { drawnImages, foundForms, pdfBytes, type DrawnImage } from "./pdf.ts";

/** The variants that show figures. */
const shown = ["write", "compact", "solution"] as const;

const root = mkdtempSync(path.join(tmpdir(), "sheetsmith-photos-"));
const folder = path.join(root, "documents", "physics", "photos");
const source = photo([20, 220], 6);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 8" width="16" height="8"><image width="16" height="8" href="data:image/jpeg;base64,${source.toString("base64")}"/></svg>`;
const figure = (src: string) => `- figure:
    src: ${src}
    alt: A dark and a light square.
    width: 40mm
    source: Synthetic
    license: MIT
`;

let report: BuildReport;
beforeAll(async () => {
  mkdirSync(folder, { recursive: true });
  cpSync(
    path.join(toolDir, "fixtures/content/sheetsmith.config.yaml"),
    path.join(root, "sheetsmith.config.yaml"),
  );
  writeFileSync(path.join(folder, "photo.jpg"), source);
  writeFileSync(path.join(folder, "canvas.jpg"), source);
  writeFileSync(path.join(folder, "embedded.svg"), svg);
  writeFileSync(
    path.join(folder, "document.yaml"),
    `schema: 1
kind: worksheet
title: Photos
subject: physics
level: { from: 9 }
topic: Photos
items:
${figure("photo.jpg")}${figure("embedded.svg")}- part:
    id: marks
    prompt: Mark the light square.
    work:
      canvas:
        src: canvas.jpg
        height: 40mm
        alt: A dark and a light square.
        source: Synthetic
        license: MIT
    solution: It is the lower one.
`,
  );
  report = await buildContent({ cwd: root, variants: shown, png: false });
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const pdfOf = (variant: Variant): string =>
  report.outputs.find((output) => output.variant === variant)?.pdf ?? "";

it.each(shown)("%s holds no private metadata of a photo", (variant) => {
  expect(report.diagnostics).toEqual([]);
  const bytes = pdfBytes(pdfOf(variant));
  expect(PRIVATE.filter((text) => foundForms(bytes, text).length > 0)).toEqual(
    [],
  );
});

/** A square's grey and the place of its centre on the page; `along` is its place in the stored row, 0 to 1. */
const square = ({ width, height, data, matrix }: DrawnImage, along: number) => {
  const channels = data.length / (width * height);
  const pixel = width * (height / 2) + Math.floor(width * along);
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = matrix;
  return {
    grey: data[pixel * channels],
    x: a * along + c / 2 + e,
    y: b * along + d / 2 + f,
  };
};

it("the photos are readable, the turned one upright, and their files unchanged", async () => {
  const [direct, embedded, canvas, ...more] = await drawnImages(pdfOf("write"));
  if (!direct || !embedded || !canvas) throw new Error("no image");
  expect(more).toEqual([]);
  const [dark, light] = [square(direct, 0.25), square(direct, 0.75)];
  expect([dark.grey, light.grey]).toEqual([20, 220]);
  // Orientation 6: the stored left edge is the top. 40 mm wide, so 80 mm high, and 40 mm between the centres.
  expect(light.x).toBeCloseTo(dark.x, 1);
  expect(dark.y - light.y).toBeCloseTo((40 * 72) / 25.4, 1);

  // The canvas (docs/specs/canvas.md) is turned too, then 40 mm high.
  const [upper, lower] = [square(canvas, 0.25), square(canvas, 0.75)];
  expect([upper.grey, lower.grey]).toEqual([20, 220]);
  expect(upper.y - lower.y).toBeCloseTo((20 * 72) / 25.4, 1);

  // Typst does not turn an image inside an SVG, with or without the metadata.
  const [left, right] = [square(embedded, 0.25), square(embedded, 0.75)];
  expect([left.grey, right.grey]).toEqual([20, 220]);
  expect(right.y).toBeCloseTo(left.y, 1);
  expect(right.x - left.x).toBeCloseTo((20 * 72) / 25.4, 1);

  expect(readFileSync(path.join(folder, "photo.jpg"))).toEqual(source);
  expect(readFileSync(path.join(folder, "embedded.svg"), "utf8")).toBe(svg);
});
