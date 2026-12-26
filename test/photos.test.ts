/**
 * docs/specs/photos.md: what a cleaned JPEG keeps, byte for byte, and which files are refused, on synthetic photos
 * (`jpeg.ts`). Expected bytes are written here from the JPEG, JFIF and Exif formats. What reaches the PDF is in
 * `photos.render.test.ts`; that a refusal is placed in the author's SVG, in `fixtures/invalid/config/figure-photo/`.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { expect, it } from "vitest";

import { checkDocument } from "../src/check.ts";
import { cleanJpeg } from "../src/image/jpeg.ts";
import { cleanEmbedded, embeddedFindings } from "../src/svg/embedded.ts";
import {
  END,
  exif,
  jfif,
  jpeg,
  photo,
  picture,
  PRIVATE,
  segment,
} from "./jpeg.ts";

const image = picture([20, 220]);
const bytes = (text: string) => Buffer.from(text, "latin1");

/** Exif with nothing but the orientation 6. */
const turned = segment(
  0xe1,
  bytes("Exif\0\0MM"),
  Buffer.from("002a00000008000101120003000000010006000000000000", "hex"),
);

/** A colour profile without tags in two segments, `size` bytes long by its own header. */
const profile = (size = 128): Buffer[] => {
  const whole = Buffer.alloc(128);
  whole.writeUInt32BE(size);
  whole.write("acsp", 36, "latin1");
  const part = (index: number, data: Buffer) =>
    segment(0xe2, bytes("ICC_PROFILE\0"), Buffer.from([index, 2]), data);
  return [part(1, whole.subarray(0, 100)), part(2, whole.subarray(100))];
};
const adobe = segment(
  0xee,
  bytes("Adobe"),
  Buffer.from([0, 100, 0, 0, 0, 0, 1]),
);

it.each([
  {
    row: "a photo with every kind of metadata",
    source: photo([20, 220], 6),
    expected: jpeg(jfif(), turned, image),
  },
  {
    row: "big-endian Exif before JFIF, fill bytes, a colour profile and Adobe's segment",
    source: jpeg(
      exif(6, "QXMAKE", undefined, false),
      jfif(),
      Buffer.from([0xff, 0xff]),
      ...profile(),
      segment(0xe2, bytes("MPF\0QXSECOND")),
      adobe,
      image,
    ),
    expected: jpeg(jfif(), turned, ...profile(), adobe, image),
  },
  {
    row: "an upright photo",
    source: jpeg(exif(1, "QXMAKE"), image),
    expected: jpeg(image),
  },
])("$row keeps the picture, its colours and its orientation only", (entry) => {
  const cleaned = cleanJpeg(entry.source);
  expect(cleaned).toEqual({ ok: true, bytes: entry.expected });
  expect(cleanJpeg(entry.expected)).toEqual(cleaned);
});

it.each([
  { source: jpeg(image.subarray(0, -2)), reason: "ends too early" },
  { source: jpeg(image.subarray(0, 40)), reason: "ends too early" },
  { source: jpeg(jfif(), END), reason: "has no picture" },
  { source: jpeg(jfif(), bytes("x"), image), reason: "unknown data" },
  { source: jpeg(segment(0xc9), image), reason: "not supported (marker C9)" },
  { source: jpeg(exif(9, "x"), image), reason: "orientation cannot be read" },
  {
    source: jpeg(segment(0xe1, bytes("Exif\0\0II*\0")), image),
    reason: "orientation cannot be read",
  },
  { source: jpeg(...profile(129), image), reason: "broken colour profile" },
])("refuses a JPEG that cannot be read safely: $reason", (entry) => {
  expect(cleanJpeg(entry.source)).toEqual({
    ok: false,
    reason: expect.stringContaining(entry.reason) as string,
  });
});

const source = photo([20, 220], 1);
const base64 = source.toString("base64");
const percent = (data: Buffer) =>
  data.toString("hex").replace(/../g, (byte) => `%${byte}`);
const drawn = (href: string) => `<svg><image xlink:href="${href}"/></svg>`;
const expected = jpeg(jfif(), image).toString("base64");

it.each([
  ["base64", `data:image/jpeg;base64,${base64}`, "image/jpeg;base64"],
  ["no type", `data:;base64,${base64}`, ";base64"],
  [
    "line breaks as an XML serialiser writes them",
    `data:image/jpeg;base64,${base64.replace(/.{76}/g, "$&&#10;\n")}`,
    "image/jpeg;base64",
  ],
  [
    "percent-encoding",
    `data:image/jpeg,${percent(source)}`,
    "image/jpeg;base64",
  ],
  [
    "base64 with percent-encoding",
    `data:image/jpeg;base64,${encodeURIComponent(base64)}`,
    "image/jpeg;base64",
  ],
])("cleans a JPEG in an SVG: %s", (_, href, type) => {
  expect(embeddedFindings(drawn(href))).toEqual([]);
  expect(cleanEmbedded(drawn(href))).toBe(drawn(`data:${type},${expected}`));
});

const inner = drawn(`data:image/jpeg;base64,${base64}`);
const markup = inner.replaceAll("<", "&lt;").replaceAll('"', "&quot;");
it.each([
  ["an SVG in base64", `data:image/svg+xml;base64,${btoa(inner)}`],
  ["an SVG as escaped text", `data:image/svg+xml,${markup}`],
  [
    "a compressed SVG",
    `data:image/svg+xml;base64,${gzipSync("<svg/>").toString("base64")}`,
  ],
  ["an entity in the data", "data:image/jpeg;base64,&photo;"],
  [
    "a JPEG that ends too early",
    `data:image/jpeg;base64,${btoa("\xff\xd8\xff")}`,
  ],
])("refuses an SVG where a photo could hide: %s", (_, href) => {
  const svg = drawn(href);
  expect(embeddedFindings(svg)).toMatchObject([
    { code: "lint/figure-file", offset: svg.indexOf("data:") },
  ]);
});

const uri = `data:image/jpeg;base64,${base64}`;
const cleanUri = `data:image/jpeg;base64,${expected}`;
it.each([
  ["a name beyond ASCII", (href: string) => `<größe:image href="${href}"/>`],
  [
    "markup in the CDATA of a style",
    (href: string) =>
      `<style><![CDATA[ /* </b> <!-- */ .a{fill:red} ]]></style><image href="${href}"/>`,
  ],
])("cleans a JPEG in an SVG after %s", (_, svg) => {
  expect(embeddedFindings(svg(uri))).toEqual([]);
  expect(cleanEmbedded(svg(uri))).toBe(svg(cleanUri));
});

/** `svg` inside `levels` more SVGs, each in base64. */
const nested = (svg: string, levels: number): string =>
  levels === 0
    ? svg
    : nested(
        drawn(
          `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
        ),
        levels - 1,
      );
/** A doctype that this reading ends too early, and so takes what follows for CDATA. */
const lost = (href: string) =>
  `<!DOCTYPE svg [<!-- ]> <![CDATA[ -->]><svg><image href = '${href}'/></svg>`;
it.each([
  ["an image the scan does not reach", lost(uri)],
  ["its address as character references", lost(`&#x64;ata&#58;,${base64}`)],
  ["its address split by a tab", lost(`da&#9;ta:,${base64}`)],
  ["its address behind an entity", lost("&photo;")],
  ["such an image in an embedded SVG", nested(lost(uri), 1)],
  ["SVGs embedded in each other too deeply", nested("<svg/>", 9)],
])("refuses an SVG that cannot be read for certain: %s", (_, svg) => {
  expect(embeddedFindings(svg)).toMatchObject([{ code: "lint/figure-file" }]);
  expect(() => cleanEmbedded(svg)).toThrow();
});

it("cleans a JPEG whose base64 mark is split by a line break", () => {
  const split = drawn(uri.replace("base64", "ba&#10;se64"));
  expect(cleanEmbedded(split)).toBe(drawn(cleanUri));
});

it.each([
  ["links", `<a href="data:text/plain,x"/><a href="?a=1&amp;b=2"/>`],
  ["a link in a comment", `<!-- <a href="https://example.org/?a&b=2"/> -->`],
  ["a diagram", `<use xlink:href="#a"/><text>href = "data"</text>`],
  ["an embedded diagram", drawn("data:image/svg+xml,&lt;use href='#a'/>")],
  [
    "a PNG in an embedded SVG with the other quotes",
    drawn(
      "data:image/svg+xml,&lt;image href='data:image/png;base64,iVBORw=='/>",
    ),
  ],
  [
    "a PNG with markup in its bytes",
    drawn(`data:image/png;base64,${btoa(`\x89PNG\r\n\x1a\n${lost(uri)}`)}`),
  ],
])("leaves %s alone", (_, svg) => {
  expect(embeddedFindings(svg)).toEqual([]);
  expect(cleanEmbedded(svg)).toBe(svg);
});

it("refuses an entity with markup, and leaves other embedded data and plain entities alone", () => {
  const entity = `<!DOCTYPE svg [<!ENTITY photo '<image href="x"/>'>]>`;
  expect(embeddedFindings(entity)).toMatchObject([
    { offset: entity.indexOf("<!ENTITY") },
  ]);
  const plain = `<!DOCTYPE svg [<!ENTITY ns "http://www.w3.org/2000/svg">]>${drawn("data:image/png;base64,iVBORw0KGgo=")}${drawn("data:image/svg+xml,&lt;svg/>")}<style>a { fill: url(data:image/png;base64,_) }</style>`;
  expect(embeddedFindings(plain)).toEqual([]);
  expect(cleanEmbedded(plain)).toBe(plain);
});

it("reports a JPEG figure that cannot be cleaned at its src", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "sheetsmith-photo-"));
  try {
    const file = path.join(folder, "document.yaml");
    writeFileSync(path.join(folder, "photo.jpg"), jpeg(bytes("\xff"), jfif()));
    writeFileSync(
      file,
      `schema: 1
kind: worksheet
title: Photo
subject: physics
level: { from: 9 }
topic: Photo
items:
- figure:
    src: photo.jpg
    alt: Two grey squares.
    source: Synthetic
    license: MIT
`,
    );
    expect(checkDocument(file)).toMatchObject([
      {
        code: "lint/figure-file",
        message: expect.stringContaining("ends too early") as string,
        location: { file, line: 9, column: 10 },
      },
    ]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

it("the synthetic photo holds every private text the render test searches for", () => {
  const text = source.toString("latin1");
  expect(PRIVATE.filter((marker) => !text.includes(marker))).toEqual([]);
});
