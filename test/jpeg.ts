/**
 * Synthetic JPEG files for the photo tests (docs/specs/photos.md): a small baseline encoder instead of a binary
 * fixture, so every byte has a visible origin. The picture is a row of flat grey squares of 8 × 8 pixels, which needs
 * DC coefficients only; the metadata segments are laid out as cameras and editors write them, around text the test
 * chooses.
 */

/** A marker segment: `FF`, the marker, the length (which counts its own two bytes) and the payload. */
export function segment(marker: number, ...payload: Uint8Array[]): Buffer {
  const body = Buffer.concat(payload);
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

const latin1 = (text: string): Buffer => Buffer.from(text, "latin1");

/** The end-of-image marker. */
export const END = Buffer.from([0xff, 0xd9]);

/** The image's own segments and data, from the quantisation table to the end marker: one square per grey value. */
export function picture(greys: readonly number[]): Buffer {
  let bits = "";
  let previous = 128;
  for (const grey of greys) {
    const difference = grey - previous;
    previous = grey;
    const size = difference === 0 ? 0 : Math.abs(difference).toString(2).length;
    const value = difference < 0 ? difference + 2 ** size - 1 : difference;
    // The size as its 4-bit code, the difference in that many bits, and the 1-bit code for "no AC coefficients".
    bits += size.toString(2).padStart(4, "0");
    bits += size === 0 ? "" : value.toString(2).padStart(size, "0");
    bits += "0";
  }
  const scan = (bits.match(/.{1,8}/g) ?? []).flatMap((byte) => {
    const value = Number.parseInt(byte.padEnd(8, "1"), 2);
    return value === 0xff ? [0xff, 0] : [value];
  });
  const codes = (length: number, values: number[]) => [
    ...Array.from({ length: 16 }, (_, index) =>
      index === length - 1 ? values.length : 0,
    ),
    ...values,
  ];
  return Buffer.concat([
    segment(0xdb, Buffer.from([0, ...Array<number>(64).fill(8)])),
    segment(0xc0, Buffer.from([8, 0, 8, 0, 8 * greys.length, 1, 1, 0x11, 0])),
    segment(
      0xc4,
      Buffer.from([0x00, ...codes(4, [0, 1, 2, 3, 4, 5, 6, 7, 8])]),
    ),
    segment(0xc4, Buffer.from([0x10, ...codes(1, [0])])),
    segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from(scan),
    END,
  ]);
}

/** JFIF at 72 dpi, with a thumbnail of `thumbnail` RGB pixels in one row. */
export const jfif = (thumbnail: Uint8Array = Buffer.alloc(0)): Buffer =>
  segment(
    0xe0,
    latin1("JFIF\0"),
    Buffer.from([1, 2, 1, 0, 72, 0, 72]),
    Buffer.from([thumbnail.length / 3, thumbnail.length === 0 ? 0 : 1]),
    thumbnail,
  );

/** Exif with the camera maker `make` (four characters or more), the orientation, and `preview` after the directory. */
export function exif(
  orientation: number,
  make: string,
  preview: Uint8Array = Buffer.alloc(0),
  littleEndian = true,
): Buffer {
  const u16 = (value: number) => {
    const bytes = Buffer.alloc(2);
    if (littleEndian) bytes.writeUInt16LE(value);
    else bytes.writeUInt16BE(value);
    return bytes;
  };
  const u32 = (value: number) => {
    const bytes = Buffer.alloc(4);
    if (littleEndian) bytes.writeUInt32LE(value);
    else bytes.writeUInt32BE(value);
    return bytes;
  };
  const text = latin1(`${make}\0`);
  return segment(
    0xe1,
    latin1(`Exif\0\0${littleEndian ? "II" : "MM"}`),
    u16(42),
    u32(8),
    u16(2),
    // Make: ASCII, stored after the directory (8 + 2 + 2 × 12 + 4 = 38).
    ...[u16(0x010f), u16(2), u32(text.length), u32(38)],
    ...[u16(0x0112), u16(3), u32(1), u16(orientation), u16(0)],
    u32(0),
    text,
    preview,
  );
}

/** A whole file: the start marker, then `parts`. */
export const jpeg = (...parts: Uint8Array[]): Buffer =>
  Buffer.concat([Buffer.from([0xff, 0xd8]), ...parts]);

/** The private texts of `photo`, one per place a camera or an editor writes to. */
export const PRIVATE = [
  "QXJFIFTHUMB!",
  "QXEXIFMAKE",
  "QXEXIFPREVIEW",
  "QXXMP",
  "QXIPTC",
  "QXCOMMENT",
  "QXBETWEEN",
  "QXTRAILING",
] as const;

/** A photo of `greys` with every text of `PRIVATE` in its metadata, turned by the Exif `orientation`. */
export function photo(greys: readonly number[], orientation: number): Buffer {
  const image = picture(greys);
  const table = image.subarray(0, 69);
  return jpeg(
    jfif(latin1(PRIVATE[0])),
    exif(orientation, PRIVATE[1], jpeg(latin1(PRIVATE[2]), END)),
    segment(0xe1, latin1(`http://ns.adobe.com/xap/1.0/\0<x>${PRIVATE[3]}</x>`)),
    segment(0xed, latin1(`Photoshop 3.0\u00008BIM${PRIVATE[4]}`)),
    segment(0xfe, latin1(PRIVATE[5])),
    table,
    segment(0xfe, latin1(PRIVATE[6])),
    image.subarray(69),
    jpeg(latin1(PRIVATE[7]), END),
  );
}
